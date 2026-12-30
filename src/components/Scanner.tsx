import { useEffect, useRef, useState } from 'react'
import { isValidBarcode, normaliseBarcode } from '../lib/barcode'

/** Loaded on demand: the reader is about 1 MB. */
async function createDetector() {
  const [{ BarcodeDetector, prepareZXingModule }, wasm] = await Promise.all([
    import('barcode-detector/ponyfill'),
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ])
  prepareZXingModule({ overrides: { locateFile: () => wasm.default } })
  return new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a'] })
}

function cameraProblem(e: unknown): string {
  const name = e instanceof DOMException ? e.name : ''
  if (name === 'NotAllowedError') return 'Camera access is blocked. Allow it in your browser settings, or type the number below.'
  if (name === 'NotFoundError') return 'No camera found on this device. Use a photo or type the number.'
  return 'The camera did not start. Use a photo or type the number.'
}

export function Scanner({ onCode }: { onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const report = useRef(onCode)
  report.current = onCode
  const [problem, setProblem] = useState('')
  const [photoError, setPhotoError] = useState('')
  const [typed, setTyped] = useState('')

  useEffect(() => {
    let stopped = false
    let stream: MediaStream | undefined
    let timer = 0

    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setProblem('The live camera needs a secure (https) page. Use a photo or type the number.')
        return
      }
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
      })
      // The sheet may have closed while the permission prompt was open.
      if (stopped) return media.getTracks().forEach((t) => t.stop())
      stream = media
      const el = video.current!
      el.srcObject = media
      await el.play()
      const detector = await createDetector()

      let last = ''
      const tick = async () => {
        if (stopped) return
        const hits = await detector.detect(el).catch(() => [])
        if (stopped) return
        const code = hits.map((h) => h.rawValue).find(isValidBarcode) ?? ''
        // Two matching reads in a row guard against a misread frame.
        if (code && code === last) return report.current(normaliseBarcode(code))
        if (code) last = code
        timer = window.setTimeout(tick, 120)
      }
      tick()
    }
    start().catch((e) => { if (!stopped) setProblem(cameraProblem(e)) })

    return () => {
      stopped = true
      clearTimeout(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  const fromPhoto = async (file?: File) => {
    if (!file) return
    setPhotoError('')
    try {
      const hits = await (await createDetector()).detect(file)
      const code = hits.map((h) => h.rawValue).find(isValidBarcode)
      if (code) report.current(normaliseBarcode(code))
      else setPhotoError('No barcode found in that photo. Try a closer, sharper one.')
    } catch {
      setPhotoError('That photo could not be read. Try another one.')
    }
  }

  const digits = typed.replace(/\D/g, '')
  return (
    <div className="scanner">
      {problem ? <p className="note" role="alert">{problem}</p> : (
        <div className="viewfinder">
          <video ref={video} muted playsInline />
          <div className="guide" />
          <p>Hold the barcode inside the frame</p>
        </div>
      )}
      <label className="secondary file">
        Use a photo
        <input type="file" accept="image/*" onChange={(e) => { fromPhoto(e.target.files?.[0]); e.target.value = '' }} />
      </label>
      {photoError && <p className="error" role="alert">{photoError}</p>}
      <form className="typed" onSubmit={(e) => { e.preventDefault(); if (isValidBarcode(digits)) report.current(normaliseBarcode(digits)) }}>
        <label>Or type the number under the bars
          <input inputMode="numeric" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="8901234567894" />
        </label>
        <button className="secondary" disabled={!isValidBarcode(digits)}>Look up</button>
      </form>
      {digits.length >= 13 && !isValidBarcode(digits) && <p className="error" role="alert">That number does not check out. Look for a mistyped digit.</p>}
    </div>
  )
}
