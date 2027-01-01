import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { LabelReading } from '../lib/label'
import type { Box } from '../lib/ocr'

const START: Box = { x: 0, y: 0, w: 1, h: 1 }
const MAX_SIDE = 3000

function describe(r: LabelReading): string {
  const found = (['kcal', 'protein', 'carbs', 'fat'] as const).filter((k) => r.values[k] !== undefined).length
  if (!found) return 'No numbers could be read. Try a closer, straighter photo without glare, with the table filling most of it.'
  if (r.verified) return 'Numbers filled in below, and the calories add up. Compare each one with the photo before saving.'
  if (r.contradictory) return 'Numbers filled in below, but the calories do not match the protein, carbs and fat. At least one was misread, so check them all against the photo.'
  return `Read ${found} of the 4 main numbers. Check those against the photo and fill in the rest.`
}

/** Takes a photo of a pack, lets the user box the nutrition table, and reads it on the device. */
export function LabelPhoto({ onRead }: { onRead: (r: LabelReading) => void }) {
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null)
  const [box, setBox] = useState(START)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const view = useRef<HTMLCanvasElement>(null)
  const from = useRef<{ x: number; y: number } | null>(null)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])

  useEffect(() => {
    if (!photo || !view.current) return
    view.current.width = photo.width
    view.current.height = photo.height
    view.current.getContext('2d')!.drawImage(photo, 0, 0)
  }, [photo])

  const open = async (file?: File) => {
    if (!file) return
    setMessage('')
    try {
      const image = await createImageBitmap(file)
      const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(image.width * scale)
      canvas.height = Math.round(image.height * scale)
      canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
      image.close()
      setPhoto(canvas)
      setBox(START)
    } catch {
      setMessage('That photo could not be opened. Try another one.')
    }
  }

  const rotate = () => {
    if (!photo) return
    const canvas = document.createElement('canvas')
    canvas.width = photo.height
    canvas.height = photo.width
    const ctx = canvas.getContext('2d')!
    ctx.translate(canvas.width, 0)
    ctx.rotate(Math.PI / 2)
    ctx.drawImage(photo, 0, 0)
    setPhoto(canvas)
    setBox({ x: 1 - box.y - box.h, y: box.x, w: box.h, h: box.w })
  }

  const point = (e: PointerEvent) => {
    const r = view.current!.getBoundingClientRect()
    const clamp = (n: number) => Math.max(0, Math.min(1, n))
    return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) }
  }
  const drag = (e: PointerEvent) => {
    if (!from.current || busy) return
    const a = from.current
    const b = point(e)
    const next = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }
    // Ignore taps and tiny slips, which would throw away a good box.
    if (next.w > 0.05 && next.h > 0.03) setBox(next)
  }

  const read = async () => {
    if (!photo) return
    setBusy(true)
    setMessage('')
    try {
      const { readLabel } = await import('../lib/ocr')
      const reading = await readLabel(photo, box)
      if (!alive.current) return
      onRead(reading)
      setMessage(describe(reading))
    } catch {
      if (alive.current) setMessage('The photo could not be read. The first use needs an internet connection. You can also type the numbers in below.')
    } finally {
      if (alive.current) setBusy(false)
    }
  }

  return (
    <div className="label-photo">
      {photo && (
        <>
          <p>The app finds the nutrition table by itself. If numbers come out wrong, drag a box around just the table and read it again.</p>
          <div
            className="frame"
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = point(e) }}
            onPointerMove={drag}
            onPointerUp={() => { from.current = null }}
            onPointerCancel={() => { from.current = null }}
          >
            <canvas ref={view} role="img" aria-label="Your photo of the pack" />
            <div className="box" style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }} />
          </div>
          <div className="buttons">
            <button type="button" className="secondary" disabled={busy} onClick={rotate}>Turn photo</button>
            <button type="button" className="primary" disabled={busy} onClick={read}>{busy ? 'Reading…' : 'Read this table'}</button>
          </div>
        </>
      )}
      {busy && <p role="status">The first time, this downloads about 20 MB and can take a minute or two. The photo stays on your phone.</p>}
      {message && <p className="note" role="status">{message}</p>}
      <label className="secondary file">
        {photo ? 'Use another photo' : 'Photograph the nutrition table'}
        <input type="file" accept="image/*" disabled={busy} onChange={(e) => { open(e.target.files?.[0]); e.target.value = '' }} />
      </label>
    </div>
  )
}
