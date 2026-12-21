'use client'

import { createContext, useContext, type ReactNode } from 'react'

const ThreadMe = createContext('')

/** The signed-in username for what a live thread streams in, which the server renders without it. */
export function ThreadMeProvider({ me, children }: { me: string; children: ReactNode }) {
  return <ThreadMe value={me}>{children}</ThreadMe>
}

export function useThreadMe(): string {
  return useContext(ThreadMe)
}
