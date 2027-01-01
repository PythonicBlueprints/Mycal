import type { Food } from './types'

const clean = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/**
 * Hindi and regional food names have no fixed English spelling: chhole/chole,
 * paneer/panir, bhindi/bindi, sambhar/sambar. Reduce a word to its rough sound.
 */
export function sound(word: string): string {
  return word
    .replace(/ph/g, 'f')
    .replace(/([bcdgjkstp])h/g, '$1')
    .replace(/ee|ea|ie|y/g, 'i')
    .replace(/oo|ou/g, 'u')
    .replace(/w/g, 'v')
    .replace(/z/g, 'j')
    .replace(/(.)\1+/g, '$1')
    .replace(/([a-z]{2})[aeiou]h?$/, '$1')
}

function withinOneEdit(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1)
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1)
}

interface Indexed {
  name: string
  aliases: string[]
  words: { text: string; key: string; inName: boolean }[]
}

const cache = new WeakMap<Food, Indexed>()

function index(food: Food): Indexed {
  let hit = cache.get(food)
  if (!hit) {
    const name = clean(food.name)
    const nameWords = name.split(' ')
    const rest = clean([...food.aliases, food.brand ?? ''].join(' ')).split(' ').filter(Boolean)
    hit = {
      name,
      aliases: food.aliases.map(clean),
      words: [
        ...nameWords.map((text) => ({ text, key: sound(text), inName: true })),
        ...rest.map((text) => ({ text, key: sound(text), inName: false })),
      ],
    }
    cache.set(food, hit)
  }
  return hit
}

function wordScore(q: string, qKey: string, ix: Indexed, fuzzy: boolean): number {
  let best = 0
  for (const w of ix.words) {
    let s = 0
    if (w.text === q) s = 10
    else if (w.text.startsWith(q)) s = 7
    else if (w.key === qKey) s = 6
    else if (qKey.length > 1 && w.key.startsWith(qKey)) s = 4
    else if (fuzzy && qKey.length >= 4 && withinOneEdit(w.key, qKey)) s = 2
    if (s && w.inName) s += 2
    if (s > best) best = s
  }
  return best
}

export function searchFoods(foods: Food[], query: string, limit = 40): Food[] {
  const q = clean(query)
  if (!q) return []
  const words = q.split(' ').map((w) => [w, sound(w)] as const)

  const run = (fuzzy: boolean) => {
    const scored: { food: Food; score: number }[] = []
    for (const food of foods) {
      const ix = index(food)
      let score = 0
      for (const [w, key] of words) {
        const s = wordScore(w, key, ix, fuzzy)
        if (!s) {
          score = 0
          break
        }
        score += s
      }
      if (!score) continue
      if (ix.name === q) score += 10
      else if (ix.name.startsWith(q)) score += 5
      // "dahi" means curd itself before it means dahi vada.
      if (ix.aliases.includes(q)) score += 10
      if (food.source !== 'builtin') score += 1
      // Everyday dishes win ties: "roti" is phulka before it is roti canai.
      if (food.regions) score += 0.5
      // The long tail of USDA foods, which have no aliases, must not bury common dishes.
      if (food.basis === 'usda' && !food.aliases.length) score -= 6
      scored.push({ food, score: score - ix.name.length / 100 })
    }
    return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((s) => s.food)
  }

  const strict = run(false)
  return strict.length ? strict : run(true)
}
