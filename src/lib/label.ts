import type { Nutrients, Unit } from './types'
import { parseUnit } from './units'

/** What one attempt at a photo found, before any cross-checking. */
export interface RawReading {
  values: Partial<Nutrients>
  basis: '100' | 'serving'
  /** Whether the table is per 100 g or per 100 ml, if the photo shows it. */
  unit?: Unit
  /** Serving size printed on the pack, in the same unit. */
  servingGrams?: number
  /** Sugar within the carbs and saturated fat within the fat. More than the whole means the rows were mixed up. */
  sugar?: number
  saturated?: number
}

export interface LabelReading extends RawReading {
  /** The calories agree with the macros. Good evidence, not proof. */
  verified: boolean
  /** They agree closely, so another attempt is unlikely to do better. */
  close: boolean
  /** All four main values were read but contradict each other, so something was misread. */
  contradictory: boolean
}

type Name = keyof Nutrients | 'sugar' | 'saturated' | 'other'

/** Names on a label, spelled the ways photos come out: glued together, clipped or slightly misread. */
const NAMES: [Name, RegExp][] = [
  ['sugar', /total\s*sug[ao]rs?/gi],
  ['saturated', /(?<![a-z]n\s*|un)\bsatur[a-z]*(\s*fat[a-z]*)?(\s*acids?)?/gi],
  ['other', /(satur|trans|mono|poly|unsat|[a-z]ted)[a-z]*?[\s-]*fat\w*|fatty|sug[ao]r|sodium|salt|chol\w*|vitamin|calcium|iron\b|satur\w*|rda/gi],
  ['kcal', /energ\w?|\bene?r[a-z]?y|\bn?e?rgy|calories?|\by?\s*\(kcal\)/gi],
  ['protein', /p?r[o0]t[ea][il1]?n|pr[o0]?t(e[il1]|[eil1])n|\bt?e?in(?=\s*\(g)/gi],
  ['carbs', /[c(]?arb[a-z]*?hydr[a-z]{0,3}(tes?)?|\bc[a-z]{1,5}hyd?r[a-z]{0,4}|hydrates?|\bcarbs?\b|[c(]arb[a-z]*/gi],
  ['fat', /fats?(?!t)|\bt?otal\s*(fa[il1]|[fb]\w?t)\b/gi],
  ['fibre', /fib(re|er)/gi],
]

/** Splits a line into "name, then everything up to the next name". */
function segments(line: string): { name: Name; text: string }[] {
  const hits: { name: Name; from: number; to: number }[] = []
  for (const [name, pattern] of NAMES) {
    for (const m of line.matchAll(pattern)) {
      const from = m.index, to = from + m[0].length
      if (!hits.some((h) => from < h.to && to > h.from)) hits.push({ name, from, to })
    }
  }
  hits.sort((x, y) => x.from - y.from)
  return hits.map((h, i) => ({ name: h.name, text: line.slice(h.to, hits[i + 1]?.from) }))
}

/** Numbers in a segment, without percentages (the %RDA column) or bracketed units. */
function numbers(text: string): number[] {
  const t = text
    .replace(/\((k?cal|kj|g|9|o|mg|gm|gms|ml|%)[^)]*\)/gi, ' ')
    .replace(/(\d)\s*,\s*(\d{1,2})(?!\d)/g, '$1.$2')
    .replace(/(?<=\d),(?=\d{3})/g, '')
    // "Og" and a lone "O" are zeros.
    .replace(/(^|[^a-z0-9])[o](?=[.,]\d|\s*g(?![a-z])|\W|$)/gi, '$10')
  return [...t.matchAll(/(\d+(?:\.\d+)?)\s*(%|mg|mcg)?/gi)].filter((m) => !m[2]).map((m) =>
    // Labels give one decimal, so "19.99" is "19.9g" with the g misread.
    Number(m[1].replace(/(\.\d)9$/, '$1')))
}

/** Two columns printed close together come out as one: "384269" is 384 and 269, "12.58.8" is 12.5 and 8.8. */
const unglue = (text: string) =>
  text.replace(/(?<![\d.])(\d{3})(\d{2,3})(?![\d.])/g, (all, a, b) => (Number(all) > 3900 && a <= 910 ? `${a} ${b}` : all)).replace(/(\d+\.\d)(\d{1,2}\.\d)/g, '$1 $2')

/** An energy row may give kJ, kcal or both; returns kcal only. */
function energies(text: string): number[] {
  const tagged = [...text.matchAll(/(\d+(?:[.,]\d+)?)\s*k[ce]?[ao][l1i]/gi)].map((m) => Number(m[1].replace(',', '.')))
  if (tagged.length) return tagged
  const all = numbers(text.replace(/\bper\s*100\s*(g|ml)\w*/gi, ' '))
  const isKj = (n: number, m: number) => n / m > 4.1 && n / m < 4.28
  const paired = all.filter((n) => all.some((m) => isKj(m, n)))
  if (paired.length) return paired
  return /kj/i.test(text) && !/cal/i.test(text) ? all.map((n) => n / 4.184) : all
}

/** Labels round and count fibre differently, so numbers read as printed get more slack than repaired ones. */
const agrees = (kcal: number, protein: number, carbs: number, fat: number, strict: boolean) => {
  const expected = 4 * protein + 4 * carbs + 9 * fat
  // A stray 0 is easily picked up for a number that was missed.
  strict ||= kcal > 100 && (!protein || !carbs || !fat)
  // Some packs print amounts that add up to a little over 100.
  return protein + carbs + fat <= (strict ? 101 : 107) && Math.abs(kcal - expected) <= (strict ? Math.max(3, expected * 0.035) : Math.max(5, expected * 0.07))
}

/** Finds the nutrition table in text read from a photo of a pack. */
export function parseLabel(text: string): RawReading {
  const lines = text.split('\n').map((l) => l.replace(/[|\[\]{}_~]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean)

  const AMOUNT = '(\\d+(?:\\.\\d+)?)\\s*(kgs?|gms?|grams?|g|ml|lit(?:er|re)s?|ltrs?|l)(?![a-z])'
  const size =
    text.match(new RegExp('se\\w{1,5}g?\\s*size\\D{0,14}' + AMOUNT, 'i')) ??
    text.match(new RegExp('(?:per\\s*)?serv(?:e|ing)\\s*[=(:]?\\s*' + AMOUNT, 'i'))
  // "77g" misread as "779".
  const clipped = size ? undefined : text.match(/se\w{1,5}g?\s*size\D{0,14}(\d{1,3})9(?![\d.])/i)
  const sizeUnit = size && Number(size[1]) > 0 ? parseUnit(size[2]) : undefined
  // The column heading decides; "100 mg" further down is not a volume.
  const HUNDRED = '[1l][0o]{2}\\s*(g|m[l1i|])'
  const heading = text.match(new RegExp('per\\s*' + HUNDRED, 'i')) ?? text.match(new RegExp(HUNDRED, 'i'))

  // Which column holds the per-100 g values?
  const heads = lines.filter((l) => !/size|servings?\s*(per|in)/i.test(l))
  const has100 = heads.some((l) => /100\s*(g|m)/i.test(l))
  const both = heads.find((l) => /100\s*(g|m)/i.test(l) && /serv|portion/i.test(l) && !/rda|%/i.test(l))
  // Text beside the table can also say "serve", so the last mention is the one that counts.
  const last = both ? Math.max(...[...both.matchAll(/serv|portion/gi)].map((m) => m.index)) : 0
  const column = both && last < both.search(/100\s*(g|m)/i) ? 1 : 0
  const perServing = heads.some((l) => /per\s*(serv|portion|pack)/i.test(l) && (/amount/i.test(l) || !/rda|%/i.test(l)))
  const perPack = /a\w?ount\s*per\s*(pack|serv)/i.test(text)
  const basis = perPack && !/per\s*[1l][0o]{2}/i.test(text) ? 'serving' : !has100 && !/\b[1l][0o]{2}\s*[gm]/i.test(text) && perServing ? 'serving' : '100'
  const pick = (n: number[]) => n[column] ?? n[0]

  const values: Partial<Record<Name, number>> = {}
  for (const [i, line] of lines.entries()) {
    const parts = segments(line)
    // In labels written as a paragraph, a number can wrap onto the next line.
    const end = parts[parts.length - 1]
    const next = lines[i + 1] ?? ''
    if (end && !/\d/.test(end.text) && /^\W*[\do][\d.,]*\s*(g|k?cal|mg)?\b/i.test(next) && (parts.length > 1 || segments(next).length)) {
      end.text += ' ' + next.split(/[;,](?!\d)/)[0]
    }
    // Some labels print the calories on a line of their own.
    if (!parts.length && /\d\s*kcal/i.test(line)) parts.push({ name: 'kcal', text: line })
    for (const { name, text: part } of parts) {
      if (name === 'other' || values[name] !== undefined) continue
      const v = pick(name === 'kcal' ? energies(unglue(part)) : numbers(unglue(part)))
      if (v === undefined) continue
      // "Calories 0" is a slogan on soft drinks as often as it is a reading.
      if (name === 'kcal' ? v > 0 && v <= 910 : v < 10000) values[name] = v
    }
  }
  if (values.kcal === undefined) {
    // The word "Energy" was unreadable, but only one number is in kcal. 2,000 is the daily guideline.
    const found = [...text.matchAll(/(\d+(?:\.\d+)?)\s*k[ce]?a[l1i]/gi)].map((m) => Number(m[1])).filter((n) => n > 0 && n <= 910)
    if (found.length === 1) values.kcal = found[0]
  }
  const unit = (basis === '100' ? parseUnit(heading?.[1])?.unit : undefined) ?? sizeUnit?.unit
  // A serving in ml says nothing about a table per 100 g, and the reverse.
  const servingGrams = size && sizeUnit && sizeUnit.unit === unit ? Number(size[1]) * sizeUnit.times : clipped && unit !== 'ml' ? Number(clipped[1]) : undefined
  const { sugar, saturated, ...main } = values
  return { values: main, basis, unit, servingGrams, sugar, saturated }
}

/**
 * One photo can be matched into rows in several ways, most likely first. A slanted table may
 * slide every number down a row; the calorie check exposes that.
 */
export function chooseRows(texts: string[]): RawReading {
  const all = texts.map(parseLabel)
  // With the right rows nothing exceeds its whole, and most names have a number.
  const mixed = (r: RawReading) => {
    const { carbs, fat } = combine([r]).values
    // Over 100 g in 100 g: a decimal point was lost, so the true number is a tenth.
    const exceeds = (part?: number, asRead?: number, whole?: number) =>
      part !== undefined && asRead !== undefined && whole !== undefined && part > asRead && (part % 10 === 9 || part > 100 ? part / 10 : part) > whole + 1
    return exceeds(r.sugar, r.values.carbs, carbs) || exceeds(r.saturated, r.values.fat, fat)
  }
  const sane = all.filter((r) => !mixed(r))
  // Further down the list, a match is more likely to be luck, even a close one.
  const rank = (r: RawReading) => {
    const c = combine([r])
    return c.verified ? all.indexOf(r) + (c.close ? 0 : 6) : Infinity
  }
  const best = sane.reduce<RawReading | undefined>((a, b) => (a && rank(a) <= rank(b) ? a : b), undefined)
  return best ?? { ...all[0], values: {} }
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
      // A number seen the same way in several attempts is more believable.
      const repeats = readings.filter((o) => o.values[key] === v).length - 1
      found.push({ value: v, cost: i * 0.1 - repeats * 0.3 })
      if (!repair || !Number.isInteger(v) || v < 10) return
      found.push({ value: v / 10, cost: 1 + i * 0.1 })
      // "4.7g" misread as "479": both the point and the g are gone.
      if (v % 10 === 9 && v > 100) found.push({ value: (v - 9) / 100, cost: 1.5 + i * 0.1 })
      // "7g" misread as "79".
      if (v % 10 === 9) found.push({ value: (v - 9) / 10, cost: 1 + i * 0.1 })
    })
    return found
  }
  const unit = readings.find((r) => r.unit)?.unit
  const servingGrams = readings.find((r) => r.servingGrams && r.unit === unit)?.servingGrams
  // Per 100 g is the norm on Indian packs, so "per serving" needs most useful attempts to say so.
  const useful = readings.filter((r) => r.values.kcal !== undefined)
  const basis = useful.length && useful.filter((r) => r.basis === 'serving').length * 2 > useful.length ? 'serving' : '100'
  const fibre = readings.map((r) => r.values.fibre).find((v) => v !== undefined && v <= 100)

  let best: { values: Partial<Nutrients>; cost: number; close: boolean } | undefined
  for (const k of candidates('kcal', false))
    for (const p of candidates('protein', true))
      for (const c of candidates('carbs', true))
        for (const f of candidates('fat', true)) {
          const close = agrees(k.value, p.value, c.value, f.value, true)
          // A loose match loses to any close one: it may hide one misread number.
          const expected = 4 * p.value + 4 * c.value + 9 * f.value
          const cost = k.cost + p.cost + c.cost + f.cost + (close ? 0 : 10) + (5 * Math.abs(k.value - expected)) / Math.max(1, expected)
          if ((!best || cost < best.cost) && (close || (cost < 11.4 && agrees(k.value, p.value, c.value, f.value, false)))) {
            best = { cost, close, values: { kcal: k.value, protein: p.value, carbs: c.value, fat: f.value } }
          }
        }
  const extra = fibre === undefined ? {} : { fibre }
  if (best) return { values: { ...best.values, ...extra }, basis, unit, servingGrams, verified: true, close: best.close, contradictory: false }

  const values: Partial<Nutrients> = extra
  for (const key of ['kcal', 'protein', 'carbs', 'fat'] as const) {
    const v = candidates(key, false)[0]?.value
    if (v !== undefined && (key === 'kcal' || v <= 100)) values[key] = v
  }
  const { kcal, protein, carbs, fat } = values
  const contradictory = [kcal, protein, carbs, fat].every((v) => v !== undefined)
  return { values, basis, unit, servingGrams, verified: false, close: false, contradictory }
}
