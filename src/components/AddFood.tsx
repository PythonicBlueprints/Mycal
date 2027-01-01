import { useEffect, useMemo, useRef, useState } from 'react'
import { CUISINES, FOODS, KINDS, REGIONS, inGroup } from '../data/foods'
import { lookupBarcode } from '../lib/barcode'
import { entryNutrients, fmt } from '../lib/nutrition'
import { searchFoods } from '../lib/search'
import type { AppData, Food, Meal } from '../lib/types'
import { FoodForm, type Draft } from './FoodForm'
import { Portion, type PortionValue } from './Portion'
import { Scanner } from './Scanner'
import { unitOf } from '../lib/units'
import { DietMark, Icon, Sheet } from './ui'

type View =
  | { name: 'search' }
  | { name: 'scan' }
  | { name: 'lookup'; code: string; failed: boolean }
  | { name: 'form'; draft: Draft; note?: string }
  | { name: 'portion'; food: Food }


export function AddFood({ data, meal, startWithScan, onAdd, onSaveFood, onClose }: {
  data: AppData
  meal: Meal
  startWithScan: boolean
  onAdd: (food: Food, v: PortionValue) => void
  onSaveFood: (f: Food) => void
  onClose: () => void
}) {
  const [view, setView] = useState<View>(startWithScan ? { name: 'scan' } : { name: 'search' })
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState('')
  const abort = useRef<AbortController>(undefined)
  useEffect(() => () => abort.current?.abort(), [])

  const all = useMemo(() => {
    const foods = [...data.foods, ...FOODS]
    return data.vegOnly ? foods.filter((f) => f.diet === 'veg' || f.diet === 'unknown') : foods
  }, [data.foods, data.vegOnly])

  const recent = useMemo(() => {
    const seen = new Map<string, Food>()
    for (let i = data.entries.length - 1; i >= 0 && seen.size < 12; i--) {
      const { food } = data.entries[i]
      if (!seen.has(food.id)) seen.set(food.id, all.find((f) => f.id === food.id) ?? food)
    }
    return [...seen.values()].filter((f) => !data.vegOnly || f.diet === 'veg' || f.diet === 'unknown')
  }, [data.entries, data.vegOnly, all])

  const typed = query.trim().toLowerCase()
  const named = typed.length < 3 ? [] : [...REGIONS, ...CUISINES].filter((g) => g.toLowerCase().split(/ & |, | /).some((w) => w.startsWith(typed)))
  const results = query.trim()
    ? [
        ...searchFoods(all, query),
        // Typing a cuisine or region ("korean", "kerala") lists its dishes.
        ...named.flatMap((g) => all.filter((f) => inGroup(f, g))),
      ].filter((f, i, list) => list.indexOf(f) === i)
    : group === 'My foods' ? data.foods : all.filter((f) => inGroup(f, group))

  const lookup = async (code: string) => {
    const known = data.foods.find((f) => f.barcode === code)
    // Products saved before the app knew about ml are looked up once more to learn their unit.
    const stale = known?.source === 'off' && !known.unit ? known : undefined
    if (known && !stale) return setView({ name: 'portion', food: known })
    setView({ name: 'lookup', code, failed: false })
    abort.current?.abort()
    const ctl = (abort.current = new AbortController())
    const timer = setTimeout(() => ctl.abort('timeout'), 15000)
    try {
      const r = await lookupBarcode(code, ctl.signal)
      if (r.kind === 'found') setView({ name: 'portion', food: r.food })
      else if (stale) setView({ name: 'portion', food: stale })
      else if (r.kind !== 'missing') {
        setView({
          name: 'form',
          draft: { name: r.name, brand: r.brand, unit: r.unit, per100: r.per100, barcode: code },
          note: r.kind === 'incomplete'
            ? 'This product is listed, but its nutrition table is incomplete. Fill in the rest from a photo of the pack, or type it in.'
            : 'The calories listed for this product do not match its protein, carbs and fat. Copy the calories from the pack and check the other values.',
        })
      } else {
        setView({
          name: 'form',
          draft: { barcode: code },
          note: `Barcode ${code} is not in the product database yet. Take a photo of the nutrition table, or type it in. MyCal remembers it for the next scan.`,
        })
      }
    } catch {
      // Aborted by closing the sheet or starting another lookup: nothing to report.
      if (ctl.signal.aborted && ctl.signal.reason !== 'timeout') return
      setView(stale ? { name: 'portion', food: stale } : { name: 'lookup', code, failed: true })
    } finally {
      clearTimeout(timer)
    }
  }

  const back = () => {
    abort.current?.abort()
    setView({ name: 'search' })
  }

  const title = { search: 'Add food', scan: 'Scan barcode', lookup: 'Looking up', form: 'Nutrition values', portion: 'How much?' }[view.name]

  const startingPortion = (food: Food): PortionValue => {
    const last = data.entries.findLast((e) => e.food.id === food.id)
    return last && unitOf(last.food) === unitOf(food)
      ? { serving: last.serving, qty: last.qty, extraFatTsp: last.extraFatTsp, meal }
      : { serving: food.servings[0], qty: 1, extraFatTsp: 0, meal }
  }

  const list = (foods: Food[]) => (
    <ul className="food-list">
      {foods.map((f) => {
        const s = f.servings[0]
        const { kcal } = entryNutrients({ food: f, serving: s, qty: 1, extraFatTsp: 0 })
        return (
          <li key={f.id}>
            <button onClick={() => setView({ name: 'portion', food: f })}>
              <DietMark diet={f.diet} />
              <span className="grow">{f.name}<small>{f.brand ? `${f.brand} · ` : ''}{/^\d/.test(s.label) ? s.label : `1 ${s.label}`}</small></span>
              <span className="kcal">{fmt(kcal)}<small>kcal</small></span>
            </button>
          </li>
        )
      })}
    </ul>
  )

  return (
    <Sheet title={title} onClose={onClose} onBack={view.name === 'search' ? undefined : back}>
      {view.name === 'search' && (
        <>
          <div className="search-row">
            <label className="search">
              <Icon name="search" />
              <input
                type="search"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Roti, dal, dosa, pizza…"
                aria-label="Search foods"
              />
            </label>
            <button className="icon-btn boxed" onClick={() => setView({ name: 'scan' })} aria-label="Scan barcode"><Icon name="scan" /></button>
          </div>

          {!query.trim() && (
            [
              ['Kinds of food', data.foods.length ? ['My foods', ...KINDS] : KINDS] as const,
              ['Indian regions', REGIONS] as const,
              ['World cuisines', CUISINES] as const,
            ].map(([title, names]) => (
              <div key={title} role="group" aria-label={title}>
                <h3 className="section">{title}</h3>
                <div className="chips scroll">
                  {names.map((name) => (
                    <button key={name} aria-pressed={name === group} onClick={() => setGroup(name === group ? '' : name)}>{name}</button>
                  ))}
                </div>
              </div>
            ))
          )}

          {query.trim() || group ? (
            results.length ? list(results) : <p className="empty">Nothing matches “{query}”. Try another name, or add it as your own food.</p>
          ) : recent.length ? (
            <><h3 className="section">Recent</h3>{list(recent)}</>
          ) : (
            <p className="empty">Search in English or Hindi names: “curd” and “dahi” both work, and spelling need not be exact.</p>
          )}
          <button className="secondary" onClick={() => setView({ name: 'form', draft: { name: query.trim() } })}>Add your own food</button>
        </>
      )}

      {view.name === 'scan' && <Scanner onCode={lookup} />}

      {view.name === 'lookup' && (view.failed ? (
        <div className="stack">
          <p className="note" role="alert">Could not reach the product database for barcode {view.code}. Check your connection and try again.</p>
          <button className="primary" onClick={() => lookup(view.code)}>Try again</button>
          <button className="secondary" onClick={() => setView({ name: 'form', draft: { barcode: view.code } })}>Enter values from the pack</button>
        </div>
      ) : <p className="empty" role="status">Finding product {view.code}…</p>)}

      {view.name === 'form' && (
        <FoodForm
          draft={view.draft}
          note={view.note}
          onSave={(f) => { onSaveFood(f); setView({ name: 'portion', food: f }) }}
        />
      )}

      {view.name === 'portion' && (
        <>
          <Portion
            key={view.food.id}
            food={view.food}
            initial={startingPortion(view.food)}
            submitLabel={(m) => `Add to ${m}`}
            onSubmit={(v) => onAdd(view.food, v)}
            onEditFood={view.food.source === 'builtin' ? undefined : () => {
              const f = view.food
              setView({ name: 'form', draft: { ...f, serving: f.servings[0] } })
            }}
          />
          <p className="source">
            {view.food.source === 'builtin' && view.food.basis === 'usda' && <>Average values from the US Department of Agriculture’s <a href="https://fdc.nal.usda.gov/" target="_blank" rel="noreferrer">FoodData Central</a>. Your own recipe may differ.</>}
            {view.food.basis === 'recipe' && 'Calculated from a typical recipe, using US Department of Agriculture values for each ingredient. Home and restaurant cooking vary, mostly in oil and ghee.'}
            {view.food.source === 'builtin' && !view.food.basis && 'Estimate for a typical recipe. Home and restaurant cooking vary, mostly in oil and ghee.'}
            {view.food.source === 'off' && <>Product data from <a href={`https://world.openfoodfacts.org/product/${view.food.barcode}`} target="_blank" rel="noreferrer">Open Food Facts</a>, added by volunteers. Check it against the pack.</>}
          </p>
        </>
      )}
    </Sheet>
  )
}
