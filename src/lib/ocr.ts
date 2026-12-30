import { combine, parseLabel, type LabelReading, type RawReading } from './label'

/** The part of a photo that holds the table, as fractions of its width and height. */
export interface Box { x: number; y: number; w: number; h: number }

const TARGET_SIDE = 1800

function crop(image: HTMLCanvasElement, box: Box): HTMLCanvasElement {
  const sw = Math.max(1, image.width * box.w)
  const sh = Math.max(1, image.height * box.h)
  const scale = Math.min(3, TARGET_SIDE / Math.max(sw, sh))
  const out = document.createElement('canvas')
  out.width = Math.round(sw * scale)
  out.height = Math.round(sh * scale)
  const ctx = out.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, image.width * box.x, image.height * box.y, sw, sh, 0, 0, out.width, out.height)
  return out
}

/**
 * Black text on white, whatever the pack's colours. Each pixel is compared with its
 * neighbourhood, which copes with glare and shadow better than one threshold.
 */
function blackOnWhite(source: HTMLCanvasElement, invert = false): HTMLCanvasElement {
  const { width: w, height: h } = source
  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  const ctx = out.getContext('2d')!
  ctx.drawImage(source, 0, 0)
  const img = ctx.getImageData(0, 0, w, h)
  const px = img.data
  const grey = new Float32Array(w * h)
  for (let i = 0; i < grey.length; i++) grey[i] = 0.3 * px[i * 4] + 0.59 * px[i * 4 + 1] + 0.11 * px[i * 4 + 2]

  // Summed-area table: the mean of any window in constant time.
  const sum = new Float64Array((w + 1) * (h + 1))
  for (let y = 0; y < h; y++) {
    let row = 0
    for (let x = 0; x < w; x++) {
      row += grey[y * w + x]
      sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row
    }
  }
  const r = Math.round(Math.max(w, h) / 45)
  const diff = new Float32Array(w * h)
  let brighter = 0
  let darker = 0
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1)
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1)
      const total = sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0]
      const d = grey[y * w + x] - total / ((y1 - y0) * (x1 - x0))
      diff[y * w + x] = d
      // Letters are thin, so they stand out strongly from their mean; the background does not.
      if (d > 30) brighter++
      else if (d < -30) darker++
    }
  }
  const sign = brighter > darker !== invert ? -1 : 1
  const ink = new Uint8Array(w * h)
  for (let i = 0; i < diff.length; i++) {
    diff[i] = Math.max(0, Math.min(255, 255 + (diff[i] * sign + 8) * 7))
    ink[i] = diff[i] < 128 ? 1 : 0
  }
  eraseLines(ink, diff, w, h)
  for (let i = 0; i < diff.length; i++) px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = diff[i]
  ctx.putImageData(img, 0, 0)
  return straighten(out, tilt(ink, w, h))
}

/** Whites out connected shapes too large to be letters: the table's ruled lines and the pack's edges. */
function eraseLines(ink: Uint8Array, shade: Float32Array, w: number, h: number) {
  const queue = new Int32Array(w * h)
  const seen = new Uint8Array(w * h)
  for (let start = 0; start < ink.length; start++) {
    if (!ink[start] || seen[start]) continue
    let head = 0, tail = 0
    let left = w, right = 0, top = h, bottom = 0
    queue[tail++] = start
    seen[start] = 1
    while (head < tail) {
      const i = queue[head++]
      const x = i % w, y = (i / w) | 0
      if (x < left) left = x
      if (x > right) right = x
      if (y < top) top = y
      if (y > bottom) bottom = y
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
          const j = ny * w + nx
          if (ink[j] && !seen[j]) {
            seen[j] = 1
            queue[tail++] = j
          }
        }
      }
    }
    if (right - left < w * 0.25 && bottom - top < h * 0.12) continue
    for (let k = 0; k < tail; k++) {
      const i = queue[k]
      ink[i] = 0
      // Include the soft edge around the line.
      for (const j of [i, i - 1, i + 1, i - w, i + w, i - 2, i + 2, i - 2 * w, i + 2 * w]) {
        if (j >= 0 && j < shade.length && !(ink[j] && !seen[j])) shade[j] = 255
      }
    }
  }
}

/** Angle of the text rows in radians: at the right angle, ink piles up into sharp rows. */
function tilt(ink: Uint8Array, w: number, h: number): number {
  const points: number[] = []
  for (let y = 0; y < h; y += 3) for (let x = 0; x < w; x += 3) if (ink[y * w + x]) points.push(x, y)
  let best = 0
  let bestScore = -1
  for (let degrees = -12; degrees <= 12; degrees += 0.5) {
    const slope = Math.tan((degrees * Math.PI) / 180)
    const rows = new Float64Array(Math.ceil((h + w) / 4) + 2)
    const shift = slope > 0 ? slope * w : 0
    for (let i = 0; i < points.length; i += 2) rows[((points[i + 1] - points[i] * slope + shift) / 4) | 0]++
    let score = 0
    for (const n of rows) score += n * n
    if (score > bestScore) {
      bestScore = score
      best = degrees
    }
  }
  return (best * Math.PI) / 180
}

function straighten(source: HTMLCanvasElement, angle: number): HTMLCanvasElement {
  const margin = 30
  const { width: w, height: h } = source
  const out = document.createElement('canvas')
  out.width = Math.ceil(w * Math.cos(angle) + h * Math.abs(Math.sin(angle))) + margin * 2
  out.height = Math.ceil(h * Math.cos(angle) + w * Math.abs(Math.sin(angle))) + margin * 2
  const ctx = out.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, out.width, out.height)
  ctx.translate(out.width / 2, out.height / 2)
  ctx.rotate(-angle)
  ctx.drawImage(source, -w / 2, -h / 2)
  return out
}

function shrink(source: HTMLCanvasElement, by: number): HTMLCanvasElement {
  const out = document.createElement('canvas')
  out.width = Math.max(1, Math.round(source.width * by))
  out.height = Math.max(1, Math.round(source.height * by))
  const ctx = out.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, out.width, out.height)
  return out
}

/** The reader can stall instead of failing, for example when a download breaks off. */
function limit<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The label reader took too long')), ms)
    work.then(resolve, reject).finally(() => clearTimeout(timer))
  })
}

/** Reads a nutrition table on this device; the photo is never uploaded. Loads about 7 MB the first time. */
export async function readLabel(photo: HTMLCanvasElement, box: Box): Promise<LabelReading> {
  const plain = crop(photo, box)
  const [{ createWorker, PSM }, worker, core, eng] = await Promise.all([
    import('tesseract.js'),
    import('tesseract.js/dist/worker.min.js?url'),
    import('tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url'),
    import('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url'),
  ])
  const absolute = (url: string) => new URL(url, location.href).href
  const starting = createWorker('eng', 1, {
    // The reader appends "/eng.traineddata.gz"; the query keeps our hashed file name intact.
    langPath: absolute(eng.default) + '?file=',
    workerPath: absolute(worker.default),
    corePath: absolute(core.default),
    workerBlobURL: false,
    cacheMethod: 'none',
  })
  const reader = await limit(starting, 60_000)
  try {
    const readings: RawReading[] = []
    // SINGLE_BLOCK keeps table rows together; later passes try smaller letters, light text on dark, then the untouched photo.
    const clean = blackOnWhite(plain)
    const passes = [
      [() => clean, PSM.SINGLE_BLOCK],
      [() => shrink(clean, 0.55), PSM.SINGLE_BLOCK],
      [() => blackOnWhite(plain, true), PSM.SINGLE_BLOCK],
      [() => plain, PSM.SINGLE_BLOCK],
    ] as const
    for (const [image, mode] of passes) {
      await reader.setParameters({ tessedit_pageseg_mode: mode })
      const { data } = await limit(reader.recognize(image()), 45_000)
      readings.push(parseLabel(data.text))
      if (combine(readings).verified) break
    }
    return combine(readings)
  } finally {
    await reader.terminate()
  }
}
