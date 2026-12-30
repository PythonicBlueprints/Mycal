import { g } from './nutrition'
import type { Food, Serving, Unit } from './types'

export const unitOf = (food: Pick<Food, 'unit'>): Unit => food.unit ?? 'g'

/** Servings for typing an exact amount instead of counting pieces. */
const LOOSE: Record<Unit, (Serving & { short: string })[]> = {
  g: [{ label: 'grams', grams: 1, short: 'g' }, { label: 'kg', grams: 1000, short: 'kg' }],
  ml: [{ label: 'ml', grams: 1, short: 'ml' }, { label: 'litres', grams: 1000, short: 'L' }],
}

export const looseServings = (unit: Unit): Serving[] => LOOSE[unit].map(({ label, grams }) => ({ label, grams }))

/** "g", "kg", "ml" or "L" if the serving is an exact amount, otherwise undefined. */
export const looseUnit = (s: Serving): string | undefined =>
  [...LOOSE.g, ...LOOSE.ml].find((l) => l.label === s.label && l.grams === s.grams)?.short

/** 250 → "250 ml", 1500 → "1.5 L". */
export const size = (amount: number, unit: Unit) =>
  amount >= 1000 ? `${Math.round(amount / 10) / 100} ${unit === 'ml' ? 'L' : 'kg'}` : `${g(amount)} ${unit}`

/** Turns a printed unit into g or ml and how many of them it is. */
export function parseUnit(text: unknown): { unit: Unit; times: number } | undefined {
  const t = String(text ?? '').trim().toLowerCase().replace(/\.$/, '')
  if (/^(g|gms?|grams?|9)$/.test(t)) return { unit: 'g', times: 1 }
  if (/^(kgs?|kilograms?)$/.test(t)) return { unit: 'g', times: 1000 }
  if (/^m[l1i|]s?$/.test(t)) return { unit: 'ml', times: 1 }
  if (/^(l|ltrs?|lit(er|re)s?)$/.test(t)) return { unit: 'ml', times: 1000 }
}
