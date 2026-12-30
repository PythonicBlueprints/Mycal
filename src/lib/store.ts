import { useCallback, useEffect, useState } from 'react'
import { macrosFor } from './nutrition'
import type { AppData } from './types'

const KEY = 'mycal:v1'

export const emptyData = (): AppData => ({
  version: 1,
  entries: [],
  foods: [],
  goals: macrosFor(2000),
  vegOnly: false,
})

const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v)

function isFood(f: any): boolean {
  return (
    !!f && typeof f.id === 'string' && typeof f.name === 'string' && typeof f.group === 'string' &&
    (f.unit === undefined || f.unit === 'g' || f.unit === 'ml') &&
    Array.isArray(f.aliases) &&
    Array.isArray(f.servings) && f.servings.length > 0 &&
    f.servings.every((s: any) => typeof s?.label === 'string' && isNum(s.grams)) &&
    ['kcal', 'protein', 'carbs', 'fat', 'fibre'].every((k) => isNum(f.per100?.[k]))
  )
}

/** Parses saved or imported data; throws if it is not a MyCal backup. */
export function parseData(text: string): AppData {
  const d = JSON.parse(text)
  const ok =
    d?.version === 1 &&
    Array.isArray(d.foods) && d.foods.every(isFood) &&
    Array.isArray(d.entries) &&
    d.entries.every(
      (e: any) =>
        typeof e?.id === 'string' && /^\d{4}-\d\d-\d\d$/.test(e.date) && typeof e.meal === 'string' &&
        isFood(e.food) && typeof e.serving?.label === 'string' && isNum(e.serving.grams) &&
        isNum(e.qty) && isNum(e.extraFatTsp),
    ) &&
    ['kcal', 'protein', 'carbs', 'fat'].every((k) => isNum(d.goals?.[k]) && d.goals[k] > 0)
  if (!ok) throw new Error('This is not a MyCal backup file.')
  return { ...emptyData(), ...d }
}

function load(): AppData {
  const text = localStorage.getItem(KEY)
  if (!text) return emptyData()
  try {
    return parseData(text)
  } catch {
    // Keep the unreadable copy instead of overwriting someone's diary.
    localStorage.setItem(KEY + ':unreadable', text)
    return emptyData()
  }
}

export function useStore() {
  const [data, setData] = useState(load)
  const [saveFailed, setSaveFailed] = useState(false)

  const update = useCallback((fn: (d: AppData) => AppData) => {
    setData((d) => fn(d))
  }, [])

  useEffect(() => {
    try {
      const text = JSON.stringify(data)
      if (localStorage.getItem(KEY) !== text) localStorage.setItem(KEY, text)
      setSaveFailed(false)
    } catch {
      setSaveFailed(true)
    }
  }, [data])

  // A second open tab must not overwrite this one's entries.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) setData(load())
    }
    addEventListener('storage', onStorage)
    return () => removeEventListener('storage', onStorage)
  }, [])

  return { data, update, saveFailed }
}
