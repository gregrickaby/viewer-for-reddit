/*
 * A small stand-in for oauth.reddit.com and www.reddit.com,
 * built from the committed samples in tests/fixtures/reddit/things. Writes are kept
 * in memory so later reads reflect them. Posts for link previews are at /comments/e2eshared
 * and, marked NSFW, /comments/e2enude. Test controls:
 *   POST /__mock/control  {"delayMs": 1500, "failNext": 1}  slow down or fail writes
 *   POST /__mock/control  {"readDelayMs": 2000}              slow thread, community list and feed list reads
 *   POST /__mock/control  {"failRead": "/saved"}             fail reads of paths ending so, until the next call
 *   POST /__mock/control  {"feedCopies": 4}                 a longer front page, for deep scrolls
 *   POST /__mock/control  {"ownPost": true}                 the front page's first post is yours
 *   POST /__mock/control  {"freshVideo": true}              a video still processing, at /comments/e2efresh
 *   POST /__mock/control  {"revoked": true}                 refresh tokens are turned down
 *   POST /__mock/control  {"omitScope": "report"}           sign-ins after this lack that permission
 *   POST /__mock/control  {"lagSubscriptions": true}        the subscriber list stops following writes
 *   POST /__mock/reset                                      back to the samples
 *   GET  /__mock/state                                      votes, saves, subscriptions, …
 */
import { readdirSync, readFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import path from 'node:path'

type Json = Record<string, unknown>

const THINGS = path.join(process.cwd(), 'tests/fixtures/reddit/things')
const PORT = Number(process.env.MOCK_REDDIT_PORT ?? 4010)
const PAGE = 25
const SCOPES = [
  'identity',
  'read',
  'history',
  'mysubreddits',
  'subscribe',
  'vote',
  'submit',
  'edit',
  'save',
  'report',
  'privatemessages',
  'flair',
]

function samples(kind: string): Json[] {
  const dir = path.join(THINGS, kind)
  return readdirSync(dir)
    .filter((file) => file.endsWith('.json'))
    .sort()
    .map((file) => JSON.parse(readFileSync(path.join(dir, file), 'utf8')) as Json)
}

/**
 * The samples' gallery posts lost their image metadata when they were scrubbed, so they'd
 * render with no slides. This gives each item an image (tall, then wide) on an allowed host.
 */
function galleryMetadata(link: Json): Json {
  const items = (link.gallery_data as { items: Array<{ media_id: string }> }).items
  return Object.fromEntries(
    items.map((item, position) => {
      const [x, y] = position % 2 === 0 ? [640, 853] : [640, 426]
      const src = `https://preview.redd.it/e2e-${item.media_id}.jpg`
      return [
        item.media_id,
        {
          status: 'valid',
          e: 'Image',
          m: 'image/jpg',
          id: item.media_id,
          s: { u: src, x, y },
          p: [{ u: `${src}?width=320`, x: 320, y: Math.round((320 * y) / x) }],
        },
      ]
    }),
  )
}

/** A gallery just posted: its pictures' data arrives only after `/api/info` has been asked twice. */
function processingGallery(id: string, sr: string, title: string): Json {
  return {
    ...LINKS.find((link) => link.is_gallery && link.gallery_data)!,
    id,
    name: `t3_${id}`,
    title,
    author: VIEWER,
    subreddit: sr,
    subreddit_name_prefixed: `r/${sr}`,
    permalink: `/r/${sr}/comments/${id}/new_post/`,
    url: `https://www.reddit.com/gallery/${id}`,
    url_overridden_by_dest: `https://www.reddit.com/gallery/${id}`,
    domain: 'reddit.com',
    preview: undefined,
    post_hint: undefined,
    media_metadata: undefined,
    over_18: false,
    spoiler: false,
    removed_by_category: null,
    suggested_sort: null,
    created_utc: isoNow(),
    num_comments: 0,
    infoReads: 0,
  }
}

/**
 * A video just posted, as Reddit sends it while working on it: no media, and the post itself as
 * its `domain`. The player's data arrives only after `/api/info` has been asked twice.
 */
function processingVideo(): Json {
  const id = 'e2efresh'
  const picture = 'https://external-preview.redd.it/e2efresh.jpg'
  const permalink = `/r/pics/comments/${id}/fresh_video/`
  return {
    ...processingGallery(id, 'pics', 'A new video'),
    permalink,
    url: 'https://v.redd.it/e2efresh',
    url_overridden_by_dest: 'https://v.redd.it/e2efresh',
    domain: permalink,
    post_hint: 'hosted:video',
    thumbnail: `${picture}?width=140&height=78`,
    preview: {
      images: [{ source: { url: picture, width: 640, height: 360 }, resolutions: [] }],
      enabled: false,
    },
    is_video: true,
    is_gallery: false,
    gallery_data: undefined,
    media: null,
    secure_media: null,
  }
}

/** Counts a read of a processing post; from the second, its media is ready. */
function processMore(link: Json): void {
  link.infoReads = Number(link.infoReads) + 1
  if (Number(link.infoReads) < 2) return
  if (!link.is_video) {
    link.media_metadata = galleryMetadata(link)
    return
  }
  const source = 'https://v.redd.it/e2efresh'
  const media = {
    reddit_video: {
      hls_url: `${source}/HLSPlaylist.m3u8`,
      fallback_url: `${source}/DASH_360.mp4`,
      width: 640,
      height: 360,
    },
  }
  link.domain = 'v.redd.it'
  link.media = media
  link.secure_media = media
}

/** `MOCK_FEED_COPIES=6` repeats the samples so a feed can scroll through 200 posts. */
const COPIES = Math.max(1, Math.floor(Number(process.env.MOCK_FEED_COPIES)) || 1)
const LINK_SAMPLES = samples('Link')

function links(copies: number): Json[] {
  return Array.from({ length: copies }, () => LINK_SAMPLES)
    .flat()
    .map((link, index) => ({
      ...link,
      ...(link.is_gallery && link.gallery_data ? { media_metadata: galleryMetadata(link) } : {}),
      // Unique, stable ids so paging and votes are predictable.
      id: `e2e${index.toString(36)}`,
      name: `t3_e2e${index.toString(36)}`,
      permalink: `/r/${String(link.subreddit)}/comments/e2e${index.toString(36)}/post_${index}/`,
      crosspost_parent_list: [],
    }))
}

const LINKS = links(COPIES)
/** r/chipfern: a flair widget, and more posts with one flair than a page holds. */
const CHIP_FEED: Json[] = links(3)
  .slice(0, 60)
  .map((link, index) => {
    const flair = index % 2 === 0 ? 'Highlight' : 'Free "Talk"'
    return {
      ...link,
      id: `e2echip${index}`,
      name: `t3_e2echip${index}`,
      title: `${flair} post ${index + 1}`,
      subreddit: 'chipfern',
      permalink: `/r/chipfern/comments/e2echip${index}/post_${index}/`,
      stickied: false,
      link_flair_text: flair,
      link_flair_richtext: [],
      // Highlight posts come without a color of their own, which the widget below has.
      link_flair_background_color: flair === 'Highlight' ? '' : '#ff4500',
      link_flair_template_id: flair === 'Highlight' ? 'a' : 'b',
      link_flair_text_color: 'light',
    }
  })

const CHIP_WIDGETS = {
  items: {
    flair: {
      kind: 'post-flair',
      shortName: 'Filter by flair',
      order: ['a', 'b'],
      templates: {
        a: { text: 'Highlight', backgroundColor: '#0079d3', textColor: 'light' },
        b: { text: 'Free "Talk"', backgroundColor: '', textColor: 'dark' },
      },
    },
  },
  layout: { sidebar: { order: ['flair'] } },
}

/** r/pinnedfern: four pinned posts, so its row of highlights is wider than a phone. */
const PINNED_FEED: Json[] = [
  ...LINKS.slice(0, 4).map((link, index) => ({
    ...link,
    id: `e2epin${index}`,
    name: `t3_e2epin${index}`,
    title: `Pinned post ${index + 1}`,
    permalink: `/r/pinnedfern/comments/e2epin${index}/pinned_post_${index + 1}/`,
    stickied: true,
  })),
  ...LINKS.slice(4, 7),
]
const COMMENTS = samples('Comment')
const SUBREDDITS = samples('Subreddit')
const MULTIS = samples('LabeledMulti')
const [ME] = samples('Me')
const [ACCOUNT] = samples('Account')
const VIEWER = String(ME!.name)

/** A recent, busy game thread, served only at /comments/e2elive so feed counts stay put. */
const LIVE_ID = 'e2elive'
const LIVE_EVENT_ID = 'e2elivethread1'
/** An old thread with many comments, for tests that scroll a long post. */
const LONG_ID = 'e2elong'
const LONG_COMMENTS = 40
/** An old thread whose one comment holds a spoiler and a table wider than any screen. */
const RICH_ID = 'e2erich'
const RICH_SPOILER = 'the butler did it'
const RICH_COLUMNS = Array.from({ length: 10 }, (_, index) => `Column${index + 1}`)
/** A thread whose text and one comment each link to an uploaded picture. */
const PICTURE_ID = 'e2epic'
const PICTURE_URL = 'https://i.redd.it/e2epic.jpg'
/** An old thread with a comment that has one reply, and two more behind "load more". */
const REPLIES_ID = 'e2ereplies'
/** Public posts for link previews, one of them NSFW. They have no pictures to download. */
const SHARED_ID = 'e2eshared'
const NSFW_ID = 'e2enude'
const SELF_POST = LINKS.find((link) => link.is_self === true && !link.removed_by_category)!

const isoNow = () => Math.floor(Date.now() / 1000)

interface State {
  liveBody: string
  /** The reader's flair in r/chipfern. */
  userFlair: { id: string; text: string } | null
  /** Space-separated scopes the next sign-ins are not granted, for a session from before one was added. */
  omitScope: string
  /** Refresh tokens are turned down, as after a reader removes the app's access. */
  revoked: boolean
  liveComments: Json[]
  liveUpdates: Json[]
  liveCreated: number
  votes: Map<string, number>
  saved: Set<string>
  subscribed: Set<string>
  /** The subscriber list as it was when control `lagSubscriptions` froze it, as if it trailed writes. */
  listedSubscriptions: string[] | null
  comments: Map<string, Json[]>
  deleted: Set<string>
  /** Posts made through `/api/submit`. */
  posts: Json[]
  multis: Map<
    string,
    { display_name: string; description_md: string; visibility: string; subreddits: string[] }
  >
  delayMs: number
  readDelayMs: number
  failNext: number
  /** Reads of a path ending with this fail (control `failRead`). */
  failRead: string
  /** The front page repeats the samples this many times (control `feedCopies`). */
  frontPage: Json[]
  writes: Array<{ path: string; form: Json }>
}

function freshState(): State {
  return {
    liveBody: 'Score: 0-0',
    userFlair: null,
    omitScope: '',
    revoked: false,
    liveComments: [],
    liveUpdates: [],
    liveCreated: isoNow() - 600,
    votes: new Map(),
    saved: new Set(),
    subscribed: new Set(
      SUBREDDITS.filter((sr) => sr.user_is_subscriber).map((sr) =>
        String(sr.display_name).toLowerCase(),
      ),
    ),
    listedSubscriptions: null,
    comments: new Map(),
    deleted: new Set(),
    posts: [],
    multis: new Map(
      MULTIS.map((multi) => [
        String(multi.name),
        {
          display_name: String(multi.display_name),
          description_md: String(multi.description_md ?? ''),
          visibility: String(multi.visibility),
          subreddits: (multi.subreddits as Array<{ name: string }>).map((entry) => entry.name),
        },
      ]),
    ),
    delayMs: 0,
    readDelayMs: 0,
    failNext: 0,
    failRead: '',
    frontPage: LINKS,
    writes: [],
  }
}

let state = freshState()

// ── Shaping ───────────────────────────────────────────────────────────────────

const likes = (vote: number | undefined) => (vote === 1 ? true : vote === -1 ? false : null)

function withViewerState(link: Json): Json {
  const vote = state.votes.get(String(link.name))
  return {
    ...link,
    likes: vote === undefined ? link.likes : likes(vote),
    score: Number(link.score) + (vote ?? 0),
    saved:
      state.saved.has(String(link.name)) ||
      Boolean(link.saved && !state.saved.has(`-${String(link.name)}`)),
  }
}

function listing(kind: string, items: Json[], after: string | null = null): Json {
  return {
    kind: 'Listing',
    data: { after, before: null, children: items.map((data) => ({ kind, data })) },
  }
}

/** Comments the mock's people wrote: half answer a comment the mock serves, half answer the post. */
const ACTIVITY: Json[] = LINKS.slice(0, 8).map((link, index) => ({
  ...COMMENTS[index % COMMENTS.length]!,
  id: `act${index}`,
  name: `t1_act${index}`,
  author: VIEWER,
  link_id: link.name,
  parent_id: index % 2 === 0 ? `t1_${String(link.id)}c0` : link.name,
  link_title: link.title,
  link_permalink: link.permalink,
  subreddit: link.subreddit,
  subreddit_name_prefixed: `r/${String(link.subreddit)}`,
  permalink: `${String(link.permalink)}act${index}/`,
  depth: 0,
  replies: '',
  saved: index === 0,
}))

/** A comment after every third post, so a list shows both kinds. Comments left over come last. */
function mixed(posts: Json[], comments: Json[]): Json[] {
  const used = Math.floor(posts.length / 3)
  return [
    ...posts.flatMap((post, index) => {
      const comment = (index + 1) % 3 === 0 ? comments[(index + 1) / 3 - 1] : undefined
      return comment ? [post, comment] : [post]
    }),
    ...comments.slice(used),
  ]
}

/** A page of posts and comments: each child's kind follows its name. */
function mixedPage(items: Json[], query: URLSearchParams): Json {
  const after = query.get('after')
  const start = after ? items.findIndex((item) => item.name === after) + 1 : 0
  const slice = items.slice(start, start + PAGE)
  const next = start + PAGE < items.length ? String(slice.at(-1)?.name) : null
  return {
    kind: 'Listing',
    data: {
      after: next,
      before: null,
      children: slice.map((data) => ({
        kind: String(data.name).startsWith('t1_') ? 't1' : 't3',
        data: withViewerState(data),
      })),
    },
  }
}

function page(items: Json[], query: URLSearchParams): Json {
  const after = query.get('after')
  const start = after ? items.findIndex((item) => item.name === after) + 1 : 0
  const slice = items.slice(start, start + PAGE)
  const next = start + PAGE < items.length ? String(slice.at(-1)?.name) : null
  const kept = slice.filter((item) => !state.deleted.has(String(item.name)))
  return listing('t3', kept.map(withViewerState), next)
}

const RULES = {
  rules: [
    { short_name: 'Be kind', description_html: '<div class="md"><p>No insults.</p></div>' },
    { short_name: 'Stay on topic' },
  ],
}

function subreddit(name: string): Json {
  const known = SUBREDDITS.find(
    (sr) => String(sr.display_name).toLowerCase() === name.toLowerCase(),
  )
  const base = known ?? {
    ...SUBREDDITS[0]!,
    id: name.toLowerCase(),
    name: `t5_${name.toLowerCase()}`,
    display_name: name,
  }
  return {
    ...base,
    display_name_prefixed: `r/${String(base.display_name)}`,
    submission_type: 'any',
    allow_images: true,
    allow_videos: true,
    allow_galleries: true,
    user_is_subscriber: state.subscribed.has(String(base.display_name).toLowerCase()),
    ...userFlair(name),
    // A heading its moderators wrote into the description.
    ...(name === 'welcomefern'
      ? { public_description_html: '<div class="md"><h2>Welcome</h2></div>' }
      : {}),
  }
}

/** Only r/chipfern has user flair, which the reader picks from two. */
const USER_FLAIRS = [
  { flair_template_id: 'fan', flair_text: 'Fern fan', flair_text_editable: false },
  { flair_template_id: 'own', flair_text: 'Write your own', flair_text_editable: true },
]

function userFlair(name: string): Json {
  if (name.toLowerCase() !== 'chipfern') return { user_flair_enabled_in_sr: false }
  return {
    user_flair_enabled_in_sr: true,
    can_assign_user_flair: true,
    user_flair_richtext: [],
    user_flair_template_id: state.userFlair?.id ?? null,
    user_flair_text: state.userFlair?.text ?? null,
    user_flair_background_color: '',
    user_flair_text_color: 'dark',
  }
}

function threadComments(link: Json): Json[] {
  const initial = COMMENTS.slice(0, 5).map((comment, index): Json => ({
    ...comment,
    id: `${String(link.id)}c${index}`,
    name: `t1_${String(link.id)}c${index}`,
    link_id: link.name,
    parent_id: link.name,
    depth: 0,
    replies: '',
    permalink: `${String(link.permalink)}${String(link.id)}c${index}/`,
  }))
  return [...initial, ...(state.comments.get(String(link.name)) ?? [])]
    .filter((comment) => !state.deleted.has(String(comment.name)))
    .map((comment) => {
      const vote = state.votes.get(String(comment.name))
      return { ...comment, likes: vote === undefined ? comment.likes : likes(vote) }
    })
}

// ── Live: a game thread that keeps moving, and a /live/ thread ───────────────

function liveLink(overrides: Json = {}): Json {
  return {
    ...SELF_POST,
    id: LIVE_ID,
    name: `t3_${LIVE_ID}`,
    subreddit: 'pics',
    subreddit_name_prefixed: 'r/pics',
    subreddit_type: 'public',
    quarantine: false,
    permalink: `/r/pics/comments/${LIVE_ID}/game_thread/`,
    title: 'Game Thread: Pics @ Memes',
    suggested_sort: 'new',
    selftext: state.liveBody,
    selftext_html: `<div class="md"><p>${state.liveBody}</p></div>`,
    created_utc: state.liveCreated,
    num_comments: 500 + state.liveComments.length,
    locked: false,
    archived: false,
    crosspost_parent_list: [],
    ...overrides,
  }
}

function liveComment(index: number, text: string, created: number): Json {
  return {
    ...COMMENTS[0]!,
    id: `live${index}`,
    name: `t1_live${index}`,
    link_id: `t3_${LIVE_ID}`,
    parent_id: `t3_${LIVE_ID}`,
    author: 'fan',
    body: text,
    body_html: `<div class="md"><p>${text}</p></div>`,
    created_utc: created,
    depth: 0,
    replies: '',
    stickied: false,
    likes: null,
    saved: false,
    permalink: `/r/pics/comments/${LIVE_ID}/game_thread/live${index}/`,
  }
}

function longThread(): Json {
  const link = liveLink({
    id: LONG_ID,
    name: `t3_${LONG_ID}`,
    permalink: `/r/pics/comments/${LONG_ID}/long_thread/`,
    title: 'A long thread',
    suggested_sort: null,
    created_utc: isoNow() - 30 * 86_400,
    num_comments: LONG_COMMENTS,
  })
  const comments = Array.from({ length: LONG_COMMENTS }, (_, index) => ({
    ...liveComment(index, `Comment number ${index}`, isoNow() - 30 * 86_400 + index),
    id: `long${index}`,
    name: `t1_long${index}`,
    link_id: `t3_${LONG_ID}`,
    parent_id: `t3_${LONG_ID}`,
    permalink: `/r/pics/comments/${LONG_ID}/long_thread/long${index}/`,
  }))
  return [listing('t3', [link]), listing('t1', comments)] as unknown as Json
}

function pictureThread(): Json {
  const link = liveLink({
    id: PICTURE_ID,
    name: `t3_${PICTURE_ID}`,
    permalink: `/r/pics/comments/${PICTURE_ID}/picture_thread/`,
    title: 'A thread with pictures',
    suggested_sort: null,
    created_utc: isoNow() - 30 * 86_400,
    num_comments: 1,
    selftext: PICTURE_URL,
    selftext_html: `<div class="md"><p><a href="${PICTURE_URL}">${PICTURE_URL}</a></p></div>`,
  })
  const comment = {
    ...liveComment(0, PICTURE_URL, isoNow() - 30 * 86_400 + 60),
    id: 'pic0',
    name: 't1_pic0',
    link_id: `t3_${PICTURE_ID}`,
    parent_id: `t3_${PICTURE_ID}`,
    body: PICTURE_URL,
    body_html: `<div class="md"><p><a href="${PICTURE_URL}">${PICTURE_URL}</a></p></div>`,
    permalink: `/r/pics/comments/${PICTURE_ID}/picture_thread/pic0/`,
  }
  return [listing('t3', [link]), listing('t1', [comment])] as unknown as Json
}

function richThread(): Json {
  const link = liveLink({
    id: RICH_ID,
    name: `t3_${RICH_ID}`,
    permalink: `/r/pics/comments/${RICH_ID}/rich_thread/`,
    title: 'A thread with formatted comments',
    suggested_sort: null,
    created_utc: isoNow() - 30 * 86_400,
    num_comments: 1,
  })
  const head = RICH_COLUMNS.map((name) => `<th>${name}${'x'.repeat(24)}</th>`).join('')
  const cells = RICH_COLUMNS.map((name) => `<td>${name}${'y'.repeat(24)}</td>`).join('')
  const html =
    `<div class="md"><p>Read this: <span class="md-spoiler-text">${RICH_SPOILER}</span></p>` +
    `<table><thead><tr>${head}</tr></thead><tbody><tr>${cells}</tr></tbody></table></div>`
  const comment = {
    ...liveComment(0, 'Formatted comment', isoNow() - 30 * 86_400 + 60),
    id: 'rich0',
    name: 't1_rich0',
    link_id: `t3_${RICH_ID}`,
    parent_id: `t3_${RICH_ID}`,
    body: `Read this: >!${RICH_SPOILER}!<`,
    body_html: html,
    permalink: `/r/pics/comments/${RICH_ID}/rich_thread/rich0/`,
  }
  return [listing('t3', [link]), listing('t1', [comment])] as unknown as Json
}

/** A post as the app's own token reads it, with what a link card needs to know it is public. */
function sharedThread(id: string, title: string, nsfw: boolean): Json {
  const link = liveLink({
    id,
    name: `t3_${id}`,
    permalink: `/r/pics/comments/${id}/shared_post/`,
    title,
    over_18: nsfw,
    spoiler: false,
    removed_by_category: null,
    sr_detail: { over_18: false },
    suggested_sort: null,
    post_hint: undefined,
    preview: undefined,
    thumbnail: 'self',
    created_utc: isoNow() - 86_400,
    num_comments: 0,
  })
  return [listing('t3', [link]), listing('t1', [])] as unknown as Json
}

/** A comment on the replies thread, under the post or under another comment. */
function threadReply(id: string, parent: string, depth: number): Json {
  return {
    ...liveComment(0, `Body of ${id}`, isoNow() - 30 * 86_400 + 60),
    id,
    name: `t1_${id}`,
    author: `writer_${id}`,
    link_id: `t3_${REPLIES_ID}`,
    parent_id: parent,
    depth,
    permalink: `/r/pics/comments/${REPLIES_ID}/replies_thread/${id}/`,
  }
}

/** The replies `/api/morechildren` gives for the replies thread. */
const moreReplies = () => ['fold2', 'fold3'].map((id) => threadReply(id, 't1_fold0', 1))

function repliesThread(): Json {
  const link = liveLink({
    id: REPLIES_ID,
    name: `t3_${REPLIES_ID}`,
    permalink: `/r/pics/comments/${REPLIES_ID}/replies_thread/`,
    title: 'A thread with replies',
    suggested_sort: null,
    created_utc: isoNow() - 30 * 86_400,
    num_comments: 4,
  })
  const more = {
    id: 'more0',
    name: 't1_more0',
    parent_id: 't1_fold0',
    count: 2,
    depth: 1,
    children: moreReplies().map((reply) => reply.id),
  }
  const replies = {
    kind: 'Listing',
    data: {
      after: null,
      before: null,
      children: [
        { kind: 't1', data: threadReply('fold1', 't1_fold0', 1) },
        { kind: 'more', data: more },
      ],
    },
  }
  const parent = { ...threadReply('fold0', `t3_${REPLIES_ID}`, 0), replies }
  return [listing('t3', [link]), listing('t1', [parent])] as unknown as Json
}

/** The game thread's comments, newest first. */
function liveComments(): Json[] {
  const start = state.liveCreated
  return [
    liveComment(0, 'Kickoff', start + 60),
    liveComment(1, 'Early chance', start + 120),
    ...state.liveComments,
  ].sort((a, b) => Number(b.created_utc) - Number(a.created_utc))
}

function liveThread(): Json {
  return [listing('t3', [liveLink()]), listing('t1', liveComments())] as unknown as Json
}

const updateName = (index: number) =>
  `LiveUpdate_00000000-0000-4000-8000-${index.toString(16).padStart(12, '0')}`

function liveUpdate(index: number, text: string): Json {
  return {
    name: updateName(index),
    id: updateName(index).slice('LiveUpdate_'.length),
    author: 'reporter',
    body: text,
    body_html: `<div class="md"><p>${text}</p></div>`,
    created_utc: isoNow() - 60 + index,
    stricken: false,
    embeds: [],
    mobile_embeds: [],
  }
}

function liveUpdates(query: URLSearchParams): Json {
  // Newest first, like Reddit: `before` means newer than the cursor, `after` older.
  const all = state.liveUpdates
  const before = query.get('before')
  const after = query.get('after')
  let slice = all
  if (before)
    slice = all.slice(
      0,
      Math.max(
        0,
        all.findIndex((item) => item.name === before),
      ),
    )
  if (after) slice = all.slice(all.findIndex((item) => item.name === after) + 1)
  return {
    kind: 'Listing',
    data: {
      after: null,
      before: null,
      children: slice.slice(0, Number(query.get('limit') ?? 25)).map((data) => ({
        kind: 'LiveUpdate',
        data,
      })),
    },
  }
}

function multiThing(name: string): Json | null {
  const multi = state.multis.get(name)
  if (!multi) return null
  const sample = MULTIS[0]!
  return {
    kind: 'LabeledMulti',
    data: {
      ...sample,
      ...multi,
      name,
      owner: VIEWER,
      path: `/user/${VIEWER}/m/${name}/`,
      can_edit: true,
      subreddits: multi.subreddits.map((sr) => ({ name: sr })),
    },
  }
}

// ── HTTP ──────────────────────────────────────────────────────────────────────

function send(
  response: ServerResponse,
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
) {
  response.writeHead(status, { 'content-type': 'application/json', ...headers })
  response.end(body === undefined ? '' : JSON.stringify(body))
}

async function readForm(request: IncomingMessage): Promise<Json> {
  const chunks: Buffer[] = []
  for await (const chunk of request) chunks.push(chunk as Buffer)
  const text = Buffer.concat(chunks).toString('utf8')
  if (request.headers['content-type']?.includes('json'))
    return text ? (JSON.parse(text) as Json) : {}
  return Object.fromEntries(new URLSearchParams(text))
}

/** Access tokens handed out. A reset keeps them: a signed-in browser outlives it. */
const issued = new Set<string>()

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function handle(request: IncomingMessage, response: ServerResponse) {
  const url = new URL(request.url ?? '/', `http://localhost:${PORT}`)
  const { pathname: p, searchParams: q } = url
  const method = request.method ?? 'GET'
  // Reddit's storage bucket, where an upload goes with the lease's fields and no token.
  if (p === '/s3') {
    for await (const _ of request) continue
    response.writeHead(201)
    return response.end()
  }
  const form = method === 'GET' ? {} : await readForm(request)

  // Test controls
  if (p === '/__mock/control') {
    state.delayMs = Number(form.delayMs ?? 0)
    state.readDelayMs = Number(form.readDelayMs ?? 0)
    state.failNext = Number(form.failNext ?? 0)
    state.failRead = String(form.failRead ?? '')
    if (form.feedCopies !== undefined) state.frontPage = links(Number(form.feedCopies))
    if (form.ownPost) {
      const [first, ...rest] = state.frontPage
      state.frontPage = [{ ...first!, author: VIEWER }, ...rest]
    }
    if (typeof form.liveBody === 'string') state.liveBody = form.liveBody
    if (typeof form.omitScope === 'string') state.omitScope = form.omitScope
    if (form.revoked !== undefined) state.revoked = Boolean(form.revoked)
    if (form.freshVideo) state.posts.push(processingVideo())
    if (form.lagSubscriptions) state.listedSubscriptions = [...state.subscribed]
    if (typeof form.addLiveComment === 'string') {
      const index = 2 + state.liveComments.length
      state.liveComments.push(liveComment(index, form.addLiveComment, isoNow()))
    }
    if (typeof form.addLiveUpdate === 'string') {
      state.liveUpdates.unshift(liveUpdate(state.liveUpdates.length + 1, form.addLiveUpdate))
    }
    return send(response, 200, { ok: true })
  }
  if (p === '/__mock/reset') {
    state = freshState()
    return send(response, 200, { ok: true })
  }
  if (p === '/__mock/state') {
    return send(response, 200, {
      votes: Object.fromEntries(state.votes),
      saved: [...state.saved],
      subscribed: [...state.subscribed],
      writes: state.writes,
    })
  }

  // OAuth (www.reddit.com)
  if (p === '/api/v1/authorize') {
    const back = new URL(q.get('redirect_uri') ?? '/')
    back.searchParams.set('state', q.get('state') ?? '')
    back.searchParams.set('code', 'mock-code')
    response.writeHead(302, { location: back.href })
    return response.end()
  }
  if (p === '/api/v1/access_token') {
    // The app's own token, with no reader behind it and so no refresh token.
    if (form.grant_type === 'client_credentials') {
      const accessToken = `mock-app-${Date.now()}`
      issued.add(accessToken)
      return send(response, 200, {
        access_token: accessToken,
        token_type: 'bearer',
        expires_in: 3600,
        scope: '*',
      })
    }
    if (state.revoked && form.grant_type === 'refresh_token') {
      return send(response, 400, { error: 'invalid_grant' })
    }
    const accessToken = `mock-access-${Date.now()}`
    issued.add(accessToken)
    return send(response, 200, {
      access_token: accessToken,
      token_type: 'bearer',
      expires_in: 3600,
      scope: SCOPES.filter((scope) => !state.omitScope.split(' ').includes(scope)).join(' '),
      refresh_token: 'mock-refresh',
    })
  }
  if (p === '/api/v1/revoke_token') return send(response, 200, {})

  // Everything from here is the API (oauth.reddit.com), which takes only a token from above.
  if (!issued.has(/^Bearer (.+)$/.exec(request.headers.authorization ?? '')?.[1] ?? '')) {
    return send(response, 401, { message: 'Unauthorized', error: 401 })
  }

  // A read that Reddit offers as a POST, so it isn't counted as a write.
  if (/^\/r\/flairfern\/api\/flairselector$/.test(p)) {
    return send(response, 200, {
      choices: [{ flair_template_id: 'news-1', flair_text: 'News', flair_text_editable: false }],
    })
  }
  if (p === '/r/chipfern/api/flairselector') return send(response, 200, { choices: USER_FLAIRS })
  if (p.endsWith('/api/flairselector')) return send(response, 200, { choices: [] })

  if (method === 'GET' && state.failRead && p.endsWith(state.failRead)) {
    return send(response, 500, { message: 'Injected failure' })
  }

  // Every thread, the fixed samples below included.
  if (state.readDelayMs && p.startsWith('/comments/')) await sleep(state.readDelayMs)

  // Writes: optionally slow or failing.
  const isWrite = method !== 'GET'
  if (isWrite) {
    state.writes.push({ path: p, form })
    if (state.delayMs) await sleep(state.delayMs)
    if (state.failNext > 0) {
      state.failNext -= 1
      return send(response, 500, { message: 'Injected failure' })
    }
  }

  if (p === '/r/chipfern/api/selectflair') {
    const picked = USER_FLAIRS.find((flair) => flair.flair_template_id === form.flair_template_id)
    state.userFlair = picked
      ? { id: picked.flair_template_id, text: String(form.text ?? picked.flair_text) }
      : null
    return send(response, 200, { json: { errors: [] } })
  }
  if (p === '/api/v1/me') return send(response, 200, ME)
  // A banned community: every read of it is a 404 whose body says why.
  if (/^\/r\/bannedfern\//.test(p))
    return send(response, 404, { reason: 'banned', message: 'Not Found', error: 404 })

  let match: RegExpExecArray | null
  if ((match = /^\/(best|hot|new|top|rising)$/.exec(p)))
    return send(response, 200, page(state.frontPage, q))
  if (/^\/r\/chipfern\/(hot|new|top|rising)$/.test(p))
    return send(response, 200, page(CHIP_FEED, q))
  if ((match = /^\/r\/([^/]+)\/(hot|new|top|rising)$/.exec(p))) {
    const name = match[1]!.toLowerCase()
    if (name === 'pinnedfern') return send(response, 200, page(PINNED_FEED, q))
    const own = LINKS.filter((link) => String(link.subreddit).toLowerCase() === name)
    return send(
      response,
      200,
      page(
        own.length > 0 || name === 'popular' || name === 'all' ? (own.length ? own : LINKS) : LINKS,
        q,
      ),
    )
  }
  if ((match = /^\/user\/[^/]+\/m\/[^/]+\/(hot|new|top|rising)$/.exec(p)))
    return send(response, 200, page(LINKS, q))
  if (/^\/r\/[^/]+\/about\/rules$/.test(p)) return send(response, 200, RULES)
  if (p === '/r/chipfern/api/widgets') return send(response, 200, CHIP_WIDGETS)
  // Elsewhere widgets are refused.
  if (/^\/r\/[^/]+\/api\/widgets$/.test(p)) return send(response, 403, { message: 'Forbidden' })
  if ((match = /^\/r\/([^/]+)\/about$/.exec(p))) {
    // Its details are always slow, so they arrive after its posts.
    if (match[1] === 'welcomefern') await sleep(2000)
    return send(response, 200, { kind: 't5', data: subreddit(match[1]!) })
  }
  if (p === `/comments/${LIVE_ID}`) return send(response, 200, liveThread())
  if (p === `/comments/${LONG_ID}`) return send(response, 200, longThread())
  if (p === `/comments/${RICH_ID}`) return send(response, 200, richThread())
  if (p === `/comments/${PICTURE_ID}`) return send(response, 200, pictureThread())
  if (p === `/comments/${REPLIES_ID}`) return send(response, 200, repliesThread())
  if (p === `/comments/${SHARED_ID}`)
    return send(response, 200, sharedThread(SHARED_ID, 'A post worth sharing', false))
  if (p === `/comments/${NSFW_ID}`)
    return send(response, 200, sharedThread(NSFW_ID, 'A post for adults', true))
  if (p === `/live/${LIVE_EVENT_ID}/about`)
    return send(response, 200, {
      kind: 'LiveUpdateEvent',
      data: {
        id: LIVE_EVENT_ID,
        title: 'Election Night',
        description_html: '<div class="md"><p>Results as they come in</p></div>',
        resources_html: '',
        state: 'live',
        viewer_count: 12,
        nsfw: false,
        created_utc: isoNow() - 3600,
      },
    })
  if (p === `/live/${LIVE_EVENT_ID}`) return send(response, 200, liveUpdates(q))
  // One community's search: its own posts, or the front page's. `nothing` finds none.
  if ((match = /^\/r\/([^/]+)\/search$/.exec(p))) {
    const name = match[1]!.toLowerCase()
    if (name === 'privatefern') return send(response, 403, { reason: 'private' })
    if (q.get('restrict_sr') !== 'on') return send(response, 400, { message: 'Not restricted' })
    const flair = /^flair_name:"(.*)"$/.exec(q.get('q') ?? '')?.[1]?.replace(/\\(.)/g, '$1')
    if (name === 'chipfern' && flair !== undefined)
      return send(
        response,
        200,
        page(
          CHIP_FEED.filter((link) => link.link_flair_text === flair),
          q,
        ),
      )
    const own = LINKS.filter((link) => String(link.subreddit).toLowerCase() === name)
    return send(response, 200, page(q.get('q') === 'nothing' ? [] : own.length ? own : LINKS, q))
  }
  if (p === '/search') {
    const types = (q.get('type') ?? '').split(',')
    if (types.includes('user'))
      return send(response, 200, listing('t2', [{ ...ACCOUNT, name: q.get('q') ?? 'someone' }]))
    // `paged` finds two pages of posts, so the results append.
    const found = [
      liveLink(),
      liveLink({
        id: 'e2estale',
        name: 't3_e2estale',
        title: 'Game Thread: Old',
        created_utc: isoNow() - 3 * 86_400,
      }),
    ]
    const posts = q.get('q') === 'paged' ? page(LINKS, q) : listing('t3', found)
    // Reddit answers communities and posts together with an array of two listings.
    if (types.includes('sr'))
      return send(response, 200, [
        listing(
          't5',
          SUBREDDITS.slice(0, 3).map((sr) => subreddit(String(sr.display_name))),
        ),
        posts,
      ])
    return send(response, 200, posts)
  }
  // Every account asked about has a picture.
  if (p === '/api/user_data_by_account_ids') {
    const ids = (q.get('ids') ?? '').split(',')
    return send(
      response,
      200,
      Object.fromEntries(
        ids.map((id) => [
          id,
          { profile_img: `https://styles.redditmedia.com/e2e-${id}.png`, profile_over_18: false },
        ]),
      ),
    )
  }
  // Things by fullname: posts, comments and communities. A post carries no `sr_detail` here,
  // as Reddit's doesn't, so a community's look comes from its own `t5`.
  if (p === '/api/info') {
    const wanted = new Set((q.get('id') ?? '').split(','))
    const posts: Json[] = [...state.frontPage, ...LINKS, liveLink(), ...state.posts]
    for (const post of state.posts)
      if ('infoReads' in post && wanted.has(String(post.name))) processMore(post)
    const things: Array<{ kind: string; data: Json }> = [
      ...posts.map((data) => ({ kind: 't3', data: { ...withViewerState(data), sr_detail: null } })),
      ...[...LINKS.flatMap(threadComments), ...liveComments()].map((data) => ({
        kind: 't1',
        data,
      })),
      ...posts.map((post) => ({
        kind: 't5',
        data: {
          ...subreddit(String(post.subreddit)),
          id: String(post.subreddit_id).slice(3),
          name: String(post.subreddit_id),
        },
      })),
    ]
    const children = things.filter((child) => wanted.delete(String(child.data.name)))
    return send(response, 200, {
      kind: 'Listing',
      data: { after: null, before: null, children },
    })
  }
  if ((match = /^\/api\/v1\/([^/]+)\/post_requirements$/.exec(p)))
    return send(response, 200, {
      is_flair_required: match[1] === 'flairfern',
      body_restriction_policy: 'none',
    })
  if ((match = /^\/r\/([^/]+)\/about\/rules$/.exec(p)))
    return send(response, 200, {
      rules: [{ short_name: 'Be kind', description_html: '<p>Always.</p>', kind: 'all' }],
    })
  if ((match = /^\/comments\/([a-z0-9]+)$/.exec(p))) {
    const link = [...state.frontPage, ...LINKS, ...CHIP_FEED, ...state.posts].find(
      (candidate) => candidate.id === match![1],
    )
    if (!link) return send(response, 404, { message: 'Not Found' })
    return send(response, 200, [
      listing('t3', [
        withViewerState(
          state.deleted.has(String(link.name))
            ? { ...link, author: '[deleted]', removed_by_category: 'deleted' }
            : link,
        ),
      ]),
      listing('t1', threadComments(link)),
    ])
  }
  if (p === '/api/morechildren') {
    const wanted = (q.get('children') ?? '').split(',')
    const things = moreReplies()
      .filter((reply) => wanted.includes(String(reply.id)))
      .map((data) => ({ kind: 't1', data }))
    return send(response, 200, { json: { errors: [], data: { things } } })
  }
  if (state.readDelayMs && (p === '/subreddits/mine/subscriber' || p === '/api/multi/mine'))
    await sleep(state.readDelayMs)
  if (p === '/subreddits/mine/subscriber') {
    const listed = state.listedSubscriptions ?? [...state.subscribed]
    const mine = listed.map((name) => subreddit(name))
    return send(response, 200, listing('t5', mine))
  }
  if (p === '/subreddits/search' && q.get('q') === 'paged') {
    // Two pages of communities with names of their own, so a later page can be told from the first.
    const all = Array.from({ length: PAGE * 2 }, (_, index) => ({
      ...subreddit(`paged${index}`),
      name: `t5_paged${index}`,
    }))
    const after = q.get('after')
    const start = after ? all.findIndex((item) => item.name === after) + 1 : 0
    const slice = all.slice(start, start + PAGE)
    const next = start + PAGE < all.length ? String(slice.at(-1)?.name) : null
    return send(response, 200, listing('t5', slice, next))
  }
  if (p === '/subreddits/search')
    return send(
      response,
      200,
      listing(
        't5',
        SUBREDDITS.map((sr) => subreddit(String(sr.display_name))),
      ),
    )
  if (p === '/users/search')
    return send(response, 200, listing('t2', [{ ...ACCOUNT, name: q.get('q') ?? 'someone' }]))
  if (p === '/api/multi/mine') return send(response, 200, [...state.multis.keys()].map(multiThing))
  if ((match = /^\/api\/multi\/user\/[^/]+\/m\/([^/]+)(?:\/r\/([^/]+))?$/.exec(p))) {
    const [, name, sr] = match as unknown as [string, string, string | undefined]
    if (sr) {
      const multi = state.multis.get(name)
      if (!multi) return send(response, 404, { reason: 'MULTI_NOT_FOUND' })
      multi.subreddits =
        method === 'DELETE'
          ? multi.subreddits.filter((entry) => entry.toLowerCase() !== sr.toLowerCase())
          : [...new Set([...multi.subreddits, sr])]
      return send(response, 200, method === 'DELETE' ? {} : { name: sr })
    }
    if (method === 'GET') {
      const thing = multiThing(name)
      return thing ? send(response, 200, thing) : send(response, 404, { reason: 'MULTI_NOT_FOUND' })
    }
    if (method === 'DELETE') {
      state.multis.delete(name)
      return send(response, 200, {})
    }
    if (method === 'POST' && state.multis.has(name)) {
      return send(response, 409, {
        reason: 'MULTI_EXISTS',
        explanation: 'That custom feed already exists.',
      })
    }
    const model = JSON.parse(String(form.model)) as {
      display_name: string
      description_md: string
      visibility: string
      subreddits: Array<{ name: string }>
    }
    state.multis.set(name, { ...model, subreddits: model.subreddits.map((entry) => entry.name) })
    return send(response, 200, multiThing(name))
  }
  if ((match = /^\/user\/[^/]+\/saved$/.exec(p))) {
    const kept = (item: Json) =>
      state.saved.has(String(item.name)) ||
      (item.saved && !state.saved.has(`-${String(item.name)}`))
    return send(response, 200, mixedPage(mixed(LINKS.filter(kept), ACTIVITY.filter(kept)), q))
  }
  if ((match = /^\/user\/(suspendedfern)\/about$/.exec(p)))
    return send(response, 200, { kind: 't2', data: { name: match[1], is_suspended: true } })
  if ((match = /^\/user\/([^/]+)\/about$/.exec(p)))
    return send(response, 200, { kind: 't2', data: { ...ACCOUNT, name: match[1] } })
  // An account that has posted nothing.
  if (/^\/user\/emptyfern\/(overview|submitted|comments)$/.test(p))
    return send(response, 200, page([], q))
  if (/^\/user\/privatefern\/(overview|submitted|comments)$/.test(p))
    return send(response, 403, { reason: 'private' })
  if ((match = /^\/user\/[^/]+\/(overview|submitted|comments)$/.exec(p)))
    return send(
      response,
      200,
      match[1] === 'submitted' ? page(LINKS, q) : mixedPage(mixed(LINKS, ACTIVITY), q),
    )

  // Writes
  if (p === '/api/vote') {
    state.votes.set(String(form.id), Number(form.dir))
    return send(response, 200, {})
  }
  if (p === '/api/save' || p === '/api/unsave') {
    const id = String(form.id)
    if (p === '/api/save') {
      state.saved.add(id)
      state.saved.delete(`-${id}`)
    } else {
      state.saved.delete(id)
      state.saved.add(`-${id}`)
    }
    return send(response, 200, {})
  }
  if (p === '/api/hide' || p === '/api/unhide' || p === '/api/follow_post') {
    return send(response, 200, {})
  }
  if (p === '/api/submit') {
    if (String(form.title).includes('refuse')) {
      return send(response, 200, {
        json: { errors: [['SUBMIT_VALIDATION_TITLE', 'that title is not allowed', 'title']] },
      })
    }
    // A picture or video is processed first, so Reddit names no post yet.
    if (form.kind === 'image' || form.kind === 'video') {
      return send(response, 200, { json: { errors: [], data: {} } })
    }
    const id = `post${state.posts.length + 1}`
    const sr = String(form.sr)
    const text = String(form.text ?? '')
    state.posts.push({
      ...LINKS[0]!,
      id,
      name: `t3_${id}`,
      title: String(form.title),
      author: VIEWER,
      subreddit: sr,
      subreddit_name_prefixed: `r/${sr}`,
      permalink: `/r/${sr}/comments/${id}/new_post/`,
      url: form.url ?? `https://www.reddit.com/r/${sr}/comments/${id}/new_post/`,
      is_self: form.kind === 'self',
      selftext: text,
      selftext_html: null,
      post_hint: undefined,
      preview: undefined,
      media: null,
      is_gallery: false,
      is_video: false,
      num_comments: 0,
      score: 1,
    })
    return send(response, 200, { json: { errors: [], data: { id, name: `t3_${id}` } } })
  }
  if (p === '/api/media/asset.json') {
    const id = `asset${state.writes.length}`
    return send(response, 200, {
      args: {
        action: `//localhost:${PORT}/s3`,
        fields: [{ name: 'key', value: `uploads/${id}` }],
      },
      asset: { asset_id: id },
    })
  }
  if (p === '/api/submit_gallery_post.json') {
    const sr = String(form.sr)
    if (String(form.title).includes('processing')) {
      const id = `post${state.posts.length + 1}`
      state.posts.push(processingGallery(id, sr, String(form.title)))
      return send(response, 200, {
        json: {
          errors: [],
          data: { url: `http://localhost:${PORT}/r/${sr}/comments/${id}/gallery/` },
        },
      })
    }
    return send(response, 200, {
      json: {
        errors: [],
        data: { url: `http://localhost:${PORT}/r/${sr}/comments/${String(LINKS[0]!.id)}/gallery/` },
      },
    })
  }
  if (p === '/api/report') return send(response, 200, { json: { errors: [] } })
  if (p === '/api/subscribe') {
    const name = String(form.sr_name).toLowerCase()
    if (form.action === 'sub') state.subscribed.add(name)
    else state.subscribed.delete(name)
    return send(response, 200, {})
  }
  if (p === '/api/comment') {
    const parent = String(form.thing_id)
    const link = parent.startsWith('t3_')
      ? parent
      : LINKS.find((candidate) => parent.startsWith(`t1_${String(candidate.id)}`))?.name
    const id = `new${Date.now().toString(36)}`
    const comment = {
      ...COMMENTS[0]!,
      id,
      name: `t1_${id}`,
      author: VIEWER,
      body: String(form.text),
      body_html: `<div class="md"><p>${String(form.text).replace(/[<&]/g, (c) => (c === '<' ? '&lt;' : '&amp;'))}</p></div>`,
      link_id: link,
      parent_id: parent,
      depth: 0,
      replies: '',
      likes: true,
      score: 1,
    }
    state.comments.set(String(link), [...(state.comments.get(String(link)) ?? []), comment])
    return send(response, 200, {
      json: { errors: [], data: { things: [{ kind: 't1', data: comment }] } },
    })
  }
  if (p === '/api/editusertext') return send(response, 200, { json: { errors: [] } })
  if (p === '/api/del') {
    state.deleted.add(String(form.id))
    return send(response, 200, {})
  }

  return send(response, 404, { message: `Mock Reddit has no ${method} ${p}` })
}

createServer((request, response) => {
  handle(request, response).catch((error: unknown) => {
    console.error('[mock-reddit]', error)
    send(response, 500, { message: String(error) })
  })
}).listen(PORT, () => {
  console.log(`[mock-reddit] listening on http://localhost:${PORT} as u/${VIEWER}`)
})
