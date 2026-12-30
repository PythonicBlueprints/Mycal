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

/** The name as the logo: the C is the calorie ring. */
export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 125 44" role="img" aria-label="MyCal">
      <path d="M4.7 4H13.2L16.2 13.9Q16.5 14.7 16.8 15.9Q17.2 17.1 17.5 18.4Q17.8 19.6 18.1 20.9Q18.4 22.2 18.6 23.3H18.8Q19 22.1 19.3 20.7Q19.7 19.3 20 18Q20.3 16.7 20.6 15.6Q20.9 14.5 21.1 13.9L24.1 4H32.5L34.5 32H28.2L27.7 22.5Q27.6 21.2 27.6 19.6Q27.5 18.1 27.5 16.4Q27.5 14.8 27.5 13.2Q27.5 11.6 27.5 10.3H27.3Q27 11.7 26.6 13.3Q26.3 14.8 25.9 16.4Q25.5 17.9 25.1 19.3Q24.7 20.8 24.3 22L21.2 32H16.1L12.9 22Q12.5 20.8 12.1 19.3Q11.7 17.9 11.3 16.4Q10.9 14.8 10.6 13.3Q10.2 11.7 9.9 10.3H9.8Q9.9 11.7 9.8 13.3Q9.8 15 9.8 16.7Q9.7 18.3 9.7 19.9Q9.6 21.4 9.5 22.5L9.1 32H2.8ZM37.6 10.7H44.8L48.3 20.2L49.7 25.4H49.9L51.3 20.1L54.3 10.7H61L53.3 32.4Q52.7 34.2 51.9 35.9Q51 37.7 49.8 39.2Q48.6 40.7 46.9 41.9Q45.1 43.2 42.7 44L40 38.9Q42.6 37.9 44.3 36.2Q46 34.5 46.6 32.2L46.7 31.9ZM93.3 12.6Q95.1 11.5 97.4 10.9Q99.6 10.2 102 10.2Q106 10.2 108.4 12.1Q110.8 14 110.8 18.2V32H105.8L105.2 29.9H105Q104.1 31 102.5 31.8Q101 32.5 98.8 32.5Q97 32.5 95.7 32Q94.3 31.4 93.4 30.5Q92.5 29.6 92.1 28.4Q91.6 27.2 91.6 25.8Q91.6 24 92.4 22.6Q93.3 21.3 94.7 20.5Q96 19.6 97.9 19.2Q99.8 18.8 102 18.8H104.2V17.7Q104.2 16.5 103.3 15.8Q102.5 15.2 100.9 15.2Q99.6 15.2 98.3 15.6Q97 16 95.5 16.9ZM104.2 22.8 102.7 22.9Q101.5 22.9 100.7 23.1Q99.8 23.3 99.3 23.7Q98.8 24 98.6 24.5Q98.4 24.9 98.4 25.4Q98.4 26.8 99.2 27.3Q100 27.8 101.1 27.8Q102.1 27.8 103 27.2Q103.9 26.6 104.2 25.8ZM115.7 32V0.3H122.2V32Z" />
      <path className="ring" d="M84.8 9.1A12 12 0 1 0 84.8 26.9" />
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
