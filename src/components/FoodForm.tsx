import { useState } from 'react'
import type { LabelReading } from '../lib/label'
import type { Food, Nutrients, Unit } from '../lib/types'
import { parseUnit } from '../lib/units'
import { LabelPhoto } from './LabelPhoto'

export interface Draft {
  id?: string
  name?: string
  brand?: string
  barcode?: string
  unit?: Unit
  per100?: Partial<Nutrients>
  serving?: { label: string; grams: number }
}

const FIELDS = [
  ['kcal', 'Calories (kcal)'],
  ['protein', 'Protein (g)'],
  ['carbs', 'Carbs (g)'],
  ['fat', 'Total fat (g)'],
  ['fibre', 'Fibre (g), optional'],
] as const

const UNITS = [['g', 'g'], ['kg', 'kg'], ['ml', 'ml'], ['l', 'L']] as const

const show = (n?: number) => (n === undefined ? '' : String(Math.round(n * 10) / 10))

export function FoodForm({ draft, note, onSave }: { draft: Draft; note?: string; onSave: (f: Food) => void }) {
  const [name, setName] = useState(draft.name ?? '')
  const [label, setLabel] = useState(draft.serving?.label ?? 'serving')
  const [grams, setGrams] = useState(String(draft.serving?.grams ?? 100))
  const [measure, setMeasure] = useState<string>(draft.unit ?? 'g')
  const { unit, times } = parseUnit(measure)!
  const [basis, setBasis] = useState<'100' | 'serving'>('100')
  const [values, setValues] = useState<Record<string, string>>(
    Object.fromEntries(FIELDS.map(([k]) => [k, show(draft.per100?.[k])])),
  )
  const [error, setError] = useState('')

  const useReading = (r: LabelReading) => {
    setError('')
    // Blank out what this photo did not show, so a wrong number from an earlier try cannot linger.
    setValues((old) => ({ ...old, kcal: '', protein: '', carbs: '', fat: '', ...Object.fromEntries(Object.entries(r.values).map(([k, v]) => [k, show(v)])) }))
    setBasis(r.basis)
    if (r.servingGrams) setGrams(String(r.servingGrams))
    // The reading is in plain g or ml. Without a printed size, 1 kg typed earlier must become 1000.
    else if (r.unit && Number(grams) > 0) setGrams(String(Number(grams) * times))
    if (r.unit) setMeasure(r.unit)
  }

  const save = () => {
    const amount = Number(grams.replace(',', '.')) * times
    if (!name.trim()) return setError('Give the food a name.')
    if (!(amount > 0)) return setError('Enter how much one serving is.')
    const n = {} as Nutrients
    for (const [k, title] of FIELDS) {
      const text = values[k].trim().replace(',', '.')
      const v = Number(text)
      if ((!text && k !== 'fibre') || !Number.isFinite(v) || v < 0) return setError(`Enter a number for ${title}. Use 0 if there is none.`)
      n[k] = basis === '100' ? v : (v * 100) / amount
    }
    if (n.kcal > 910 || n.protein + n.carbs + n.fat > (unit === 'ml' ? 145 : 108)) {
      return setError(`Those values are more than 100 ${unit} of food can hold. Check whether the label is per 100 ${unit} or per serving.`)
    }
    onSave({
      id: draft.id ?? 'c:' + crypto.randomUUID(),
      name: name.trim(),
      aliases: [],
      group: 'My foods',
      diet: 'unknown',
      brand: draft.brand || undefined,
      barcode: draft.barcode,
      unit,
      per100: n,
      servings: [
        { label: label.trim() || 'serving', grams: amount },
        ...(amount === 100 ? [] : [{ label: `100 ${unit}`, grams: 100 }]),
      ],
      source: 'custom',
    })
  }

  return (
    <form className="food-form" noValidate onSubmit={(e) => { e.preventDefault(); save() }}>
      {note && <p className="note">{note}</p>}
      <LabelPhoto onRead={useReading} />
      <label>Name<input value={name} onChange={(e) => setName(e.target.value)} placeholder="Mummy's rajma" /></label>
      <div className="two">
        <label>Serving name<input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="katori" /></label>
        <label>Serving size
          <span className="with-unit">
            <input inputMode="decimal" value={grams} onChange={(e) => setGrams(e.target.value)} />
            <select value={measure} onChange={(e) => setMeasure(e.target.value)} aria-label="Unit">
              {UNITS.map(([value, title]) => <option key={value} value={value}>{title}</option>)}
            </select>
          </span>
        </label>
      </div>
      <fieldset>
        <legend>Values below are per</legend>
        <div className="chips">
          <button type="button" aria-pressed={basis === '100'} onClick={() => setBasis('100')}>100 {unit}</button>
          <button type="button" aria-pressed={basis === 'serving'} onClick={() => setBasis('serving')}>1 {label.trim() || 'serving'}</button>
        </div>
      </fieldset>
      <div className="two">
        {FIELDS.map(([k, title]) => (
          <label key={k}>{title}
            <input inputMode="decimal" value={values[k]} onChange={(e) => setValues({ ...values, [k]: e.target.value })} />
          </label>
        ))}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary">Save food</button>
    </form>
  )
}
