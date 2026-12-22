/*
 * What to capture for type generation and the media corpus.
 * Breadth matters: quicktype infers optional fields and unions only from what the samples
 * contain, so we deliberately sample every media shape, listing kind, and envelope.
 */

export interface Capture {
  /** Output file: tests/fixtures/reddit/raw/<name>.json */
  name: string
  path: string
  query?: Record<string, string | number>
}

const MEDIA_SUBREDDITS = [
  'pics',
  'videos',
  'gifs',
  'reactiongifs',
  'HighQualityGifs',
  'youtubehaiku',
  'LivestreamFail',
  'interestingasfuck',
  'oddlysatisfying',
  'mildlyinteresting',
  'itookapicture',
  'CozyPlaces',
  'battlestations',
  'spotify',
  'imgur',
  'nextjs',
]

/** Provider samples via search: no subreddit lists, no configuration. */
const PROVIDER_SITES = [
  'redgifs.com',
  'giphy.com',
  'imgur.com',
  'streamable.com',
  'youtube.com',
  'youtu.be',
  'vimeo.com',
  'clips.twitch.tv',
  'tiktok.com',
  'open.spotify.com',
  'soundcloud.com',
]

/**
 * Captures of the signed-in account. They stay in the gitignored raw folder: nothing committed is
 * built from them, so the `Me` and `LabeledMulti` samples are kept by hand. The names no longer
 * captured are listed too, for a raw folder that still has them.
 */
export const ACCOUNT_CAPTURES: ReadonlySet<string> = new Set([
  'me.json',
  'saved.json',
  'home-best.json',
  'home-new.json',
  'subs-mine.json',
  'multis-mine.json',
])

export function captures(username: string): Capture[] {
  return [
    { name: 'me', path: '/api/v1/me' },
    { name: 'all-top-day', path: '/r/all/top', query: { t: 'day', limit: 100 } },
    { name: 'popular-hot', path: '/r/popular/hot', query: { limit: 100 } },
    { name: 'askreddit-top-week', path: '/r/AskReddit/top', query: { t: 'week', limit: 50 } },
    { name: 'eli5-top-month', path: '/r/explainlikeimfive/top', query: { t: 'month', limit: 50 } },
    ...MEDIA_SUBREDDITS.map((sr) => ({
      name: `media-${sr.toLowerCase()}`,
      path: `/r/${sr}/top`,
      query: { t: 'week', limit: 100 },
    })),
    ...PROVIDER_SITES.map((site) => ({
      name: `site-${site}`,
      path: '/search',
      query: {
        q: `site:${site}`,
        include_over_18: 'on',
        sort: 'top',
        t: 'month',
        type: 'link',
        limit: 100,
      },
    })),
    { name: 'sub-about-pics', path: '/r/pics/about' },
    { name: 'sub-about-askreddit', path: '/r/AskReddit/about' },
    { name: 'saved', path: `/user/${username}/saved`, query: { limit: 100 } },
    { name: 'user-about-spez', path: '/user/spez/about' },
    { name: 'user-overview-spez', path: '/user/spez/overview', query: { limit: 100 } },
    {
      name: 'search-subreddits',
      path: '/subreddits/search',
      query: { q: 'programming', limit: 50 },
    },
  ]
}

/** Listings whose top posts also get their comment threads captured. */
export const THREAD_SOURCES = ['all-top-day', 'askreddit-top-week', 'media-pics', 'media-gifs']
export const THREADS_PER_SOURCE = 5
