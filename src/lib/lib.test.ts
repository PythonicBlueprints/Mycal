import { describe, expect, it } from 'vitest'
import { FOODS } from '../data/foods'
import { isValidBarcode, parseProduct } from './barcode'
import { entryNutrients, shiftDay, suggestGoal } from './nutrition'
import { searchFoods } from './search'
import { emptyData, parseData } from './store'

describe('food table', () => {
  it('has unique ids and complete rows', () => {
    expect(new Set(FOODS.map((f) => f.id)).size).toBe(FOODS.length)
    for (const f of FOODS) {
      expect(f.diet, f.name).toBeTruthy()
      for (const v of Object.values(f.per100)) expect(Number.isFinite(v), f.name).toBe(true)
      for (const s of f.servings) expect(s.grams, f.name).toBeGreaterThan(0)
    }
  })

  it('has calories that agree with the macros', () => {
    const alcohol = /beer|whisky|wine/i
    const off = FOODS.filter((f) => !alcohol.test(f.name)).filter((f) => {
      const { kcal, protein, carbs, fat } = f.per100
      const calc = 4 * protein + 4 * carbs + 9 * fat
      return Math.abs(calc - kcal) > Math.max(6, kcal * 0.06)
    })
    expect(off.map((f) => `${f.name}: ${f.per100.kcal} vs ${4 * f.per100.protein + 4 * f.per100.carbs + 9 * f.per100.fat}`)).toEqual([])
  })
})

describe('search', () => {
  const top = (q: string, n = 3) => searchFoods(FOODS, q).slice(0, n).map((f) => f.name)
  it.each([
    ['chapati', 'Roti (phulka, no ghee)'],
    ['chhole', 'Chole masala'],
    ['panir tika', 'Paneer tikka'],
    ['bindi', 'Bhindi masala'],
    ['sambhar', 'Sambar'],
    ['dahi', 'Curd (full fat)'],
    ['golgappe', 'Pani puri'],
    ['idly', 'Idli'],
    ['laddu', 'Besan ladoo'],
    ['rajmah', 'Rajma masala'],
    ['maggi', 'Instant noodles (prepared)'],
    ['anda', 'Boiled egg'],
    ['biriyani', 'Veg biryani'],
    ['pizza', 'Chicken pizza'],
    ['chawal', 'Steamed white rice'],
    ['dosai', 'Plain dosa'],
    ['dosa', 'Plain dosa'],
    ['biryani', 'Chicken biryani'],
    ['dal', 'Dal tadka'],
    ['chai', 'Chai (milk and sugar)'],
  ])('%s finds %s', (q, name) => expect(top(q, 5)).toContain(name))
  it('returns nothing for nonsense', () => expect(top('xqzvkk')).toEqual([]))
})

describe('nutrition', () => {
  it('scales servings and adds ghee', () => {
    const roti = FOODS.find((f) => f.name.startsWith('Roti (phulka'))!
    const n = entryNutrients({ food: roti, serving: roti.servings[0], qty: 2, extraFatTsp: 1 })
    expect(n.kcal).toBeCloseTo(264 * 0.7 + 45)
    expect(n.fat).toBeCloseTo(2.2 * 0.7 + 5)
  })
  it('suggests a goal and respects the floor', () => {
    const p = { sex: 'male', age: 30, heightCm: 175, weightKg: 75, activity: 1.55, aim: 'maintain' } as const
    expect(suggestGoal(p).kcal).toBe(2630)
    expect(suggestGoal({ ...p, sex: 'female', weightKg: 42, heightCm: 145, age: 60, activity: 1.2, aim: 'lose' }).kcal).toBe(1200)
  })
  it('crosses month ends', () => expect(shiftDay('2027-03-01', -1)).toBe('2027-02-28'))
})

describe('barcode', () => {
  it('checks the check digit', () => {
    expect(isValidBarcode('4006381333931')).toBe(true)
    expect(isValidBarcode('4006381333932')).toBe(false)
    expect(isValidBarcode('036000291452')).toBe(true)
    expect(isValidBarcode('96385074')).toBe(true)
  })
  const nutriments = { 'energy_100g': 1900, proteins_100g: 7, carbohydrates_100g: 76, fat_100g: 13 }
  it('reads a product and converts kJ', () => {
    const r = parseProduct('1', { product_name: 'Biscuit', brands: 'A,B', nutriments, serving_quantity: '25' })
    expect(r.kind).toBe('found')
    if (r.kind !== 'found') return
    expect(r.food.per100.kcal).toBeCloseTo(454, 0)
    expect(r.food.brand).toBe('A')
    expect(r.food.servings[0]).toEqual({ label: 'serving', grams: 25 })
  })
  it('falls back to values filed as prepared', () => {
    const r = parseProduct('1', {
      product_name: 'maggi',
      nutriments: { 'energy-kcal_prepared_100g': 384, proteins_prepared_100g: 8.2, carbohydrates_prepared_100g: 59.6, fat_prepared_100g: 12.5 },
    })
    expect(r.kind === 'found' && r.food.per100).toMatchObject({ kcal: 384, protein: 8.2, carbs: 59.6, fat: 12.5 })
  })
  it('refuses calories that contradict the macros', () => {
    const wrong = { 'energy-kcal_100g': 3.4, proteins_100g: 6.9, carbohydrates_100g: 77.3, fat_100g: 13 }
    const r = parseProduct('1', { product_name: 'Parle-G', nutriments: wrong })
    expect(r.kind === 'doubtful' && r.per100).toMatchObject({ kcal: undefined, protein: 6.9 })
  })
  it('never treats missing values as zero', () => {
    const r = parseProduct('1', { product_name: 'X', nutriments: { ...nutriments, fat_100g: undefined } })
    expect(r.kind).toBe('incomplete')
  })
})

describe('backup', () => {
  it('round-trips and rejects junk', () => {
    expect(parseData(JSON.stringify(emptyData()))).toEqual(emptyData())
    expect(() => parseData('{"version":1}')).toThrow()
  })
})
