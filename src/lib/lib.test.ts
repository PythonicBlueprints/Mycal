import { describe, expect, it } from 'vitest'
import { CUISINES, FOODS, KINDS, REGIONS, inGroup } from '../data/foods'
import { gaps, rowings, type Piece } from './textboxes'
import { REGIONAL } from '../data/regions'
import { isValidBarcode, parseProduct } from './barcode'
import { chooseRows, combine, parseLabel } from './label'
import { entryNutrients, shiftDay, suggestGoal } from './nutrition'
import { searchFoods } from './search'
import { size } from './units'
import { joinRows } from './textboxes'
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
    const off = FOODS.filter((f) => !f.basis && !alcohol.test(f.name)).filter((f) => {
      const { kcal, protein, carbs, fat } = f.per100
      const calc = 4 * protein + 4 * carbs + 9 * fat
      return Math.abs(calc - kcal) > Math.max(6, kcal * 0.06)
    })
    expect(off.map((f) => `${f.name}: ${f.per100.kcal} vs ${4 * f.per100.protein + 4 * f.per100.carbs + 9 * f.per100.fat}`)).toEqual([])
  })

  it('has plausible USDA and recipe rows', () => {
    // USDA uses food-specific energy factors, and alcohol adds calories no macro shows.
    // Sour fruit, dried tomato and tater tots use lower carb factors too.
    const own = /wine|cider|seltzer|mimosa|sangria|vinegar|lemon|lime|sun-dried|potato tots/i
    const off = FOODS.filter((f) => f.basis && !own.test(f.name)).filter((f) => {
      const { kcal, protein, carbs, fat } = f.per100
      return Math.abs(4 * protein + 4 * carbs + 9 * fat - kcal) > Math.max(15, kcal * 0.15)
    })
    expect(off.map((f) => `${f.name}: ${f.per100.kcal} vs ${4 * f.per100.protein + 4 * f.per100.carbs + 9 * f.per100.fat}`)).toEqual([])
  })

  it('never shows meat or fish to vegetarians', () => {
    const meat = /\b(beef|pork|ham|bacon|chicken|turkey|lamb|mutton|meat|steak|sausage|pepperoni|fish|tuna|salmon|shrimp|prawn|crab|duck|lard|caldo)\b/i
    const wrong = FOODS.filter((f) => f.diet !== 'nonveg' && !/meatless|no meat|meat substitute|steak sauce/i.test(f.name) && meat.test(f.name))
    expect(wrong.map((f) => f.name)).toEqual([])
  })

  it('puts every food in a group and every cuisine on the cuisine row', () => {
    expect(CUISINES).toHaveLength(21)
    expect(KINDS[0]).toBe('Breads')
    expect(REGIONS).toHaveLength(18)
    for (const r of REGIONS) expect(FOODS.filter((f) => inGroup(f, r)).length, r).toBeGreaterThan(15)
    const names = new Set(FOODS.map((f) => f.name))
    expect(Object.values(REGIONAL).flat().filter((n) => !names.has(n))).toEqual([])
    for (const c of CUISINES) expect(FOODS.filter((f) => f.group === c).length, c).toBeGreaterThan(3)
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
    ['milk', 'Milk (toned)'],
    ['egg', 'Boiled egg'],
    ['paneer', 'Paneer (raw)'],
    ['rice', 'Steamed white rice'],
    ['chicken curry', 'Chicken curry'],
    ['momos', 'Fried momos'],
    ['jollof', 'Jollof rice'],
    ['bibimbap', 'Bibimbap (beef and egg)'],
    ['kimchi', 'Kimchi'],
    ['pho', 'Pho (beef)'],
    ['paella', 'Paella (seafood)'],
    ['moussaka', 'Moussaka'],
    ['empanada', 'Argentine beef empanada'],
    ['hummus', 'Hummus'],
    ['injera', 'Injera'],
    ['croissant', 'Croissant'],
    ['brie', 'Brie cheese'],
    ['litti', 'Litti chokha'],
    ['daal baati', 'Dal baati churma'],
    ['machher jhol', 'Macher jhol'],
    ['laal mas', 'Laal maas'],
    ['dhansak', 'Dhansak (mutton)'],
    ['vindaloo', 'Pork vindaloo'],
    ['chhena poda', 'Chhena poda'],
    ['thukpa', 'Thukpa (chicken)'],
    ['gongura', 'Gongura pachadi'],
    ['siddu', 'Siddu'],
    ['hyderabadi biryani', 'Hyderabadi chicken dum biryani'],
    ['samosa', 'Samosa'],
    ['paratha', 'Paratha (plain)'],
    ['jalebi', 'Jalebi'],
  ])('%s finds %s', (q, name) => expect(top(q, 5)).toContain(name))
  it('puts the everyday roti first', () => expect(top('roti', 1)[0]).toMatch(/^Roti (with|\()/))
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
    const p = { sex: 'male', age: 30, weightKg: 70, activity: 'sedentary', aim: 'maintain' } as const
    expect(suggestGoal(p).kcal).toBe(2120)
    expect(suggestGoal({ ...p, sex: 'female', weightKg: 42, age: 60, aim: 'lose' }).kcal).toBe(1200)
  })
  it('agrees with the ICMR-NIN 2020 table for reference adults', () => {
    const table = { male: [65, 2110, 2710, 3470], female: [55, 1660, 2130, 2720] } as const
    for (const sex of ['male', 'female'] as const) {
      const [weightKg, ...official] = table[sex]
      ;(['sedentary', 'moderate', 'heavy'] as const).forEach((activity, i) => {
        const { kcal } = suggestGoal({ sex, age: 25, weightKg, activity, aim: 'maintain' })
        // The published equations land 10 to 20 kcal under the printed table for women.
        expect(Math.abs(kcal - official[i]), `${sex} ${activity}: ${kcal}`).toBeLessThanOrEqual(20)
      })
    }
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

// Text below is what the reader really returned for photos of Indian packs.
describe('nutrition label', () => {
  it('reads a drink label and skips %RDA', () => {
    const r = combine([parseLabel('PER 100ml | %RDA* PER SERVE\nEnergy 63 kcal 6.3%\nCarbohydrate 15.8g -\nTotal sugars 14.9g\nAdded sugars 13.3g 53.2%\nTotal fat 0g 0%\nProtein 0g .')])
    expect(r).toMatchObject({ verified: true, basis: '100', values: { kcal: 63, protein: 0, carbs: 15.8, fat: 0 } })
  })
  it('restores lost decimal points using the calories', () => {
    const r = combine([parseLabel('Per 100g serve\nEnergy (kcal) 384 269 13%\nProtein (g) 82 57 11%\nCarbohydrate (g) 59.6 41.7 16%\nTotal Fat (g) 125 8.8 13%\n-Saturated Fat (g) 8.2 5.8')])
    expect(r).toMatchObject({ verified: true, values: { kcal: 384, protein: 8.2, carbs: 59.6, fat: 12.5 } })
  })
  it('reads a label printed as a paragraph', () => {
    const r = combine([parseLabel('NUTRITIONAL INFORMATION (APPROX. VALUES): PER 100g (% RDA PER SERVE - 11.5g): ENERGY 507 kcal (2.9%),\nPROTEIN 7.3 g, CARBOHYDRATE 61.1 g, TOTAL SUGARS 33.7 g, TOTAL FAT 27.3 g\n(4.6%), SATURATED FAT 12.7 g')])
    expect(r).toMatchObject({ verified: true, values: { kcal: 507, protein: 7.3, carbs: 61.1, fat: 27.3 } })
  })
  it('uses the per-100 g column when it comes second', () => {
    const r = combine([parseLabel('Per serving 30 g   Per 100 g\nEnergy (kcal) 150 500\nProtein (g) 2.1 7\nCarbohydrate (g) 20.4 68\nFat (g) 6.7 22.2')])
    expect(r).toMatchObject({ verified: true, basis: '100', servingGrams: 30, values: { kcal: 500, carbs: 68, fat: 22.2 } })
  })
  it('says so when the numbers contradict each other', () => {
    const r = combine([parseLabel('Per 100g\nEnergy 500 kcal\nProtein 5g\nCarbohydrate 79.2g\nTotal Fat 7g')])
    expect(r).toMatchObject({ verified: false, contradictory: true })
  })
  it('converts kJ and leaves unread values empty', () => {
    const r = combine([parseLabel('Energy 2100 kJ / 502 kcal\nProtein 7 g')])
    expect(r.values).toEqual({ kcal: 502, protein: 7 })
  })
  it('reads words glued to their numbers and O for 0', () => {
    const glued = combine([parseLabel('PER 100g(% RDA PER SERVE-11.5 g);:ENERGY 507kCal(2.9%)\nPROTEIN7.3g,CARBOHYDRATE61.1g,TOTALSUGARS35.7gADDED SUGARS33.9g(7.8%)TOTALFAT273\n(4.6%),SATURATEDFAT12.7g(6.8%)')])
    expect(glued).toMatchObject({ verified: true, values: { kcal: 507, protein: 7.3, carbs: 61.1, fat: 27.3 } })
    const drink = combine([parseLabel('PER100mI:ENERGY:28kcal,TOTALCARBOHYDRATE:7g,OFWHICHSUGARS:7g\nTOTALFAT:Og SATURATEDFAT:0,TRANSFAT:OgPROTEIN:Og')])
    expect(drink).toMatchObject({ verified: true, values: { kcal: 28, protein: 0, carbs: 7, fat: 0 } })
  })
  it('knows when a label counts the whole pack', () => {
    const r = combine([parseLabel('Nutritional Information. 1 serving per container. Serving size 30 g. Amount per pack* (% RDA): Energy 79 kcal (4%), Total Fat 0.5 g (1%), Carbohydrate 18.4 g, Protein 0.5 g')])
    expect(r).toMatchObject({ basis: 'serving', servingGrams: 30, verified: true })
  })
  it('does not accept a stray zero as protein', () => {
    const r = combine([parseLabel('PER 100 g\nENERGY(kcal) 448\nPROTEIN (g) 0\nCARBOHYDRATE (g) 78.4\nTOTAL FAT (g) 11.8')])
    expect(r).toMatchObject({ verified: false, contradictory: true })
  })
  it('prefers the row matching whose calories add up', () => {
    const slid = 'Per 100g\n500 kcal\nEnergy 5g\nProtein 79.2g\nCarbohydrate 37.3g\nTotal Fat 12.2g'
    const right = 'Per 100g\nEnergy 500 kcal\nProtein 5g\nCarbohydrate 69.2g\nTotal Fat 21.7g'
    expect(chooseRows([slid, right]).values).toMatchObject({ protein: 5, fat: 21.7 })
  })
  it('follows a sloping row', () => {
    const at = (text: string, x: number, y: number) => ({ text, x, y, w: 60, h: 20, angle: 0.1, tall: false, lean: 0, bend: 0 })
    expect(joinRows([at('7 g', 300, 45), at('Protein', 50, 20), at('Carbs', 50, 50), at('60 g', 300, 75)])).toBe('Protein  7 g\nCarbs  60 g')
  })
})

describe('grams and millilitres', () => {
  const drink = { product_name: 'Cola', product_quantity: 400, product_quantity_unit: 'ml', serving_quantity: 200, serving_quantity_unit: 'ml', nutriments: { 'energy-kcal_100g': 43, proteins_100g: 0, carbohydrates_100g: 10.9, fat_100g: 0 } }
  const found = (p: object) => {
    const r = parseProduct('1', { ...drink, ...p })
    if (r.kind !== 'found') throw new Error(r.kind)
    return r.food
  }
  it('keeps drinks in ml', () => {
    const f = found({})
    expect(f.unit).toBe('ml')
    expect(f.servings.map((s) => s.label)).toEqual(['serving', 'whole pack', '100 ml'])
  })
  it('keeps ice cream and powders in g and drops amounts in the other unit', () => {
    expect(found({ serving_quantity: 47, serving_quantity_unit: 'g' })).toMatchObject({ unit: 'g', servings: [{ grams: 47 }, { grams: 100 }] })
    expect(found({ product_quantity: 50, product_quantity_unit: 'g' })).toMatchObject({ unit: 'g', servings: [{ grams: 50 }, { grams: 100 }] })
    expect(found({ quantity: '60ml / 47g', serving_quantity: undefined, serving_quantity_unit: undefined }).unit).toBe('g')
  })
  it('reads the unit from a label', () => {
    expect(parseLabel('Serving size 200 ml\nPER100mI\nENERGY 40kcal\nSodium 100 mg')).toMatchObject({ unit: 'ml', servingGrams: 200 })
    expect(parseLabel('Serving size 0.25 L\nPer 100 ml\nEnergy 40 kcal').servingGrams).toBe(250)
    expect(parseLabel('Per 100 g\nEnergy 40 kcal\nServing size 200 ml')).toMatchObject({ unit: 'g', servingGrams: undefined })
    expect(parseLabel('Energy 40 kcal\nSodium 100 mg').unit).toBeUndefined()
  })
  it('shows large amounts in kg and litres', () => {
    expect([size(250, 'ml'), size(1500, 'ml'), size(1000, 'g')]).toEqual(['250 ml', '1.5 L', '1 kg'])
  })
})

describe('nutrition photos: mistakes seen on real packs', () => {
  const main = (...rows: string[]) => combine([chooseRows(rows)]).values
  const at = (text: string, x: number, y: number): Piece =>
    ({ text, x, y, w: text.length * 10, h: 20, angle: 0, tall: false, lean: 0, bend: 0 })

  it('undoes a "g" read as 9 and a lost decimal point', () =>
    expect(main('Energy  541kcal\nProtein  479\nCarbohydrate  6219\nTotal Fat  30.4g')).toMatchObject({ protein: 4.7, carbs: 62.1, fat: 30.4 }))
  it('splits two columns glued into one number, and ignores text beside the table', () =>
    expect(main('Per serve contribution  INFORMATION  100gservePersere\nEnergy (kcal)  384269  13%\nProtein(g)  8.25.7  11%\nCarbohydrate(g)  59.6  41.7\nTotal Fat(g)  12.58.8'))
      .toEqual({ kcal: 384, protein: 8.2, carbs: 59.6, fat: 12.5 }))
  it('rejects rows where sugar exceeds carbs', () =>
    expect(main('Energy 500kcal\nProtein 50\nCarbohydrate 5g\nTotal Sugars 79.2g\nTotal Fat 31.6g', 'Energy 500kcal\nProtein 5g\nCarbohydrate 74g\nTotal Sugars 37.3g\nTotal Fat 20.5g'))
      .toEqual({ kcal: 500, protein: 5, carbs: 74, fat: 20.5 }))
  it('does not swallow digits glued to a name', () =>
    expect(main('SaturatedFat3.9g,Energy 111 kcal (6%),\nTotal Fat6.5g(10%),\nCarbohydrate11.1g,Total\nProtein 2.0 g')).toEqual({ kcal: 111, protein: 2, carbs: 11.1, fat: 6.5 }))
  it('gives a stray digit to the row without a number', () =>
    expect(rowings([at('Protein (g)', 100, 100), at('8', 400, 116), at('Carbohydrate (g)', 120, 130), at('67.4', 400, 130)])[0]).toContain('Protein (g)  8'))
  it('looks again where a main row has no number', () => {
    const pieces = [at('Energy (kcal)', 100, 100), at('430', 400, 100), at('Protein (g)', 100, 130), at('Carbohydrate (g)', 100, 160), at('67.4', 400, 160), at('Total Fat (g)', 100, 190), at('14.2', 400, 190)]
    expect(gaps(pieces)).toMatchObject([{ x: 400, y: 130 }])
    expect(gaps([...pieces, at('8', 400, 130)])).toEqual([])
  })
  it('reads labels written as a paragraph, with misspelled names and wrapped numbers', () => {
    expect(main('Enery:324kcal(3.2% RDA);Prtin15.5g:\nCabhydrat2.5gTotalSugar:2.5gAdded Sugars\n0.0 g (0% RDA) Total Fat 28 g (8.4% RDA);')).toEqual({ kcal: 324, protein: 15.5, carbs: 2.5, fat: 28 })
    expect(main('Energy:35.7 kcal (3.8% RDA);Protein:2 g\nCarbohydrate: 2.2 g; Total Sugars:2.2 g:\nAdded Sugars: O.0 g (O% RDA) Total Fat:\n2.1 g (6.6% RDA); Saturated Fat:1.5 g')).toEqual({ kcal: 35.7, protein: 2, carbs: 2.2, fat: 2.1 })
  })
})
