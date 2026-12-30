import { chooseRows, combine, type LabelReading, type RawReading } from './label'
import type { Picture } from './textboxes'

/** The part of a photo that holds the table, as fractions of its width and height. */
export interface Box { x: number; y: number; w: number; h: number }

const MAX_SIDE = 2200

function crop(photo: HTMLCanvasElement, box: Box, shrink: number): Picture {
  const sw = Math.max(1, photo.width * box.w)
  const sh = Math.max(1, photo.height * box.h)
  const scale = Math.min(1, MAX_SIDE / Math.max(sw, sh)) * shrink
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(sw * scale))
  canvas.height = Math.max(1, Math.round(sh * scale))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(photo, photo.width * box.x, photo.height * box.y, sw, sh, 0, 0, canvas.width, canvas.height)
  const { width, height, data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
  return { width, height, data }
}

let worker: Worker | undefined

/** Text found in a picture, one table row per line, matched into rows in several ways. Runs off the main thread, on this device. */
function readText(picture: Picture): Promise<string[]> {
  worker ??= new Worker(new URL('./reader.worker.ts', import.meta.url), { type: 'module' })
  const w = worker
  return new Promise((resolve, reject) => {
    const fail = (message: string) => {
      w.terminate()
      worker = undefined
      reject(new Error(message))
    }
    const timer = setTimeout(() => fail('The label reader took too long'), 180_000)
    w.onmessage = (e) => {
      clearTimeout(timer)
      if (e.data.error) fail(e.data.error)
      else resolve(e.data.texts)
    }
    w.onerror = (e) => {
      clearTimeout(timer)
      fail(e.message || 'The label reader could not start')
    }
    w.postMessage(picture, [picture.data.buffer])
  })
}

/** Reads a nutrition table; the photo is never uploaded. */
export async function readLabel(photo: HTMLCanvasElement, box: Box): Promise<LabelReading> {
  const readings: RawReading[] = []
  try {
    // A second look at another size often recovers what the first one missed.
    for (const size of [1, 0.6]) {
      readings.push(chooseRows(await readText(crop(photo, box, size))))
      if (combine(readings).close) break
    }
  } finally {
    // The reader holds hundreds of MB; hand it back as soon as it is done.
    worker?.terminate()
    worker = undefined
  }
  return combine(readings)
}
