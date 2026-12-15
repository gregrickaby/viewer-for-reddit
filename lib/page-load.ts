/*
 * Why the current document loaded, for RUM. A page that iOS kills for memory, a
 * Next.js fallback to a full page load, and a request for `/` all show up in RUM as a
 * plain `initial_load` with no error. The page keeps a small note of its own state in
 * session storage, which survives a reload in the same tab, and the next load reports
 * it. How that note ends tells the cases apart:
 * - `pagehide`: the page unloaded normally (a link, a script, a reload).
 * - `hidden`: the page was in the background and never unloaded.
 * - `visible`: the page was on screen and never unloaded.
 * Either of the last two points to the browser killing the page and loading it again;
 * Mobile Safari reports that load as `navigate`. A duplicated tab copies session
 * storage, so it can read a live `visible` note too. RUM's initial view already carries
 * the referrer. A signed-in `GET /` redirected to `/home` shows in APM as a 307;
 * WebKit's navigation timing reports no redirect count.
 */

const KEY = 'page-state'
/** How often a visible page refreshes its note, so a crash reports its last post count. */
const TICK_MS = 10_000

export type PageEnd = 'pagehide' | 'hidden' | 'visible'

interface PageState {
  path: string
  end: PageEnd
  /** Posts in the DOM, hidden routes included. */
  posts: number
  height: number
  scrollY: number
  at: number
}

export interface PageLoadContext {
  /** `navigate`, `reload`, `back_forward`, or `prerender`. */
  navigation: string | null
  /** The last note from the page before this one in the tab. */
  previous: (Omit<PageState, 'at'> & { secondsAgo: number }) | null
}

function isPageState(value: unknown): value is PageState {
  if (typeof value !== 'object' || value === null) return false
  const state = value as Record<string, unknown>
  return (
    typeof state.path === 'string' &&
    (state.end === 'pagehide' || state.end === 'hidden' || state.end === 'visible') &&
    typeof state.posts === 'number' &&
    typeof state.height === 'number' &&
    typeof state.scrollY === 'number' &&
    typeof state.at === 'number'
  )
}

/** Reads and clears the previous page's note. */
function takePrevious(): PageState | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    sessionStorage.removeItem(KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return isPageState(parsed) ? parsed : null
  } catch {
    return null
  }
}

/** Context for this document's RUM events. Call it once, before `trackPageState`. */
export function pageLoadContext(now = Date.now()): PageLoadContext {
  const [entry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
  const previous = takePrevious()
  return {
    navigation: entry?.type ?? null,
    previous: previous
      ? {
          path: previous.path,
          end: previous.end,
          posts: previous.posts,
          height: previous.height,
          scrollY: previous.scrollY,
          secondsAgo: Math.round((now - previous.at) / 1000),
        }
      : null,
  }
}

function write(end: PageEnd) {
  const state: PageState = {
    path: location.pathname,
    end,
    // Comments and About cards are articles too; only post cards are labelled by `post-<id>-title`.
    posts: document.querySelectorAll('main article[aria-labelledby^="post-"]').length,
    height: document.documentElement.scrollHeight,
    scrollY: Math.round(window.scrollY),
    at: Date.now(),
  }
  try {
    sessionStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    // Private mode or a full quota: the next load reports no previous page.
  }
}

/** Keeps this page's note current until it unloads. Returns the cleanup. */
export function trackPageState(): () => void {
  // WebKit fires `visibilitychange` after `pagehide` on unload; the unload must win.
  let unloaded = false
  const onVisibility = () => {
    if (!unloaded) write(document.hidden ? 'hidden' : 'visible')
  }
  const onPageHide = () => {
    unloaded = true
    write('pagehide')
  }
  // Also fires on a first load, which may be a tab opened in the background.
  const onPageShow = () => {
    unloaded = false
    onVisibility()
  }
  const timer = setInterval(() => {
    if (!unloaded && !document.hidden) write('visible')
  }, TICK_MS)

  onVisibility()
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('pagehide', onPageHide)
  window.addEventListener('pageshow', onPageShow)
  return () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('pagehide', onPageHide)
    window.removeEventListener('pageshow', onPageShow)
  }
}
