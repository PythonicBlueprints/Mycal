export interface Nutrients {
  kcal: number
  protein: number
  carbs: number
  fat: number
  fibre: number
}

export interface Serving {
  label: string
  grams: number
}

export type Diet = 'veg' | 'egg' | 'nonveg' | 'unknown'

export interface Food {
  id: string
  name: string
  aliases: string[]
  group: string
  diet: Diet
  per100: Nutrients
  servings: Serving[]
  /** builtin = curated estimate, custom = typed by the user, off = Open Food Facts */
  source: 'builtin' | 'custom' | 'off'
  brand?: string
  barcode?: string
}

export const MEALS = ['Breakfast', 'Lunch', 'Snacks', 'Dinner'] as const
export type Meal = (typeof MEALS)[number]

export interface Entry {
  id: string
  date: string
  meal: Meal
  /** Snapshot, so later edits to a food never rewrite past days. */
  food: Food
  serving: Serving
  qty: number
  /** Extra ghee / oil / butter on top of the recipe, in teaspoons. */
  extraFatTsp: number
}

export interface Goals {
  kcal: number
  protein: number
  carbs: number
  fat: number
}

export interface AppData {
  version: 1
  entries: Entry[]
  foods: Food[]
  goals: Goals
  vegOnly: boolean
}
