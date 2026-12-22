/*
 * Server Action writes that have been asked for and not yet answered, queued ones included
 * (Next sends one at a time). A reload would drop them, so `AppUpdater` waits while there are
 * any. The count follows the promise, not the component that asked: a write outlives its form.
 */
let writes = 0

/** Counts `write` as in flight until it resolves or rejects. */
export async function trackWrite<T>(write: Promise<T>): Promise<T> {
  writes += 1
  try {
    return await write
  } finally {
    writes -= 1
  }
}

export function hasWritesInFlight(): boolean {
  return writes > 0
}
