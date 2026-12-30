import type { Food, Nutrients, Serving } from './types'

/** Validates the GS1 check digit of an EAN-13, EAN-8 or UPC-A number. */
export function isValidBarcode(code: string): boolean {
  if (!/^(\d{8}|\d{12}|\d{13})$/.test(code)) return false
  const digits = [...code].map(Number)
  const check = digits.pop()!
  const total = digits.reverse().reduce((t, d, i) => t + d * (i % 2 === 0 ? 3 : 1), 0)
  return (10 - (total % 10)) % 10 === check
}

/** UPC-A is an EAN-13 with a leading zero; store one form so lookups match. */
export const normaliseBarcode = (code: string) => (code.length === 12 ? '0' + code : code)

export type Lookup =
  | { kind: 'found'; food: Food }
  /** The product exists but its nutrition table is missing or unusable. */
  | { kind: 'incomplete'; name: string; brand: string; per100: Partial<Nutrients> }
  /** Listed calories contradict the macros, so they are left out for the user to fill in. */
  | { kind: 'doubtful'; name: string; brand: string; per100: Partial<Nutrients> }
  | { kind: 'missing' }

const FIELDS =
  'product_name,product_name_en,brands,nutriments,serving_quantity,serving_size,product_quantity,product_quantity_unit,quantity'

const num = (v: unknown): number | undefined => {
  if (v === null || v === undefined || v === '') return undefined
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 ? n : undefined
}

export function parseProduct(barcode: string, product: Record<string, any>): Lookup {
  const n = product.nutriments ?? {}
  // Packs such as instant noodles are often filed only under "prepared". Never mix the two sets.
  const sold = ['energy-kcal_100g', 'energy-kj_100g', 'energy_100g'].some((k) => num(n[k]) !== undefined)
  const per = sold ? '_100g' : '_prepared_100g'
  const kj = num(n['energy-kj' + per]) ?? num(n['energy' + per])
  const per100: Partial<Nutrients> = {
    kcal: num(n['energy-kcal' + per]) ?? (kj === undefined ? undefined : kj / 4.184),
    protein: num(n['proteins' + per]),
    carbs: num(n['carbohydrates' + per]),
    fat: num(n['fat' + per]),
    fibre: num(n['fiber' + per]),
  }
  const name = String(product.product_name || product.product_name_en || '').trim()
  const brand = String(product.brands || '').split(',')[0].trim()

  const { kcal, protein, carbs, fat } = per100
  if (
    !name ||
    kcal === undefined || protein === undefined || carbs === undefined || fat === undefined ||
    kcal > 910 || protein + carbs + fat > 105
  ) {
    return { kind: 'incomplete', name, brand, per100 }
  }

  // Volunteers mistype: Parle-G was once listed at 3.4 kcal per 100 g. The bounds are loose
  // because sweeteners lower and alcohol raises calories relative to the macros.
  const expected = 4 * protein + 4 * carbs + 9 * fat
  if (kcal < expected * 0.6 - 15 || kcal > expected * 1.5 + 80) {
    return { kind: 'doubtful', name, brand, per100: { ...per100, kcal: undefined } }
  }

  const servings: Serving[] = []
  const serving = num(product.serving_quantity)
  if (serving) servings.push({ label: 'serving', grams: serving })
  const pack = num(product.product_quantity)
  if (pack && pack !== serving) servings.push({ label: 'whole pack', grams: pack })
  servings.push({ label: '100 g', grams: 100 })

  return {
    kind: 'found',
    food: {
      id: 'off:' + barcode,
      name,
      brand: brand || undefined,
      aliases: [],
      group: 'Packaged',
      diet: 'unknown',
      per100: { kcal, protein, carbs, fat, fibre: per100.fibre ?? 0 },
      servings,
      source: 'off',
      barcode,
    },
  }
}

/** Throws on network trouble, so callers can tell "offline" from "not in the database". */
export async function lookupBarcode(barcode: string, signal?: AbortSignal): Promise<Lookup> {
  const res = await fetch(
    `https://world.openfoodfacts.org/api/v2/product/${barcode}.json?fields=${FIELDS}`,
    { signal },
  )
  if (res.status === 404) return { kind: 'missing' }
  if (!res.ok) throw new Error(`Open Food Facts answered ${res.status}`)
  const body = await res.json()
  return body.product && body.status !== 0 ? parseProduct(barcode, body.product) : { kind: 'missing' }
}
