'use client'

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react'

/** A held value, and what the server said when its control last mounted. */
interface Kept {
  over: string
  value: unknown
}

type Values = Record<string, unknown>

/**
 * State that outlives the control showing it. A card that is hidden is removed from the page, so
 * what Reddit confirmed about it, such as its vote, is held by whatever brings it back.
 */
export const KeptContext = createContext<[Values, Dispatch<SetStateAction<Values>>] | null>(null)

/**
 * `useState` that is held under `key` by the nearest `KeptContext`, and by the component itself
 * when there is none. Like `useState`, it reads `initial` once. `server` stands for what the
 * server sent: a value held over anything else is out of date, so a control that mounts replaces
 * it. A change that arrives after its control has gone applies to what the latest one mounted with.
 */
export function useKept<T>(
  key: string,
  initial: T,
  server: string,
): [T, (next: (value: T) => T) => void] {
  const holder = useContext(KeptContext)
  const own = useState<Values>({})
  const [values, setValues] = holder ?? own
  const [first] = useState<Kept>({ value: initial, over: server })
  const held = values[key] as Kept | undefined
  const shared = holder !== null

  useEffect(() => {
    if (!shared) return
    setValues((all) =>
      (all[key] as Kept | undefined)?.over === first.over ? all : { ...all, [key]: first },
    )
  }, [shared, key, first, setValues])

  return [
    (held?.over === first.over ? held.value : first.value) as T,
    (next) =>
      setValues((all) => {
        const latest = (all[key] as Kept | undefined) ?? first
        return { ...all, [key]: { over: latest.over, value: next(latest.value as T) } }
      }),
  ]
}
