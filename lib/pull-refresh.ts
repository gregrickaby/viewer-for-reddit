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
  return () => {
    reads.splice(reads.indexOf(entry), 1)
  }
}

/** What a pull reads: the post open over the page when `inPost`, else the page's own section. */
export function pullRead(inPost: boolean): PullRead | null {
  return reads.findLast((entry) => entry.inPost === inPost)?.read ?? null
}
