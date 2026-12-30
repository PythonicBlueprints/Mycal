import { useState } from 'react'
import { dateKey, fmt, macrosFor, suggestGoal, type Profile } from '../lib/nutrition'
import { parseData } from '../lib/store'
import type { AppData, Goals } from '../lib/types'

const GOAL_FIELDS = [['kcal', 'Calories (kcal)'], ['protein', 'Protein (g)'], ['carbs', 'Carbs (g)'], ['fat', 'Fat (g)']] as const
const asText = (goals: Goals) => Object.fromEntries(GOAL_FIELDS.map(([k]) => [k, String(goals[k])])) as Record<keyof Goals, string>

export function Settings({ data, update }: { data: AppData; update: (fn: (d: AppData) => AppData) => void }) {
  const [goals, setGoals] = useState(asText(data.goals))
  const [message, setMessage] = useState('')
  const [backupMessage, setBackupMessage] = useState('')
  const [p, setP] = useState({ sex: 'female', age: '', heightCm: '', weightKg: '', activity: '1.375', aim: 'maintain' })

  const profile = { ...p, age: +p.age, heightCm: +p.heightCm, weightKg: +p.weightKg, activity: +p.activity } as Profile
  const ready = profile.age >= 18 && profile.age <= 100 && profile.heightCm >= 120 && profile.heightCm <= 230 && profile.weightKg >= 30 && profile.weightKg <= 300
  const suggestion = ready ? suggestGoal(profile) : null

  const save = (next: Goals) => {
    if (!Object.values(next).every((v) => Number.isFinite(v) && v > 0)) return setMessage('Every goal needs a number above zero.')
    update((d) => ({ ...d, goals: next }))
    setGoals(asText(next))
    setMessage('Goals saved.')
  }

  const exportFile = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `mycal-${dateKey()}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const importFile = async (file?: File) => {
    if (!file) return
    try {
      const next = parseData(await file.text())
      if (data.entries.length && !confirm(`Replace your current diary (${data.entries.length} items) with this backup (${next.entries.length} items)?`)) return
      update(() => next)
      setGoals(asText(next.goals))
      setBackupMessage(`Restored ${next.entries.length} diary items.`)
    } catch {
      setBackupMessage('That file is not a MyCal backup.')
    }
  }

  const field = (k: 'age' | 'heightCm' | 'weightKg', title: string) => (
    <label>{title}<input inputMode="decimal" value={p[k]} onChange={(e) => setP({ ...p, [k]: e.target.value })} /></label>
  )

  return (
    <main>
      <h1>Settings</h1>
      <section className="card">
        <h2>Daily goals</h2>
        <form onSubmit={(e) => { e.preventDefault(); save(Object.fromEntries(GOAL_FIELDS.map(([k]) => [k, Number(goals[k])])) as unknown as Goals) }}>
          <div className="two">
            {GOAL_FIELDS.map(([k, title]) => (
              <label key={k}>{title}<input inputMode="numeric" value={goals[k]} onChange={(e) => setGoals({ ...goals, [k]: e.target.value })} /></label>
            ))}
          </div>
          {Number(goals.kcal) > 0 && (
            <button type="button" className="link" onClick={() => setGoals(asText(macrosFor(Number(goals.kcal))))}>Work out macros from calories</button>
          )}
          {message && <p role="status">{message}</p>}
          <button className="primary">Save goals</button>
        </form>
      </section>

      <section className="card">
        <h2>Suggest a goal for me</h2>
        <div className="two">
          <label>Sex<select value={p.sex} onChange={(e) => setP({ ...p, sex: e.target.value })}><option value="female">Female</option><option value="male">Male</option></select></label>
          {field('age', 'Age')}
          {field('heightCm', 'Height (cm)')}
          {field('weightKg', 'Weight (kg)')}
          <label>Activity
            <select value={p.activity} onChange={(e) => setP({ ...p, activity: e.target.value })}>
              <option value="1.2">Mostly sitting</option>
              <option value="1.375">Light, walks</option>
              <option value="1.55">Exercise 3–5 days</option>
              <option value="1.725">Hard exercise daily</option>
            </select>
          </label>
          <label>Aim
            <select value={p.aim} onChange={(e) => setP({ ...p, aim: e.target.value })}>
              <option value="lose">Lose slowly</option><option value="maintain">Stay the same</option><option value="gain">Gain slowly</option>
            </select>
          </label>
        </div>
        {suggestion ? (
          <button className="secondary" onClick={() => save(suggestion)}>Use {fmt(suggestion.kcal)} kcal a day</button>
        ) : <p className="muted">Fill in age (18 or over), height and weight.</p>}
        <p className="muted">A general estimate. If you are pregnant, diabetic or have another condition, ask your doctor or dietitian.</p>
      </section>

      <section className="card">
        <h2>Food list</h2>
        <label className="check"><input type="checkbox" checked={data.vegOnly} onChange={(e) => update((d) => ({ ...d, vegOnly: e.target.checked }))} /> Show vegetarian foods only (hides egg and meat)</label>
      </section>

      <section className="card">
        <h2>Backup</h2>
        <p className="muted">Your diary is stored only in this browser. Clearing browser data deletes it, so save a copy now and then.</p>
        <div className="links">
          <button className="secondary" onClick={exportFile}>Download backup</button>
          <label className="secondary file">Restore backup<input type="file" accept="application/json,.json" onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = '' }} /></label>
        </div>
        {backupMessage && <p role="status">{backupMessage}</p>}
      </section>
    </main>
  )
}
