/** The height the gap holds while refreshing. A pull that opens this much refreshes on release. */
export const READY_GAP = 64
/** The most the gap opens. */
const MAX_GAP = 96

/** The feed moves half as far as the finger. */
export function gapFor(distance: number): number {
  return Math.min(MAX_GAP, Math.max(0, distance / 2))
}

/** Reads one section on screen again. `apply` draws what it got. */
export type PullRead = () => Promise<{ error: string | null; apply: () => void }>

/** The sections on screen a pull can read, the newest last. A hidden route's aren't here. */
const reads: { read: PullRead; inPost: boolean }[] = []

/** Offers a section to a pull to refresh. Returns the function that takes it back. */
export function registerPullRead(read: PullRead, inPost: boolean) {
  const entry = { read, inPost }
  reads.push(entry)
  changed()
  return () => {
    reads.splice(reads.indexOf(entry), 1)
    changed()
  }
}

/** What a pull reads: the post open over the page when `inPost`, else the page's own section. */
export function pullRead(inPost: boolean): PullRead | null {
  return reads.findLast((entry) => entry.inPost === inPost)?.read ?? null
}

const watchers = new Set<() => void>()

function changed() {
  for (const watcher of watchers) watcher()
}

/** Calls `watcher` whenever a section appears or goes. Returns the function that stops it. */
export function watchPullReads(watcher: () => void) {
  watchers.add(watcher)
  return () => {
    watchers.delete(watcher)
  }
}

let refresh: (() => void) | null = null

/** Takes the requests to read the page again that don't come from a pull. */
export function registerRefresh(handler: () => void) {
  refresh = handler
  return () => {
    if (refresh === handler) refresh = null
  }
}

/** Reads what is on screen again, the way a pull does. */
export function askForRefresh() {
  refresh?.()
}
