export interface Nutrients {
  kcal: number
  protein: number
  carbs: number
  fat: number
  fibre: number
}

export type Unit = 'g' | 'ml'

export interface Serving {
  label: string
  /** Amount in the food's unit, so millilitres for foods measured in ml. */
  grams: number
}

export type Diet = 'veg' | 'egg' | 'nonveg' | 'unknown'

export interface Food {
  id: string
  name: string
  aliases: string[]
  group: string
  diet: Diet
  /** What the label measures in. Missing means grams. */
  unit?: Unit
  /** Per 100 g, or per 100 ml when the unit is ml. */
  per100: Nutrients
  servings: Serving[]
  /** builtin = curated estimate, custom = typed by the user, off = Open Food Facts */
  source: 'builtin' | 'custom' | 'off'
  /** usda = values published by the US Department of Agriculture, recipe = calculated from ingredients, none = estimate */
  basis?: 'usda' | 'recipe'
  /** Indian regions an everyday dish also belongs to */
  regions?: string[]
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
