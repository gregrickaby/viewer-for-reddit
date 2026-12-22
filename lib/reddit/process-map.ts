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

/** Test hook. */
export function clearProcessMaps(...names: string[]): void {
  for (const name of names) holder[KEY]?.get(name)?.clear()
}
