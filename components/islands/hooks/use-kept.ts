'use client'

import { createContext, useContext, useState, type Dispatch, type SetStateAction } from 'react'

type Values = Record<string, unknown>

/**
 * State that outlives the control showing it. A card that is hidden is removed from the page, so
 * what Reddit confirmed about it, such as its vote, is held by whatever brings it back.
 */
export const KeptContext = createContext<[Values, Dispatch<SetStateAction<Values>>] | null>(null)

/**
 * `useState` that is held under `key` by the nearest `KeptContext`, and by the component itself
 * when there is none. Like `useState`, it reads `initial` once.
 */
export function useKept<T>(key: string, initial: T): [T, (next: (value: T) => T) => void] {
  const holder = useContext(KeptContext)
  const own = useState<Values>({})
  const [values, setValues] = holder ?? own
  const [first] = useState(initial)

  return [
    (values[key] ?? first) as T,
    (next) => setValues((all) => ({ ...all, [key]: next((all[key] ?? first) as T) })),
  ]
}
