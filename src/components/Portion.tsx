import { useState } from 'react'
import { entryNutrients, fmt, g } from '../lib/nutrition'
import { MEALS, type Food, type Meal, type Serving } from '../lib/types'
import { looseServings, looseUnit, size, unitOf } from '../lib/units'
import { DietMark, Stepper } from './ui'

export interface PortionValue {
  serving: Serving
  qty: number
  extraFatTsp: number
  meal: Meal
}

export function Portion({ food, initial, submitLabel, onSubmit, onDelete, onEditFood }: {
  food: Food
  initial: PortionValue
  submitLabel: (meal: Meal) => string
  onSubmit: (v: PortionValue) => void
  onDelete?: () => void
  onEditFood?: () => void
}) {
  const [serving, setServing] = useState(initial.serving)
  const [qty, setQty] = useState(String(initial.qty))
  const [fat, setFat] = useState(String(initial.extraFatTsp))
  const [meal, setMeal] = useState(initial.meal)

  const unit = unitOf(food)
  const loose = looseUnit(serving)
  const options = [...food.servings, ...looseServings(unit)]
  // The food's servings may have been edited since this entry was logged.
  if (!options.some((s) => s.label === serving.label && s.grams === serving.grams)) options.unshift(serving)

  const q = Number(qty)
  const f = Number(fat || 0)
  const valid = Number.isFinite(q) && q > 0 && q <= 10000 && Number.isFinite(f) && f >= 0 && f <= 100
  const n = entryNutrients({ food, serving, qty: valid ? q : 0, extraFatTsp: valid ? f : 0 })

  const pick = (s: Serving) => {
    if (s.label === serving.label && s.grams === serving.grams) return
    // Keep the same amount of food when moving to an exact amount.
    const total = Math.round((q || 1) * serving.grams)
    if (looseUnit(s)) setQty(String(total / s.grams))
    else if (loose) setQty('1')
    setServing(s)
  }

  return (
    <form
      className="portion"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) onSubmit({ serving, qty: q, extraFatTsp: f, meal })
      }}
    >
      <div className="food-title">
        <DietMark diet={food.diet} />
        <div>
          <h3>{food.name}</h3>
          <p>{food.brand ? `${food.brand} · ` : ''}{fmt(food.per100.kcal)} kcal per 100 {unit}</p>
        </div>
      </div>

      <div className="result" aria-live="polite">
        <div className="big"><strong>{fmt(n.kcal)}</strong> kcal</div>
        <dl>
          <div className="protein"><dt>Protein</dt><dd>{g(n.protein)} g</dd></div>
          <div className="carbs"><dt>Carbs</dt><dd>{g(n.carbs)} g</dd></div>
          <div className="fat"><dt>Fat</dt><dd>{g(n.fat)} g</dd></div>
          <div className="fibre"><dt>Fibre</dt><dd>{g(n.fibre)} g</dd></div>
        </dl>
      </div>

      <fieldset>
        <legend>Serving</legend>
        <div className="chips">
          {options.map((s) => (
            <button
              type="button"
              key={s.label + s.grams}
              aria-pressed={s.label === serving.label && s.grams === serving.grams}
              onClick={() => pick(s)}
            >
              {s.label}{!looseUnit(s) && !s.label.includes(size(s.grams, unit)) && <small> {size(s.grams, unit)}</small>}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="row">
        <span>{loose ? `Amount in ${loose}` : 'How many'}</span>
        <Stepper label="quantity" value={qty} onChange={setQty} step={!loose ? 0.5 : serving.grams === 1 ? 10 : 0.1} />
      </div>
      <div className="row">
        <span>Extra ghee, oil or butter<small>Teaspoons on top of a usual recipe</small></span>
        <Stepper label="extra ghee or oil" value={fat} onChange={setFat} step={0.5} />
      </div>

      <fieldset>
        <legend>Meal</legend>
        <div className="chips">
          {MEALS.map((m) => (
            <button type="button" key={m} aria-pressed={m === meal} onClick={() => setMeal(m)}>{m}</button>
          ))}
        </div>
      </fieldset>

      {!valid && <p className="error" role="alert">Enter an amount above zero.</p>}
      <button className="primary" disabled={!valid}>{submitLabel(meal)}</button>
      <div className="links">
        {onEditFood && <button type="button" className="link" onClick={onEditFood}>Correct nutrition values</button>}
        {onDelete && <button type="button" className="link danger" onClick={onDelete}>Remove from diary</button>}
      </div>
    </form>
  )
}
