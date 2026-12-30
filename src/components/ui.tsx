import { useEffect, useRef, type ReactNode } from 'react'
import type { Diet } from '../lib/types'

const PATHS = {
  plus: 'M12 5v14M5 12h14',
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  close: 'M6 6l12 12M18 6L6 18',
  scan: 'M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M8 9v6M11 9v6M13.5 9v6M16 9v6',
  search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l4 4',
  day: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 16a4 4 0 100-8 4 4 0 000 8z',
  trend: 'M5 20v-7M12 20V5M19 20v-10',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9a2 2 0 100-4 2 2 0 000 4zM9 19a2 2 0 100-4 2 2 0 000 4z',
}

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}

const DIET_LABEL: Record<Diet, string> = { veg: 'Vegetarian', egg: 'Contains egg', nonveg: 'Non-vegetarian', unknown: '' }

/** The veg / non-veg mark Indian packs carry. */
export function DietMark({ diet }: { diet: Diet }) {
  if (diet === 'unknown') return null
  return (
    <svg className={`diet ${diet}`} viewBox="0 0 16 16" role="img" aria-label={DIET_LABEL[diet]}>
      <rect x="1" y="1" width="14" height="14" rx="2" />
      {diet === 'nonveg' ? <path d="M8 4l4.4 7.6H3.6z" /> : <circle cx="8" cy="8" r="3.6" />}
    </svg>
  )
}

/** Full-height modal built on <dialog>, which gives us focus trapping and Escape. */
export function Sheet({ title, onClose, onBack, children }: {
  title: string
  onClose: () => void
  onBack?: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        ;(onBack ?? onClose)()
      }}
    >
      <header className="sheet-head">
        {onBack && <button className="icon-btn" onClick={onBack} aria-label="Back"><Icon name="back" /></button>}
        <h2>{title}</h2>
        <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
      </header>
      <div className="sheet-body">{children}</div>
    </dialog>
  )
}

export function Stepper({ label, value, onChange, step, min = 0 }: {
  label: string
  value: string
  onChange: (v: string) => void
  step: number
  min?: number
}) {
  const bump = (by: number) => {
    const next = Math.max(min, (Number(value) || 0) + by)
    onChange(String(Math.round(next * 100) / 100))
  }
  return (
    <div className="stepper">
      <button type="button" onClick={() => bump(-step)} aria-label={`Less ${label}`}>−</button>
      <input
        inputMode="decimal"
        value={value}
        aria-label={label}
        onFocus={(e) => e.target.select()}
        onChange={(e) => onChange(e.target.value.replace(',', '.'))}
      />
      <button type="button" onClick={() => bump(step)} aria-label={`More ${label}`}>+</button>
    </div>
  )
}
