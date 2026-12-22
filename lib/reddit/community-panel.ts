import 'server-only'

import { previewText } from '@/components/feed/preview-text'
import type { Auth } from '@/lib/auth/session'
import type {
  CommunityBookmark,
  CommunityPanelView,
  FlairView,
  SubredditView,
} from '@/lib/view-models'

import { redditFetch } from './client'
import { RedditForbiddenError, RedditNotFoundError } from './errors'
import { parseResponse } from './listing'
import { wasReadNow } from './mappers/community'
import { mapRules, mapWidgets, type PanelWidget } from './mappers/community-panel'
import { isSubredditName, memberUsername } from './names'
import { optionalRead } from './optional-read'
import { processMap, sweepEvery } from './process-map'
import { EXTRA_RESERVE, secondsUntilAllowed } from './rate-limit'
import { requireReader } from './reader'
import { tokenHash } from './reader-cache'
import { getMySubscriptions, getSubreddit } from './reads'
import { readRules } from './rules'
import { WidgetsResponse } from './schemas/community-panel'

/*
 * A community's sidebar: its about page, rules and widgets. All are optional reads, which stop
 * while fewer than `EXTRA_RESERVE` of the reader's requests remain.
 *
 * The about page is read for each reader (once a request, shared with the page's header), since
 * it says whether they joined and whether they may see the community at all. Rules and widgets
 * are saved for `PANEL_TTL_MS`. A public or restricted community's are saved under its name and
 * shared by every reader, when the about page was read in this request: one kept from earlier may
 * no longer be true. Anything else (private, quarantined, or read by a moderator) is saved under
 * the reader's own name and a hash of the token that read it, and only that token looks there.
 */

export const PANEL_TTL_MS = 15 * 60 * 1000
const PANEL_MAX = 1000

interface Saved<T> {
  at: number
  value: T[]
}

function store<T>(name: string) {
  const entries = processMap<Saved<T>>(name)
  const sweep = (now: number) => {
    for (const [key, { at }] of entries) if (now - at >= PANEL_TTL_MS) entries.delete(key)
  }
  return {
    get(key: string, now: number): T[] | null {
      const entry = entries.get(key)
      if (!entry) return null
      if (now - entry.at < PANEL_TTL_MS) return entry.value
      entries.delete(key)
      return null
    },
    set(key: string, value: T[], now: number): void {
      // Oldest first: a Map iterates in insertion order.
      while (entries.size >= PANEL_MAX) entries.delete(entries.keys().next().value!)
      entries.set(key, { at: now, value })
      sweepEvery(name, sweep)
    },
    clear(): void {
      entries.clear()
    },
  }
}

/** Rules as Reddit sends them, for the sidebar and the create-post page. */
const savedRules = store<Rule>('panel:rules')
const savedWidgets = store<PanelWidget>('panel:widgets')

/** Test hook. */
export function clearCommunityPanels(): void {
  savedRules.clear()
  savedWidgets.clear()
}

type Rule = Awaited<ReturnType<typeof readRules>>[number]

function lowBudget(auth: Auth): boolean {
  return secondsUntilAllowed(auth.accessToken, Date.now(), EXTRA_RESERVE) > 0
}

function isRefusal(error: unknown): boolean {
  return error instanceof RedditForbiddenError || error instanceof RedditNotFoundError
}

interface Part<T> {
  saved: ReturnType<typeof store<T>>
  label: string
  read: (token: string) => Promise<T[]>
}

interface Keys {
  auth: Auth
  /** Null when what this reader reads is theirs alone. */
  shared: string | null
  /** Whether what is read now may be saved under `shared`. */
  publish: boolean
  own: string
  now: number
}

/** Reads under way, so two parts of a page that want the same one make it once. */
const reading = new Map<string, Promise<unknown[]>>()

/** Rules or widgets, from the saved copy or from Reddit. A failed read is an empty list. */
async function part<T>(
  { saved, label, read }: Part<T>,
  { auth, shared, publish, own, now }: Keys,
): Promise<T[]> {
  const hit = (shared === null ? null : saved.get(shared, now)) ?? saved.get(own, now)
  if (hit) return hit
  const flight = `${label}/${own}`
  const running = reading.get(flight)
  if (running) return running as Promise<T[]>
  if (lowBudget(auth)) return []

  const request = optionalRead(label, async () => {
    try {
      const value = await read(auth.accessToken)
      saved.set(publish && shared !== null ? shared : own, value, now)
      return value
    } catch (error) {
      if (!isRefusal(error)) throw error
      // A refusal may be this reader's permissions, so it is theirs alone.
      saved.set(own, [], now)
      return []
    }
  }, []).finally(() => reading.delete(flight))
  reading.set(flight, request)
  return request
}

async function readAbout(
  name: string,
  details: Promise<SubredditView> | undefined,
): Promise<SubredditView | null> {
  try {
    return await (details ?? getSubreddit(name))
  } catch (error) {
    // Private, quarantined, banned or missing: the page says which, and there is no sidebar.
    if (isRefusal(error)) return null
    throw error
  }
}

function visibilityOf(type: string): CommunityPanelView['visibility'] {
  return type === 'public' || type === 'restricted' || type === 'private' ? type : null
}

/** The menu's links, after a Wiki when the community has one and the menu doesn't name it. */
function bookmarksOf(subreddit: SubredditView, widgets: PanelWidget[]): CommunityBookmark[] {
  const items = widgets.flatMap((widget) => (widget.kind === 'menu' ? widget.items : []))
  if (!subreddit.wiki || items.some((item) => item.text.trim().toLowerCase() === 'wiki')) {
    return items
  }
  const href = `https://www.reddit.com/r/${subreddit.name}/wiki/`
  return [{ text: 'Wiki', link: { href, internal: false } }, ...items]
}

function ownKey({ username, accessToken }: Auth, id: string): string {
  return `reader/${username}/${tokenHash(accessToken)}/${id}`
}

/** Which saved copies are this reader's to look at, and where a new one goes. */
function keysOf(auth: Auth, subreddit: SubredditView, name: string, now: number): Keys {
  const { type } = subreddit
  const readableByAnyone =
    (type === 'public' || type === 'restricted') && !subreddit.quarantined && !subreddit.moderated
  const id = name.toLowerCase()
  return {
    auth,
    shared: readableByAnyone ? `public/${id}` : null,
    publish: wasReadNow(subreddit),
    own: ownKey(auth, id),
    now,
  }
}

function rulesPart(name: string, label: string): Part<Rule> {
  return { saved: savedRules, label, read: (token) => readRules(name, token) }
}

function widgetsPart(name: string): Part<PanelWidget> {
  return {
    saved: savedWidgets,
    label: 'community-widgets',
    read: async (token) => {
      const path = `/r/${name}/api/widgets`
      const json = await redditFetch(path, { token })
      return mapWidgets(parseResponse(json, WidgetsResponse, path))
    },
  }
}

/**
 * The flairs of a community's sidebar widget, for the colors of flairs Reddit sends without one.
 * It looks at what is saved or being read, and asks Reddit only with `read`, which a page that
 * draws the sidebar passes: the two then share one read.
 */
export async function getWidgetFlairs(
  name: string,
  { read = false }: { read?: boolean } = {},
): Promise<FlairView[]> {
  if (!isSubredditName(name) || memberUsername(name)) return []
  const auth = await requireReader()
  const id = name.toLowerCase()
  const own = ownKey(auth, id)
  const now = Date.now()
  let widgets =
    savedWidgets.get(`public/${id}`, now) ??
    savedWidgets.get(own, now) ??
    ((await reading.get(`community-widgets/${own}`)) as PanelWidget[] | undefined)
  if (!widgets && read && !lowBudget(auth)) {
    const subreddit = await readAbout(name, undefined)
    if (!subreddit || subreddit.kind === 'user') return []
    widgets = await part(widgetsPart(name), keysOf(auth, subreddit, name, now))
  }
  return (widgets ?? []).flatMap((widget) => (widget.kind === 'flair' ? widget.flairs : []))
}

/** The community's rules, from the saved copy or from Reddit. */
export async function getSavedRules(name: string, subreddit: SubredditView): Promise<Rule[]> {
  const auth = await requireReader()
  return part(rulesPart(name, 'posting-rules'), keysOf(auth, subreddit, name, Date.now()))
}

/**
 * A community's sidebar, or null when it can't be shown. Callers check `name` with
 * `isSubredditName` first. Other failures are thrown, for `optionalRead`. A page that already
 * reads the community passes that read as `details`.
 */
export async function getCommunityPanel(
  name: string,
  now?: number,
  details?: Promise<SubredditView>,
): Promise<CommunityPanelView | null> {
  const auth = await requireReader()
  if (lowBudget(auth)) return null
  const subreddit = await readAbout(name, details)
  if (!subreddit) return null

  const { type } = subreddit
  // Read after the session: a page can't take the time while it is still prerendering.
  const keys = keysOf(auth, subreddit, name, now ?? Date.now())
  // A profile has no rules or widgets of its own.
  const [rules, widgets] =
    subreddit.kind === 'user' || memberUsername(name)
      ? [[], []]
      : await Promise.all([
          part(rulesPart(name, 'community-rules'), keys).then(mapRules),
          part(widgetsPart(name), keys),
        ])

  const bookmarks = subreddit.kind === 'user' ? [] : bookmarksOf(subreddit, widgets)

  return {
    name: subreddit.name,
    kind: subreddit.kind,
    href: subreddit.href,
    title: subreddit.title,
    // Plain text, as in the hover card and search rows.
    description: previewText(subreddit.description) ?? null,
    createdUtc: subreddit.createdUtc,
    visibility: visibilityOf(type),
    quarantined: subreddit.quarantined,
    nsfw: subreddit.nsfw,
    members: subreddit.subscribers,
    icon: subreddit.icon,
    subscribed: subreddit.subscribed,
    rules,
    widgets: widgets.filter((widget) => widget.kind !== 'menu'),
    ...(bookmarks.length > 0 ? { bookmarks } : {}),
    ...(subreddit.userFlair && subreddit.kind !== 'user' && !memberUsername(name)
      ? { userFlair: subreddit.userFlair }
      : {}),
  }
}

/**
 * The names the reader has joined, in lower case, for the related communities' Join buttons. It
 * is the read the sidebar of the app makes, shared with it within one request. Null when it
 * can't be read or the budget is low.
 */
export async function getJoinedNames(): Promise<Set<string> | null> {
  if (lowBudget(await requireReader())) return null
  return optionalRead(
    'community-joined',
    async () => new Set((await getMySubscriptions()).map((entry) => entry.name.toLowerCase())),
    null,
  )
}
