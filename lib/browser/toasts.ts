type ToastTone = 'success' | 'error'

export interface Toast {
  id: number
  message: string
  tone: ToastTone
}

/** How long each tone stays up before it closes itself. */
const DURATION_MS: Record<ToastTone, number> = { success: 5000, error: 8000 }
const MAX_TOASTS = 3

interface Clock {
  remaining: number
  /** When the running timer began; null while paused. */
  startedAt: number | null
  timer: ReturnType<typeof setTimeout> | undefined
}

const EMPTY: readonly Toast[] = []

let toasts: readonly Toast[] = EMPTY
let nextId = 1
const clocks = new Map<number, Clock>()
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

function start(id: number, clock: Clock) {
  clearTimeout(clock.timer)
  clock.startedAt = Date.now()
  clock.timer = setTimeout(() => dismiss(id), clock.remaining)
}

function stop(id: number) {
  clearTimeout(clocks.get(id)?.timer)
  clocks.delete(id)
}

/**
 * Shows a toast and returns its id. The same message in the same tone restarts
 * its timer and moves to the newest slot instead of stacking. Past three, the oldest toast without focus or hover drops.
 */
export function toast({ message, tone }: { message: string; tone: ToastTone }): number {
  const existing = toasts.find((item) => item.message === message && item.tone === tone)
  if (existing) {
    const clock = clocks.get(existing.id)!
    clock.remaining = DURATION_MS[tone]
    if (clock.startedAt !== null) start(existing.id, clock)
    // Moves to the newest slot, which also tells the toaster to come to the front.
    toasts = [...toasts.filter((item) => item.id !== existing.id), existing]
    emit()
    return existing.id
  }

  const id = nextId++
  const clock: Clock = { remaining: DURATION_MS[tone], startedAt: null, timer: undefined }
  clocks.set(id, clock)
  start(id, clock)
  const next = [...toasts, { id, message, tone }]
  // A paused toast has focus or hover. The new one never drops.
  const older = next.slice(0, -1)
  const loose = older.filter((item) => clocks.get(item.id)!.startedAt !== null)
  const dropped = [...loose, ...older].slice(0, Math.max(0, next.length - MAX_TOASTS))
  for (const item of dropped) stop(item.id)
  toasts = next.filter((item) => !dropped.includes(item))
  emit()
  return id
}

export function dismiss(id: number) {
  if (!toasts.some((item) => item.id === id)) return
  stop(id)
  toasts = toasts.filter((item) => item.id !== id)
  emit()
}

export function dismissAll() {
  for (const id of clocks.keys()) stop(id)
  toasts = EMPTY
  emit()
}

/** Holds the timer, keeping the time left. */
export function pause(id: number) {
  const clock = clocks.get(id)
  if (!clock || clock.startedAt === null) return
  clearTimeout(clock.timer)
  clock.remaining -= Date.now() - clock.startedAt
  clock.startedAt = null
}

/** Restarts a paused timer with the time it had left. */
export function resume(id: number) {
  const clock = clocks.get(id)
  if (clock && clock.startedAt === null) start(id, clock)
}

export function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getSnapshot() {
  return toasts
}

export function getServerSnapshot() {
  return EMPTY
}
