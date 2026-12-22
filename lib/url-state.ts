/*
 * Feed state lives in the URL, so every view is a link. Parsing never throws:
 * anything unexpected falls back to a default, so a hand-edited URL still renders.
 */

export const HOME_SORTS = ['best', 'hot', 'new', 'top', 'rising'] as const
export const LISTING_SORTS = ['hot', 'new', 'top', 'rising'] as const
/** What Reddit's search can sort by, for a community filtered by flair. It has no `rising`. */
export const FLAIR_SORTS = ['hot', 'new', 'top', 'relevance', 'comments'] as const
/** Every sort a feed address can name. */
export const FEED_SORTS = ['best', 'hot', 'new', 'top', 'rising', 'relevance', 'comments'] as const
/** What Reddit's search can sort by. The first is its default. */
export const SEARCH_SORTS = ['relevance', 'hot', 'new', 'top', 'comments'] as const
export const TIME_RANGES = ['hour', 'day', 'week', 'month', 'year', 'all'] as const

export type FeedSort = (typeof FEED_SORTS)[number]
export type TimeRange = (typeof TIME_RANGES)[number]

/** Page size for every feed. */
export const PAGE_SIZE = 25

export interface FeedQuery {
  sort: FeedSort
  t: TimeRange
  after: string | null
  before: string | null
  /** Reddit's `count`: how many items the user has paged past (a numbering hint). */
  count: number
}

type SearchParams = Record<string, string | string[] | undefined>

/** A community's name. Exported for the islands, which can't import `lib/reddit/names.ts`. */
export const SUBREDDIT_PATTERN = /^[A-Za-z0-9_]{2,21}$/

/** The id part of a post or comment: Reddit's older ids run to 7 characters, newer comment ids to 13. */
export const THING_ID_BODY = '[a-z0-9]{1,20}'

export const FULLNAME_PATTERN = new RegExp(`^t[1-6]_${THING_ID_BODY}$`)

/** Whether `value` is a Reddit fullname such as `t3_abc123`. */
export function isFullname(value: unknown): value is string {
  return typeof value === 'string' && FULLNAME_PATTERN.test(value)
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

/** A feed's sort and page from the URL. Unknown values fall back to the defaults. */
export function parseFeedQuery(
  params: SearchParams,
  sorts: readonly FeedSort[] = HOME_SORTS,
): FeedQuery {
  const sort = first(params.sort)
  const t = first(params.t)
  const after = first(params.after)
  const before = first(params.before)
  const count = Number(first(params.count))

  return {
    sort: sorts.find((value) => value === sort) ?? sorts[0]!,
    // Top opens on the past week: a single day is often empty in smaller communities.
    t: TIME_RANGES.find((value) => value === t) ?? 'week',
    // Reddit takes one cursor at a time; `after` wins if both are present.
    after: isFullname(after) ? after : null,
    before: isFullname(after) || !isFullname(before) ? null : before,
    count: Number.isInteger(count) && count >= 0 && count <= 10_000 ? count : 0,
  }
}

/** A search's sort, time and page. Unlike a feed, it covers all time unless the URL says less. */
export function parseSearchQuery(params: SearchParams): FeedQuery {
  const t = first(params.t)
  return {
    ...parseFeedQuery(params, SEARCH_SORTS),
    t: TIME_RANGES.find((value) => value === t) ?? 'all',
  }
}

/** A search's sort and time as its address carries them: the defaults are left out. */
export function searchOrder({ sort, t }: Pick<FeedQuery, 'sort' | 't'>) {
  return { sort: sort === SEARCH_SORTS[0] ? null : sort, t: t === 'all' ? null : t }
}

/** Only `top` (and `controversial`) take a time range. */
export function usesTimeRange(sort: FeedSort): boolean {
  return sort === 'top'
}

/**
 * Items before the current page. Reddit's `count` means "seen so far" after an
 * `after` jump, but "first index + 1" after a `before` jump.
 */
export function pageOffset(query: FeedQuery): number {
  if (query.before) return Math.max(query.count - PAGE_SIZE - 1, 0)
  return query.after ? query.count : 0
}

/** A stable identity for the visible page, used to crossfade same-route changes. */
export function feedKey(query: FeedQuery): string {
  const cursor = query.after ?? query.before ?? 'first'
  return `${query.sort}:${usesTimeRange(query.sort) ? query.t : '-'}:${cursor}`
}

/** Other URL state to carry through (a saved-items filter, a profile tab, a search query). */
export type HrefQuery = Record<string, string | number | null | undefined>

function withQuery(base: string, query: HrefQuery): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== null && value !== undefined && value !== '') params.set(key, String(value))
  }
  const search = params.toString()
  return search ? `${base}?${search}` : base
}

/** Sort and time range, without a cursor. The default sort is left out of the URL. */
export function sortHref(
  base: string,
  sort: FeedSort,
  t: TimeRange | null,
  defaultSort: FeedSort,
  extra: HrefQuery = {},
): string {
  return withQuery(base, {
    ...extra,
    sort: sort === defaultSort ? null : sort,
    t: usesTimeRange(sort) ? t : null,
  })
}

function keepSort(query: Pick<FeedQuery, 'sort' | 't'>, defaultSort: FeedSort): HrefQuery {
  return {
    sort: query.sort === defaultSort ? null : query.sort,
    // Left out, not null: a search keeps its time whatever the sort, as other URL state.
    ...(usesTimeRange(query.sort) ? { t: query.t } : {}),
  }
}

/** The page after `after`, with `count` items already seen. */
export function afterHref(
  base: string,
  query: Pick<FeedQuery, 'sort' | 't'>,
  after: string,
  count: number,
  defaultSort: FeedSort,
  extra: HrefQuery = {},
): string {
  return withQuery(base, { ...extra, ...keepSort(query, defaultSort), after, count })
}

export function nextHref(
  base: string,
  query: FeedQuery,
  after: string,
  defaultSort: FeedSort,
  extra: HrefQuery = {},
): string {
  return afterHref(base, query, after, pageOffset(query) + PAGE_SIZE, defaultSort, extra)
}

/** Returns to the first page when going back would land there anyway. */
export function prevHref(
  base: string,
  query: FeedQuery,
  firstFullname: string,
  defaultSort: FeedSort,
  extra: HrefQuery = {},
): string {
  const offset = pageOffset(query)
  if (offset <= PAGE_SIZE) return withQuery(base, { ...extra, ...keepSort(query, defaultSort) })
  return withQuery(base, {
    ...extra,
    ...keepSort(query, defaultSort),
    before: firstFullname,
    count: offset + 1,
  })
}

// ── Flair filter ─────────────────────────────────────────────────────────────

/** Reddit caps flair text at 64 characters; the room above it is for names it may count shorter. */
const FLAIR_NAME_MAX = 100
/** `flair_name:"…"`, where a quote inside the name has a backslash before it. */
const FLAIR_FILTER = /^flair_name:"((?:\\.|[^"\\])*)"$/

/** Whether `name` can be searched for: something to read, on one line, and not too long. */
export function isFlairName(name: unknown): name is string {
  return (
    typeof name === 'string' &&
    name.trim() !== '' &&
    name.length <= FLAIR_NAME_MAX &&
    !/\p{Cc}/u.test(name)
  )
}

/** reddit.com's `f` value, which is also the search Reddit runs. */
export function flairFilter(name: string): string {
  return `flair_name:"${name.replace(/["\\]/g, '\\$&')}"`
}

/** The flair an address filters by, or null when its `f` can't be used. */
export function parseFlair(value: string | string[] | undefined): string | null {
  const match = FLAIR_FILTER.exec(first(value) ?? '')
  if (!match) return null
  const name = match[1]!.replace(/\\(["\\])/g, '$1')
  return isFlairName(name) ? name : null
}

/** A community's posts with one flair, or null when the name can't be searched for. */
export function flairHref(community: string, name: string): string | null {
  return isFlairName(name) ? withQuery(`/r/${community}`, { f: flairFilter(name) }) : null
}

// ── Threads ──────────────────────────────────────────────────────────────────

export const COMMENT_SORTS = ['confidence', 'top', 'new', 'controversial', 'old', 'qa'] as const
export type CommentSort = (typeof COMMENT_SORTS)[number]

/** How many `more` ids the URL may carry (lib/reddit/more.ts resolves them). */
export const MAX_MORE_IDS = 20

/** `sort` is null when the URL names none: the thread's own suggested sort applies. */
export interface ThreadQuery {
  sort: CommentSort | null
  more: string[]
  /** The comment search, left out when there is none. */
  q?: string
}

/** A `more` id, with how many times it was expanded when that is over once. */
const MORE_TOKEN = new RegExp(`^(${THING_ID_BODY})(?:\\.([2-9]|[1-9]\\d))?$`)
/** More would ask for more calls than a page makes (lib/reddit/more.ts). */
const MAX_TIMES = 4

function moreId(token: string): string {
  return token.split('.')[0]!
}

/** The token that expands `id` once more than the URL already does. */
export function nextMoreToken(tokens: readonly string[], id: string): string {
  const current = tokens.find((token) => moreId(token) === id)
  if (!current) return id
  const times = Number(current.split('.')[1] ?? 1)
  return `${id}.${Math.min(times + 1, MAX_TIMES)}`
}

/** A thread's comment sort and expanded `more` ids from the URL, invalid ones dropped. */
export function parseThreadQuery(params: SearchParams): ThreadQuery {
  const sort = first(params.sort)
  // One token per id, the one expanded the most times.
  const more = new Map<string, { token: string; times: number }>()
  for (const token of (first(params.more) ?? '').split(',')) {
    const match = MORE_TOKEN.exec(token)
    if (!match) continue
    const id = match[1]!
    const times = Math.min(Number(match[2] ?? 1), MAX_TIMES)
    if (times > (more.get(id)?.times ?? 0)) {
      more.set(id, { token: times > 1 ? `${id}.${times}` : id, times })
    }
  }
  const q = parseText(params.q)
  return {
    sort: COMMENT_SORTS.find((value) => value === sort) ?? null,
    more: [...more.values()].slice(0, MAX_MORE_IDS).map(({ token }) => token),
    ...(q ? { q } : {}),
  }
}

/**
 * A thread URL with a comment sort; changing the sort collapses expansions. The thread's
 * default sort (`confidence`, or what its moderators suggest) is left out of the URL.
 * A comment search stays.
 */
export function threadSortHref(
  base: string,
  sort: CommentSort,
  defaultSort: CommentSort = 'confidence',
  q?: string,
): string {
  return withQuery(base, { q, sort: sort === defaultSort ? null : sort })
}

/**
 * A thread URL for a link that takes the reader off a sort or a search on the post they are
 * on. It names the default sort too: Next's server renders nothing for a navigation from a
 * query to a bare address, so the router would ask a second time.
 */
export function samePostHref(base: string, sort: CommentSort, q?: string): string {
  return withQuery(base, { q, sort })
}

/**
 * The same thread with one more `more` node expanded, anchored at the
 * comment it belongs under so the reader stays in place. `token` is the node's id, or what
 * `nextMoreToken` gives for one already listed. Returns null when other ids fill the cap.
 */
export function expandMoreHref(
  base: string,
  query: ThreadQuery,
  token: string,
  anchor: string,
): string | null {
  const others = query.more.filter((other) => moreId(other) !== moreId(token))
  if (others.length >= MAX_MORE_IDS) return null
  const more = [...others, token].join(',')
  const href = withQuery(base, { sort: query.sort, more })
  return `${href}#${anchor}`
}

// ── Saved, profiles, subscriptions, search ───────────────────────────────────

export const SAVED_TYPES = ['all', 'links', 'comments'] as const
export type SavedType = (typeof SAVED_TYPES)[number]

export const PROFILE_TABS = ['overview', 'submitted', 'comments'] as const
export type ProfileTab = (typeof PROFILE_TABS)[number]
export const PROFILE_SORTS = ['new', 'hot', 'top'] as const satisfies readonly FeedSort[]

export const SUBSCRIPTION_TABS = ['communities', 'people'] as const
export type SubscriptionTab = (typeof SUBSCRIPTION_TABS)[number]

/** All is the default and has no `tab` in its address; `people` is the Profiles tab. */
export const SEARCH_TABS = ['all', 'posts', 'communities', 'people'] as const
export type SearchTab = (typeof SEARCH_TABS)[number]

/** One value from a fixed list, or the list's first (the default). */
export function pick<T extends string>(
  values: readonly T[],
  value: string | string[] | undefined,
): T {
  const wanted = first(value)
  return values.find((candidate) => candidate === wanted) ?? values[0]!
}

/** A search tab; an old community cursor with no `tab` means Communities. */
export function searchTab(
  tab: string | string[] | null | undefined,
  cursor: string | null | undefined,
): SearchTab {
  const wanted = first(tab ?? undefined)
  return wanted === undefined && cursor?.startsWith('t5_')
    ? 'communities'
    : pick(SEARCH_TABS, wanted)
}

/** A free-text query (search, filter): trimmed and capped; empty is "". */
export function parseText(value: string | string[] | undefined, max = 100): string {
  return (first(value) ?? '').trim().slice(0, max)
}

/** A plain link to `base` with the given query (defaults left out by the caller). */
export function href(base: string, query: HrefQuery): string {
  return withQuery(base, query)
}
