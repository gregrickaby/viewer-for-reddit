'use client'

import { createContext, useContext, type ReactNode } from 'react'

const ThreadMe = createContext('')

const ThreadDeleted = createContext<(thing: string) => void>(() => {})

/** Takes a deleted comment out of a live thread's stream. Outside one it does nothing. */
export function useMarkDeleted(): (thing: string) => void {
  return useContext(ThreadDeleted)
}

/** The signed-in username for what a live thread streams in, which the server renders without it. */
export function ThreadMeProvider({
  me,
  onDeleted = () => {},
  children,
}: {
  me: string
  onDeleted?: (thing: string) => void
  children: ReactNode
}) {
  return (
    <ThreadDeleted value={onDeleted}>
      <ThreadMe value={me}>{children}</ThreadMe>
    </ThreadDeleted>
  )
}

export function useThreadMe(): string {
  return useContext(ThreadMe)
}
