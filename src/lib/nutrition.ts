import type { Entry, Goals, Nutrients } from './types'

export const ZERO: Nutrients = { kcal: 0, protein: 0, carbs: 0, fat: 0, fibre: 0 }

/** One teaspoon of ghee, oil or butter: 5 g of fat. */
const FAT_G_PER_TSP = 5
const KCAL_PER_TSP = 45

export function entryNutrients(e: Pick<Entry, 'food' | 'serving' | 'qty' | 'extraFatTsp'>): Nutrients {
  const k = (e.serving.grams * e.qty) / 100
  const p = e.food.per100
  return {
    kcal: p.kcal * k + e.extraFatTsp * KCAL_PER_TSP,
    protein: p.protein * k,
    carbs: p.carbs * k,
    fat: p.fat * k + e.extraFatTsp * FAT_G_PER_TSP,
    fibre: p.fibre * k,
  }
}

export function sum(entries: Entry[]): Nutrients {
  return entries.map(entryNutrients).reduce(
    (a, b) => ({
      kcal: a.kcal + b.kcal,
      protein: a.protein + b.protein,
      carbs: a.carbs + b.carbs,
      fat: a.fat + b.fat,
      fibre: a.fibre + b.fibre,
    }),
    ZERO,
  )
}

export interface Profile {
  sex: 'female' | 'male'
  age: number
  heightCm: number
  weightKg: number
  activity: number
  aim: 'lose' | 'maintain' | 'gain'
}

/** Split calories 50% carbs / 20% protein / 30% fat. */
export function macrosFor(kcal: number): Goals {
  return {
    kcal,
    protein: Math.round((kcal * 0.2) / 4),
    carbs: Math.round((kcal * 0.5) / 4),
    fat: Math.round((kcal * 0.3) / 9),
  }
}

/** Mifflin-St Jeor resting energy × activity, ±400 kcal for the aim, never below a safe floor. */
export function suggestGoal(p: Profile): Goals {
  const bmr = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'male' ? 5 : -161)
  const shift = p.aim === 'lose' ? -400 : p.aim === 'gain' ? 400 : 0
  const floor = p.sex === 'male' ? 1500 : 1200
  return macrosFor(Math.max(floor, Math.round((bmr * p.activity + shift) / 10) * 10))
}

export function dateKey(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function parseKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function shiftDay(key: string, days: number): string {
  const d = parseKey(key)
  d.setDate(d.getDate() + days)
  return dateKey(d)
}

export const fmt = (n: number) => Math.round(n).toLocaleString('en-IN')
/** Grams: one decimal under 10, whole above. */
export const g = (n: number) => (n < 10 ? String(Math.round(n * 10) / 10) : String(Math.round(n)))
