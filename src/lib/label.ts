import type { Nutrients } from './types'

/** What one attempt at a photo found, before any cross-checking. */
export interface RawReading {
  values: Partial<Nutrients>
  basis: '100' | 'serving'
  /** Serving size printed on the pack, in g or ml. */
  servingGrams?: number
}

export interface LabelReading extends RawReading {
  /** The calories agree with the macros. Good evidence, not proof. */
  verified: boolean
  /** All four main values were read but contradict each other, so something was misread. */
  contradictory: boolean
}

const ROWS: Record<Exclude<keyof Nutrients, 'kcal'>, RegExp> = {
  protein: /pr[o0]t[ea][il1]?n\w*/i,
  carbs: /\b[c(]?arb[o0]?h?(\w*(\s?dr\w+)?)/i,
  fat: /(?<!(satur\w*|trans|unsat\w*|mono\w*|poly\w*|milk|acid)[\s-]*(fatty\s*)?)\bfats?\b(?!\s*(ty|acid))|total\s*[fb(]?a?[tlg]{1,2}\b/i,
  fibre: /fib(re|er)\w*/i,
}

/** Numbers in a row, without percentages (the %RDA column) or bracketed units. */
function numbers(text: string): number[] {
  const t = text
    .replace(/\((k?cal|kj|g|mg|gm|gms|ml|%)[^)]*\)/gi, ' ')
    .replace(/(\d)\s*,\s*(\d{1,2})(?!\d)/g, '$1.$2')
    .replace(/(?<=\d),(?=\d{3})/g, '')
    .replace(/(^|\s)[oO](?=[.,]\d|\s*g\b)/g, '$10')
  return [...t.matchAll(/(\d+(?:\.\d+)?)\s*(%|mg\b|mcg\b)?/gi)].filter((m) => !m[2]).map((m) =>
    // Labels give one decimal, so "19.99" is "19.9g" with the g misread.
    Number(m[1].replace(/(\.\d)9$/, '$1')))
}

/** Labels printed as a paragraph run on: stop where the next nutrient's name starts. */
const ownPart = (text: string) => text.match(/^\D*[\d.,\s]*[^a-z]*(?:[a-z]{1,4}\b[^a-z]*)*/i)?.[0] ?? text

/** An energy row may give kJ, kcal or both; returns kcal only. */
function energies(line: string): number[] {
  const tagged = [...line.matchAll(/(\d+(?:[.,]\d+)?)\s*k[ce]?al/gi)].map((m) => Number(m[1].replace(',', '.')))
  if (tagged.length) return tagged
  const all = numbers(ownPart(line).replace(/\bper\s*100\s*(g|ml)\w*/gi, ' '))
  const isKj = (n: number, m: number) => n / m > 4.1 && n / m < 4.28
  const paired = all.filter((n) => all.some((m) => isKj(m, n)))
  if (paired.length) return paired
  return /kj/i.test(line) && !/cal/i.test(line) ? all.map((n) => n / 4.184) : all
}

const agrees = (kcal: number, protein: number, carbs: number, fat: number) => {
  const expected = 4 * protein + 4 * carbs + 9 * fat
  return protein + carbs + fat <= 101 && Math.abs(kcal - expected) <= Math.max(3, expected * 0.035)
}

/** Finds the nutrition table in text read from a photo of a pack. */
export function parseLabel(text: string): RawReading {
  const lines = text.split('\n').map((l) => l.replace(/[|\[\]{}_~]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean)

  const size =
    text.match(/serv\w*\s*size\D{0,14}(\d+(?:\.\d+)?)\s*(g|ml)/i) ??
    text.match(/(?:per\s*)?serv(?:e|ing)\s*[=(:]?\s*(\d+(?:\.\d+)?)\s*(g|ml)/i)
  const servingGrams = size && Number(size[1]) > 0 ? Number(size[1]) : undefined

  // Which column holds the per-100 g values?
  const heads = lines.filter((l) => !/size|servings?\s*(per|in)/i.test(l))
  const has100 = heads.some((l) => /100\s*(g|m)/i.test(l))
  const both = heads.find((l) => /100\s*(g|m)/i.test(l) && /serv|portion/i.test(l) && !/rda|%/i.test(l))
  const column = both && both.search(/serv|portion/i) < both.search(/100\s*(g|m)/i) ? 1 : 0
  const perServing = heads.some((l) => /per\s*(serv|portion|pack)/i.test(l) && (/amount/i.test(l) || !/rda|%/i.test(l)))
  const basis = !has100 && !/\b[1l][0o]{2}\s*[gm]/i.test(text) && perServing ? 'serving' : '100'
  const pick = (n: number[]) => n[column] ?? n[0]

  const values: Partial<Nutrients> = {}
  for (const line of lines) {
    if (values.kcal === undefined && /energy|calori|\d\s*kcal/i.test(line)) {
      const kcal = pick(energies(line.replace(/^.*?(energy|calories?)/i, '')))
      // "Calories 0" is a slogan on soft drinks as often as it is a reading.
      if (kcal !== undefined && kcal > 0 && kcal <= 910) values.kcal = kcal
    }
    for (const [key, name] of Object.entries(ROWS) as [keyof typeof ROWS, RegExp][]) {
      if (values[key] !== undefined) continue
      const m = line.match(name)
      if (!m) continue
      const v = pick(numbers(ownPart(line.slice(m.index! + m[0].length))))
      // Above 100 g only a lost decimal point explains it; combine() may restore it.
      if (v !== undefined && v < 1000) values[key] = v
    }
  }
  return { values, basis, servingGrams }
}

/**
 * Merges several attempts at one photo. Calories must equal the energy in the macros, which
 * tells us which attempt to believe and where a decimal point was lost ("68" for "6.8").
 */
export function combine(readings: RawReading[]): LabelReading {
  const candidates = (key: keyof Nutrients, repair: boolean) => {
    const found: { value: number; cost: number }[] = []
    readings.forEach((r, i) => {
      const v = r.values[key]
      if (v === undefined) return
      found.push({ value: v, cost: i * 0.1 })
      if (repair && Number.isInteger(v) && v >= 10) found.push({ value: v / 10, cost: 1 + i * 0.1 })
    })
    return found
  }
  const servingGrams = readings.find((r) => r.servingGrams)?.servingGrams
  // Per 100 g is the norm on Indian packs, so "per serving" needs every useful attempt to say so.
  const useful = readings.filter((r) => r.values.kcal !== undefined)
  const basis = useful.length && useful.every((r) => r.basis === 'serving') ? 'serving' : '100'
  const fibre = readings.map((r) => r.values.fibre).find((v) => v !== undefined && v <= 100)

  let best: { values: Partial<Nutrients>; cost: number } | undefined
  for (const k of candidates('kcal', false))
    for (const p of candidates('protein', true))
      for (const c of candidates('carbs', true))
        for (const f of candidates('fat', true)) {
          const cost = k.cost + p.cost + c.cost + f.cost
          if ((!best || cost < best.cost) && agrees(k.value, p.value, c.value, f.value)) {
            best = { cost, values: { kcal: k.value, protein: p.value, carbs: c.value, fat: f.value } }
          }
        }
  const extra = fibre === undefined ? {} : { fibre }
  if (best) return { values: { ...best.values, ...extra }, basis, servingGrams, verified: true, contradictory: false }

  const values: Partial<Nutrients> = extra
  for (const key of ['kcal', 'protein', 'carbs', 'fat'] as const) {
    const v = candidates(key, false)[0]?.value
    if (v !== undefined && (key === 'kcal' || v <= 100)) values[key] = v
  }
  const { kcal, protein, carbs, fat } = values
  const contradictory = [kcal, protein, carbs, fat].every((v) => v !== undefined)
  return { values, basis, servingGrams, verified: false, contradictory }
}
