import raw from './foods.txt?raw'
import type { Diet, Food } from '../lib/types'

const DIETS: Record<string, Diet> = { v: 'veg', e: 'egg', n: 'nonveg' }

export function parseFoods(text: string): Food[] {
  return text
    .split('\n')
    .filter((line) => line.trim() && !line.startsWith('#'))
    .map((line) => {
      const cols = line.split('|').map((c) => c.trim())
      if (cols.length !== 6) throw new Error(`Bad food row: ${line}`)
      const [name, aliases, group, diet, nutrition, servings] = cols
      const [kcal, protein, carbs, fat, fibre] = nutrition.split(/\s+/).map(Number)
      return {
        id: 'b:' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, ''),
        name,
        aliases: aliases ? aliases.split(',').map((a) => a.trim()) : [],
        group,
        diet: DIETS[diet],
        per100: { kcal, protein, carbs, fat, fibre },
        servings: servings.split(';').map((s) => {
          const [label, grams] = s.split('=')
          return { label: label.trim(), grams: Number(grams) }
        }),
        source: 'builtin' as const,
      }
    })
}

export const FOODS = parseFoods(raw)
