import { fmt, g } from '../lib/nutrition'
import type { Goals, Nutrients } from '../lib/types'

const R = 156
const LENGTH = 2 * Math.PI * R

function Katori({ name, value, goal, tone }: { name: string; value: number; goal: number; tone: string }) {
  const fill = Math.min(1, value / goal)
  return (
    <div className="katori">
      <div className={`bowl ${tone}`}>
        <div className="level" style={{ height: `${fill * 100}%` }} />
      </div>
      <strong>{name}</strong>
      <span>{g(value)} / {goal} g</span>
    </div>
  )
}

/** The day as a thali: calories run round the rim, each macro fills a katori. */
export function Thali({ total, goals }: { total: Nutrients; goals: Goals }) {
  const left = Math.round(goals.kcal) - Math.round(total.kcal)
  const done = Math.min(1, total.kcal / goals.kcal)
  return (
    <section className="thali" aria-label="Totals for the day">
      <svg viewBox="0 0 330 330" aria-hidden="true">
        <circle className="plate" cx="165" cy="165" r="164" />
        <circle className="rim" cx="165" cy="165" r={R} />
        {done > 0 && (
          <circle className="rim-fill" cx="165" cy="165" r={R} strokeDasharray={`${done * LENGTH} ${LENGTH}`} />
        )}
      </svg>
      <div className="thali-inner">
        <div className="headline">
          <strong>{fmt(total.kcal)}</strong>
          <span>of {fmt(goals.kcal)} kcal</span>
          <span className={left < 0 ? 'over' : 'left'}>
            {left < 0 ? `${fmt(-left)} over goal` : `${fmt(left)} left`}
          </span>
        </div>
        <div className="katoris">
          <Katori name="Protein" value={total.protein} goal={goals.protein} tone="protein" />
          <Katori name="Carbs" value={total.carbs} goal={goals.carbs} tone="carbs" />
          <Katori name="Fat" value={total.fat} goal={goals.fat} tone="fat" />
        </div>
      </div>
    </section>
  )
}
