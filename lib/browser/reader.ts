/*
 * The browser keeps visited pages (`staleTimes` in next.config.ts), so a tab has to reload once
 * another one signs out or switches accounts. `localStorage` rather than `BroadcastChannel`: a
 * suspended tab misses messages, and a stored value is still there when it wakes.
 */

/** The signed-in username, or empty when signed out. */
const KEY = 'reader'

let own: string | undefined
/** When the server gave the newest answer this document has had. */
let answeredAt = 0
let listening = false

function check() {
  if (own === undefined) return
  try {
    const stored = localStorage.getItem(KEY)
    if (stored !== null && stored !== own) window.location.reload()
  } catch {}
}

function listen() {
  if (listening) return
  listening = true
  window.addEventListener('storage', check)
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) check()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check()
  })
}

/**
 * Takes the server's answer on who is reading, given at `at`. The listeners stay for the life of
 * the document, past the page that called this.
 */
export function learnReader(reader: string, at: number): void {
  // A page React kept and showed again brings its old answer with it.
  if (at < answeredAt) {
    if (reader !== own) window.location.reload()
    return
  }
  answeredAt = at
  // The same answer again says nothing new, and must not undo what another tab wrote since.
  if (reader === own) return check()
  try {
    if (localStorage.getItem(KEY) !== reader) localStorage.setItem(KEY, reader)
  } catch {
    // With nowhere to write, comparing would reload for good.
    own = undefined
    return
  }
  own = reader
  listen()
}
