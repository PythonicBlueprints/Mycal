import raw from './foods.txt?raw'
import indian from './indian.txt?raw'
import { REGIONAL } from './regions'
import usda from './usda.txt?raw'
import world from './world.txt?raw'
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

const WORLD = parseFoods(world)
const INDIAN = parseFoods(indian)

const regionsOf = (name: string) => Object.keys(REGIONAL).filter((r) => REGIONAL[r].includes(name))

export const FOODS: Food[] = [
  ...parseFoods(raw).map((f) => ({ ...f, regions: regionsOf(f.name) })),
  ...INDIAN.map((f) => ({ ...f, basis: 'recipe' as const })),
  ...WORLD,
  ...parseFoods(usda).map((f) => ({ ...f, basis: 'usda' as const })),
]

/** Regions and world cuisines get their own rows of filters, apart from kinds of food. */
export const REGIONS = [...new Set(INDIAN.map((f) => f.group))]
export const CUISINES = [...new Set(WORLD.map((f) => f.group))]
export const KINDS = [...new Set(FOODS.map((f) => f.group))].filter((g) => !CUISINES.includes(g) && !REGIONS.includes(g))

export const inGroup = (food: Food, group: string) => food.group === group || !!food.regions?.includes(group)
