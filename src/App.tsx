import { useEffect, useState } from 'react'
import { AddFood } from './components/AddFood'
import { Portion, type PortionValue } from './components/Portion'
import { Settings } from './components/Settings'
import { Thali } from './components/Thali'
import { Trends } from './components/Trends'
import { DietMark, Icon, Logo, Sheet } from './components/ui'
import { dateKey, entryNutrients, fmt, g, parseKey, shiftDay, sum } from './lib/nutrition'
import { useStore } from './lib/store'
import { looseUnit } from './lib/units'
import { MEALS, type Entry, type Food, type Meal } from './lib/types'

function mealNow(): Meal {
  const h = new Date().getHours()
  return h < 11 ? 'Breakfast' : h < 16 ? 'Lunch' : h < 19 ? 'Snacks' : 'Dinner'
}

function dayTitle(key: string, today: string) {
  if (key === today) return 'Today'
  if (key === shiftDay(today, -1)) return 'Yesterday'
  return parseKey(key).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
}

const amount = (e: Entry) => {
  const loose = looseUnit(e.serving)
  const base = loose ? `${e.qty} ${loose}` : `${e.qty} × ${e.serving.label}`
  return e.extraFatTsp ? `${base} + ${e.extraFatTsp} tsp ghee/oil` : base
}

export function App() {
  const { data, update, saveFailed } = useStore()
  const [tab, setTab] = useState<'day' | 'trends' | 'settings'>('day')
  const [today, setToday] = useState(dateKey)
  const [day, setDay] = useState(today)
  const [adding, setAdding] = useState<{ meal: Meal; scan: boolean } | null>(null)
  const [editing, setEditing] = useState<Entry | null>(null)

  // An installed app stays open overnight; move on when it is next looked at.
  useEffect(() => {
    const check = () => {
      const now = dateKey()
      if (document.visibilityState !== 'visible' || now === today) return
      setDay((d) => (d === today ? now : d))
      setToday(now)
    }
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [today])

  const entries = data.entries.filter((e) => e.date === day)
  const before = data.entries.filter((e) => e.date === shiftDay(day, -1))
  const total = sum(entries)

  const saveFood = (food: Food) =>
    update((d) => ({ ...d, foods: [food, ...d.foods.filter((f) => f.id !== food.id)] }))

  const add = (food: Food, v: PortionValue) => {
    if (food.source === 'off') saveFood(food)
    update((d) => ({ ...d, entries: [...d.entries, { id: crypto.randomUUID(), date: day, food, ...v }] }))
    setAdding(null)
  }

  const repeat = (meal: Meal) =>
    update((d) => ({
      ...d,
      entries: [...d.entries, ...before.filter((e) => e.meal === meal).map((e) => ({ ...e, id: crypto.randomUUID(), date: day }))],
    }))

  return (
    <>
      {saveFailed && <p className="banner" role="alert">Your last change could not be saved: this browser’s storage is full or blocked.</p>}

      {tab === 'day' && (
        <main className="day">
          <Logo />
          <header className="day-nav">
            <button className="icon-btn" onClick={() => setDay(shiftDay(day, -1))} aria-label="Previous day"><Icon name="back" /></button>
            <h1>{dayTitle(day, today)}</h1>
            <button className="icon-btn" disabled={day >= today} onClick={() => setDay(shiftDay(day, 1))} aria-label="Next day"><Icon name="next" /></button>
          </header>
          <Thali total={total} goals={data.goals} />
          <div className="actions">
            <button className="primary" onClick={() => setAdding({ meal: mealNow(), scan: false })}><Icon name="plus" />Add food</button>
            <button className="secondary" onClick={() => setAdding({ meal: mealNow(), scan: true })}><Icon name="scan" />Scan pack</button>
          </div>
          <div className="meals">
            {MEALS.map((meal) => {
              const items = entries.filter((e) => e.meal === meal)
              return (
                <section className="card meal" key={meal}>
                  <header>
                    <h2>{meal}</h2>
                    {items.length > 0 && <span>{fmt(sum(items).kcal)} kcal</span>}
                    <button className="icon-btn" onClick={() => setAdding({ meal, scan: false })} aria-label={`Add to ${meal}`}><Icon name="plus" /></button>
                  </header>
                  {items.length > 0 ? (
                    <ul className="food-list">
                      {items.map((e) => {
                        const n = entryNutrients(e)
                        return (
                          <li key={e.id}>
                            <button onClick={() => setEditing(e)}>
                              <DietMark diet={e.food.diet} />
                              <span className="grow">{e.food.name}<small>{amount(e)}</small><small>P {g(n.protein)} · C {g(n.carbs)} · F {g(n.fat)} g</small></span>
                              <span className="kcal">{fmt(n.kcal)}<small>kcal</small></span>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  ) : before.some((e) => e.meal === meal) && (
                    <button className="link" onClick={() => repeat(meal)}>Same as the day before</button>
                  )}
                </section>
              )
            })}
          </div>
        </main>
      )}
      {tab === 'trends' && <Trends data={data} onOpenDay={(key) => { setDay(key); setTab('day') }} />}
      {tab === 'settings' && <Settings data={data} update={update} />}

      <nav className="tabs" aria-label="Main">
        {([['day', 'Diary', 'day'], ['trends', 'Week', 'trend'], ['settings', 'Settings', 'gear']] as const).map(([id, text, icon]) => (
          <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => { setTab(id); scrollTo(0, 0) }}><Icon name={icon} />{text}</button>
        ))}
      </nav>

      {adding && (
        <AddFood data={data} meal={adding.meal} startWithScan={adding.scan} onAdd={add} onSaveFood={saveFood} onClose={() => setAdding(null)} />
      )}
      {editing && (
        <Sheet title="Edit" onClose={() => setEditing(null)}>
          <Portion
            food={editing.food}
            initial={editing}
            submitLabel={() => 'Save changes'}
            onSubmit={(v) => {
              update((d) => ({ ...d, entries: d.entries.map((e) => (e.id === editing.id ? { ...e, ...v } : e)) }))
              setEditing(null)
            }}
            onDelete={() => {
              update((d) => ({ ...d, entries: d.entries.filter((e) => e.id !== editing.id) }))
              setEditing(null)
            }}
          />
        </Sheet>
      )}
    </>
  )
}
