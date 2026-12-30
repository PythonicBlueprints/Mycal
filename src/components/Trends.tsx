import { useState } from 'react'
import { dateKey, fmt, g, parseKey, shiftDay, sum } from '../lib/nutrition'
import type { AppData } from '../lib/types'

const H = 180

export function Trends({ data, onOpenDay }: { data: AppData; onOpenDay: (key: string) => void }) {
  const today = dateKey()
  const [active, setActive] = useState<string | null>(null)
  const days = Array.from({ length: 7 }, (_, i) => {
    const key = shiftDay(today, i - 6)
    const entries = data.entries.filter((e) => e.date === key)
    return { key, logged: entries.length > 0, n: sum(entries) }
  })
  const logged = days.filter((d) => d.logged)
  const avg = (k: 'kcal' | 'protein') => logged.reduce((t, d) => t + d.n[k], 0) / logged.length
  const top = Math.max(data.goals.kcal * 1.2, ...days.map((d) => d.n.kcal * 1.08))
  const y = (kcal: number) => H - (kcal / top) * H
  const name = (key: string, style: 'short' | 'long') => parseKey(key).toLocaleDateString('en-IN', { weekday: style })
  const shown = days.find((d) => d.key === active)

  return (
    <main>
      <h1>Last 7 days</h1>
      {!logged.length ? <p className="empty">Log a meal and your week will show up here.</p> : (
        <>
          <div className="tiles">
            <div><span>Average calories</span><strong>{fmt(avg('kcal'))}</strong><small>kcal on days you logged</small></div>
            <div><span>Average protein</span><strong>{g(avg('protein'))} g</strong><small>goal {data.goals.protein} g</small></div>
          </div>
          <section className="card">
            <h2>Calories per day</h2>
            <p className="readout" aria-live="polite">
              {shown ? `${name(shown.key, 'long')}: ${shown.logged ? `${fmt(shown.n.kcal)} kcal` : 'nothing logged'}` : 'Tap a bar for its value'}
            </p>
            <div className="chart" style={{ height: H }} onMouseLeave={() => setActive(null)}>
              {days.map((d) => (
                <button
                  key={d.key}
                  className={d.key === active ? 'bar on' : 'bar'}
                  onMouseEnter={() => setActive(d.key)}
                  onFocus={() => setActive(d.key)}
                  onClick={() => setActive(d.key)}
                  aria-label={`${name(d.key, 'long')}, ${fmt(d.n.kcal)} kcal`}
                >
                  <i style={{ height: H - y(d.n.kcal) }} />
                </button>
              ))}
              <div className="goal-line" style={{ top: y(data.goals.kcal) }}><span>Goal {fmt(data.goals.kcal)}</span></div>
            </div>
            <div className="axis" aria-hidden="true">{days.map((d) => <span key={d.key}>{d.key === today ? 'Today' : name(d.key, 'short')}</span>)}</div>
          </section>
          <section className="card">
            <table>
              <thead><tr><th>Day</th><th>kcal</th><th>Protein</th><th>Carbs</th><th>Fat</th></tr></thead>
              <tbody>
                {[...days].reverse().map((d) => (
                  <tr key={d.key}>
                    <th><button className="link" onClick={() => onOpenDay(d.key)}>{parseKey(d.key).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</button></th>
                    {d.logged
                      ? <><td>{fmt(d.n.kcal)}</td><td>{g(d.n.protein)} g</td><td>{g(d.n.carbs)} g</td><td>{g(d.n.fat)} g</td></>
                      : <td colSpan={4} className="muted">Nothing logged</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </main>
  )
}
