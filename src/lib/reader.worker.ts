import detUrl from 'ocr-models/ch_PP-OCRv4_det_infer.onnx?url'
import recUrl from 'ocr-models/ch_PP-OCRv4_rec_infer.onnx?url'
import keys from 'ocr-models/ppocr_keys_v1.txt?raw'
import * as ort from 'onnxruntime-web/wasm'
import wasmUrl from 'ort-files/ort-wasm-simd.wasm?url'
import { findText, joinRows, type Picture, type TextBox } from './textboxes'

// Version 1.18 is pinned on purpose: later releases ship only a build that reserves up to
// 4 GB of shared memory, which iPhones may refuse. This one uses ordinary memory.
ort.env.wasm.wasmPaths = { 'ort-wasm-simd.wasm': new URL(wasmUrl, self.location.href).href }
ort.env.wasm.numThreads = 1

// Larger reads no more packs correctly and needs about 140 MB more memory.
const DETECT_SIDE = 960
const LINE_HEIGHT = 48

/** Position 0 is "no letter", then the key file, then a space. Only Latin text is considered. */
const LETTERS = ['', ...keys.replace(/\r/g, '').replace(/\n$/, '').split('\n'), ' ']
const ALLOWED = LETTERS.map((c, i) => (i === 0 || /^[\x20-\x7e]$/.test(c) ? i : -1)).filter((i) => i >= 0)

/** Phones close tabs that use too much memory, so give up a little speed to use less. */
const LEAN: ort.InferenceSession.SessionOptions = { enableCpuMemArena: false, enableMemPattern: false }

let models: Promise<[ort.InferenceSession, ort.InferenceSession]> | undefined
const load = () =>
  (models ??= Promise.all([ort.InferenceSession.create(detUrl, LEAN), ort.InferenceSession.create(recUrl, LEAN)]))

async function detect(det: ort.InferenceSession, pic: Picture): Promise<TextBox[]> {
  const scale = Math.min(DETECT_SIDE / Math.max(pic.width, pic.height), 2)
  const w = Math.max(32, Math.round((pic.width * scale) / 32) * 32)
  const h = Math.max(32, Math.round((pic.height * scale) / 32) * 32)
  const mean = [0.485, 0.456, 0.406]
  const std = [0.229, 0.224, 0.225]
  const input = new Float32Array(3 * w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const at = sample(pic, ((x + 0.5) * pic.width) / w - 0.5, ((y + 0.5) * pic.height) / h - 0.5)
      for (let c = 0; c < 3; c++) input[c * w * h + y * w + x] = (at[2 - c] / 255 - mean[c]) / std[c]
    }
  }
  const out = await det.run({ [det.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, h, w]) })
  return findText(out[det.outputNames[0]].data as Float32Array, w, h, pic.width / w, pic.height / h)
}

const rgb = [0, 0, 0]
function sample(p: Picture, x: number, y: number): number[] {
  const cx = Math.max(0, Math.min(p.width - 1.001, x)), cy = Math.max(0, Math.min(p.height - 1.001, y))
  const x0 = cx | 0, y0 = cy | 0
  const fx = cx - x0, fy = cy - y0
  const i = (y0 * p.width + x0) * 4, j = i + p.width * 4
  for (let c = 0; c < 3; c++) {
    rgb[c] = (p.data[i + c] * (1 - fx) + p.data[i + 4 + c] * fx) * (1 - fy) + (p.data[j + c] * (1 - fx) + p.data[j + 4 + c] * fx) * fy
  }
  return rgb
}

async function recognise(rec: ort.InferenceSession, pic: Picture, box: TextBox): Promise<{ text: string; sure: number }> {
  const w = Math.max(24, Math.min(1600, Math.round((LINE_HEIGHT * box.w) / box.h)))
  const padded = Math.max(w, 96)
  const input = new Float32Array(3 * LINE_HEIGHT * padded)
  const cos = Math.cos(box.angle), sin = Math.sin(box.angle)
  for (let y = 0; y < LINE_HEIGHT; y++) {
    for (let x = 0; x < w; x++) {
      const u = ((x + 0.5) / w - 0.5) * box.w, v = ((y + 0.5) / LINE_HEIGHT - 0.5) * box.h
      const at = sample(pic, box.x + u * cos - v * sin, box.y + u * sin + v * cos)
      for (let c = 0; c < 3; c++) input[c * LINE_HEIGHT * padded + y * padded + x] = at[2 - c] / 127.5 - 1
    }
  }
  const out = (await rec.run({ [rec.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, LINE_HEIGHT, padded]) }))[rec.outputNames[0]]
  const [, steps, classes] = out.dims
  const p = out.data as Float32Array
  let text = '', last = 0, total = 0, n = 0
  for (let t = 0; t < steps; t++) {
    let best = 0
    for (const i of ALLOWED) if (p[t * classes + i] > p[t * classes + best]) best = i
    if (best && best !== last) {
      text += LETTERS[best]
      total += p[t * classes + best]
      n++
    }
    last = best
  }
  return { text: text.trim(), sure: n ? total / n : 0 }
}

function turned(p: Picture, clockwise: boolean): Picture {
  const { width: w, height: h } = p
  const from = new Uint32Array(p.data.buffer, p.data.byteOffset, w * h)
  const to = new Uint32Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) to[clockwise ? x * h + (h - 1 - y) : (w - 1 - x) * h + y] = from[y * w + x]
  }
  return { width: h, height: w, data: new Uint8ClampedArray(to.buffer) }
}

async function readPicture(pic: Picture): Promise<string[]> {
  const [det, rec] = await load()
  let boxes = await detect(det, pic)
  const sideways = boxes.filter((b) => b.tall).length
  if (sideways > boxes.length / 2) {
    // Sideways text: turn both ways and keep the one whose longest lines read best.
    const tries = []
    for (const clockwise of [true, false]) {
      const p = turned(pic, clockwise)
      const found = await detect(det, p)
      let score = 0
      for (const b of [...found].sort((a, b) => b.w - a.w).slice(0, 6)) score += (await recognise(rec, p, b)).sure
      tries.push({ p, found, score })
    }
    const best = tries[0].score >= tries[1].score ? tries[0] : tries[1]
    pic = best.p
    boxes = best.found
  }
  const read: (TextBox & { text: string })[] = []
  for (const box of boxes) {
    const { text, sure } = await recognise(rec, pic, box)
    if (text && sure > 0.5) read.push({ ...box, text })
  }
  return [...new Set([0, 0.03, -0.03, 0.06, -0.06, 0.1, -0.1, 0.14, -0.14].map((slope) => joinRows(read, slope)))]
}

self.onmessage = async (e: MessageEvent<Picture>) => {
  try {
    self.postMessage({ texts: await readPicture(e.data) })
  } catch (error) {
    models = undefined
    self.postMessage({ error: String(error) })
  }
}
