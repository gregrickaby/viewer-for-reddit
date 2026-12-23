'use client'

import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react'

import { createListeners } from '@/lib/browser/listeners'
import type { Vote } from '@/lib/view-models'

/*
 * What Reddit confirmed in this tab, by fullname. The browser reuses the pages it has seen, so a
 * page gone back to is drawn from what the server said before the change. A server render newer
 * than a change wins over it, and an older one loses. Signing in or out loads the whole page
 * again, which empties all of this.
 */

interface Kinds {
  vote: Vote
  saved: boolean
  followed: boolean
  hidden: true
  deleted: true
}

const changes = new Map<string, { at: number; value: unknown }>()
const listeners = createListeners()
/** A cached page holds on to its React elements, so one seen before is from the same render. */
const renders = new WeakMap<object, number>()
/** Orders renders and changes. A clock could give two of them the same time. */
let clock = 0
let lastSave = 0

export function now(): number {
  return ++clock
}

/** Records that `content` was rendered at `at`, for content read before it is first drawn. */
export function noteRendered(content: ReactNode, at: number) {
  if (typeof content === 'object' && content !== null) renders.set(content, at)
}

/** When the server render that made `content` was first seen. */
export function renderedAt(content: ReactNode): number {
  if (typeof content !== 'object' || content === null) return 0
  const known = renders.get(content)
  if (known !== undefined) return known
  const at = now()
  renders.set(content, at)
  return at
}

export function keep<K extends keyof Kinds>(kind: K, fullname: string, value: Kinds[K]) {
  const at = now()
  changes.set(`${kind}:${fullname}`, { at, value })
  if (kind === 'saved') lastSave = at
  listeners.notify()
}

export function forget(kind: keyof Kinds, fullname: string) {
  changes.delete(`${kind}:${fullname}`)
  listeners.notify()
}

/** What was confirmed after the render seen at `since`, if anything. */
export function keptSince<K extends keyof Kinds>(
  kind: K,
  fullname: string,
  since: number,
): Kinds[K] | undefined {
  const change = changes.get(`${kind}:${fullname}`)
  return change && change.at > since ? (change.value as Kinds[K]) : undefined
}

/** Whether anything was saved or unsaved after the render seen at `since`. */
export function savedSince(since: number): boolean {
  return lastSave > since
}

/** The saves and unsaves Reddit has yet to answer: true once it accepts one. */
const saving = new Set<Promise<boolean>>()

/** Counts a save or unsave as sent. Call what it returns with the answer, after `keep`. */
export function saveSent(): (accepted: boolean) => void {
  let answer!: (accepted: boolean) => void
  const sent = new Promise<boolean>((resolve) => (answer = resolve))
  saving.add(sent)
  return (accepted) => {
    saving.delete(sent)
    answer(accepted)
  }
}

export function savesInFlight(): Promise<boolean>[] {
  return [...saving]
}

/** Empties what is kept, for tests that reuse a fullname. */
export function forgetKept() {
  changes.clear()
  lastSave = 0
  listeners.notify()
}

const RenderedContext = createContext(0)

/** Tells the controls inside which server render drew them. */
export function Rendered({ children, from }: { children: ReactNode; from: ReactNode }) {
  return <RenderedContext value={renderedAt(from)}>{children}</RenderedContext>
}

/**
 * `renderedAt` for content inside a `Rendered`: unless already seen, it is as old as what is
 * around it, so content a pull read is as old as the asking.
 */
export function useRenderedAt(content: ReactNode): number {
  const around = useContext(RenderedContext)
  if (around && typeof content === 'object' && content !== null && !renders.has(content)) {
    renders.set(content, around)
  }
  return renderedAt(content)
}

function onServer() {
  return undefined
}

/**
 * What was confirmed since the server render this is inside. Outside a `Rendered`, anything
 * confirmed counts. `from` overrides that: 0 for what no server render can know better.
 */
export function useKept<K extends keyof Kinds>(
  kind: K,
  fullname: string,
  from?: number,
): Kinds[K] | undefined {
  const rendered = useContext(RenderedContext)
  const since = from ?? rendered
  return useSyncExternalStore(listeners.subscribe, () => keptSince(kind, fullname, since), onServer)
}
