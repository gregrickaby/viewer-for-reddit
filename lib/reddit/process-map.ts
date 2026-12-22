import 'server-only'

/*
 * Next bundles pages, Server Actions and Route Handlers apart, so a module can run more than
 * once in one server. State that a write in one must change for the others lives here.
 */

const KEY = Symbol.for('reddit-viewer.state')

const holder = globalThis as { [KEY]?: Map<string, Map<string, unknown>> }

/** The one Map of this name in the process. */
export function processMap<T>(name: string): Map<string, T> {
  const maps = (holder[KEY] ??= new Map<string, Map<string, unknown>>())
  let map = maps.get(name)
  if (!map) maps.set(name, (map = new Map()))
  return map as Map<string, T>
}

/** How often what has expired is dropped. */
export const SWEEP_MS = 60_000

type Sweep = (now: number) => void

/**
 * Runs `sweep` every `SWEEP_MS`, so what expired goes without being asked for. One timer serves
 * the process, and it doesn't keep the process alive. A reloaded module replaces its `sweep`.
 */
export function sweepEvery(name: string, sweep: Sweep): void {
  const sweeps = processMap<Sweep>('sweeps')
  sweeps.set(name, sweep)
  const timers = processMap<ReturnType<typeof setInterval>>('sweep-timer')
  if (timers.has('timer')) return
  const timer = setInterval(() => {
    for (const run of sweeps.values()) run(Date.now())
  }, SWEEP_MS)
  timer.unref?.()
  timers.set('timer', timer)
}

/** Test hook. */
export function clearProcessMaps(...names: string[]): void {
  for (const name of names) holder[KEY]?.get(name)?.clear()
}
