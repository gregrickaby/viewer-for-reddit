import { beforeEach, describe, expect, it, vi } from 'vitest'

import { sanitizeRedditHtml } from '@/lib/reddit/sanitize'
import type { CommentNode, CommentView, PostView, ThreadView } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'
import { html, postView } from '@/tests/helpers/views'

const state = {
  thread: null as ThreadView | null,
  error: null as unknown,
  username: 'spez' as string | null,
}
const getThread = vi.fn(async () => {
  if (state.error) throw state.error
  return state.thread!
})
vi.mock('@/lib/reddit/thread', () => ({ getThread }))
vi.mock('@/lib/auth/session', () => ({ getUsername: vi.fn(async () => state.username) }))
vi.mock('@/lib/settings', () => ({
  getSettings: vi.fn(async () => ({ theme: 'system', blurNsfw: true })),
}))
vi.mock('@/lib/request-time', () => ({ requestTime: vi.fn(async () => 1_700_003_600_000) }))
vi.mock('@/app/actions/things', () => ({ vote: vi.fn(), setSaved: vi.fn() }))
vi.mock('@/components/islands/translate-button', () => ({
  TranslateButton: ({ fullname, iconOnly }: { fullname: string; iconOnly?: boolean }) => (
    <i data-icon-only={iconOnly ? '' : undefined} data-translate-for={fullname} />
  ),
}))
vi.mock('@/app/actions/thread-live', () => ({ pollThreadLive: vi.fn(), pollPostMedia: vi.fn() }))
vi.mock('@/components/islands/thread-summary', () => ({
  ThreadSummary: ({ commentCount, title }: { commentCount: number; title: string }) => (
    <i data-summary-count={commentCount} data-summary-title={title} />
  ),
}))
vi.mock('@/app/actions/comments', () => ({
  postComment: vi.fn(),
  editComment: vi.fn(),
  deleteThing: vi.fn(),
  deleteCommentForm: vi.fn(),
}))
vi.mock('next/navigation', () => ({
  redirect: vi.fn(),
  notFound: vi.fn(),
  unstable_rethrow: vi.fn(),
  usePathname: () => '/r/pics/comments/abc/a_great_post',
  useRouter: () => ({ refresh: vi.fn() }),
}))

const { CommentTree } = await import('@/components/thread/comment-tree')
const { ThreadSection, ThreadSkeleton } = await import('@/components/thread/thread-section')
const postPage = await import('@/app/(app)/r/[subreddit]/comments/[id]/[[...rest]]/page')
const postOverPage =
  await import('@/app/(app)/@post/(.)r/[subreddit]/comments/[id]/[[...rest]]/page')
const { default: NoPost } = await import('@/app/(app)/@post/default')
const errors = await import('@/lib/reddit/errors')
const { parseThreadQuery } = await import('@/lib/url-state')

function commentView(overrides: Partial<CommentView> = {}): CommentView {
  return {
    id: 'c1',
    fullname: 't1_c1',
    postFullname: 't3_abc',
    author: 'alice',
    body: html('<p>Hello</p>'),
    createdUtc: 1_700_000_000,
    editedUtc: null,
    score: 42,
    scoreHidden: false,
    likes: 0,
    saved: false,
    flags: {
      stickied: false,
      locked: false,
      archived: false,
      isSubmitter: false,
      collapsed: false,
    },
    distinguished: null,
    removal: null,
    flair: null,
    permalink: '/r/pics/comments/abc/a_post/c1',
    depth: 0,
    context: null,
    mine: false,
    bodyMarkdown: null,
    ...overrides,
  }
}
const node = (comment: CommentView, replies: CommentNode[] = []): CommentNode => ({
  kind: 'comment',
  comment,
  replies,
})
const more = (overrides: Partial<Extract<CommentNode, { kind: 'more' }>>): CommentNode => ({
  kind: 'more',
  id: 'm1',
  parentId: 't1_c1',
  depth: 1,
  count: 3,
  children: ['x', 'y', 'z'],
  ...overrides,
})

const ctx = {
  postPath: '/r/pics/comments/abc/a_post',
  threadBase: '/r/pics/comments/abc/a_post',
  query: parseThreadQuery({}),
  now: 1_700_003_600_000,
  me: 'spez',
  readOnly: false,
  focusCommentId: null as string | null,
}
const tree = (nodes: CommentNode[], overrides: Partial<typeof ctx> = {}) =>
  renderServer(<CommentTree ctx={{ ...ctx, ...overrides }} nodes={nodes} />)

beforeEach(() => {
  getThread.mockClear()
  state.thread = {
    post: postView(),
    sort: 'confidence',
    comments: [node(commentView())],
    focusCommentId: null,
  }
  state.error = null
  state.username = 'spez'
})

describe('CommentTree', () => {
  it('renders a collapsible comment with its actions', async () => {
    const out = await tree([node(commentView())])
    expect(out).toMatch(/<article [^>]*id="c-c1"/)
    expect(out).toContain('>alice</span>')
    expect(out).toContain('>1 hr. ago</time>')
    expect(out).toContain('<p>Hello</p>')
    expect(out).toContain('aria-label="Upvote comment, score 42"')
    expect(out).toContain('<span>Reply</span></summary>')
    expect(out).not.toContain('Edit comment')
    expect(out).not.toContain('Delete comment')
    expect(out).toContain('href="/r/pics/comments/abc/a_post/c1"')
  })

  it('posts each reply form to its own comment without script', async () => {
    const out = await tree([
      node(commentView(), [node(commentView({ id: 'c2', fullname: 't1_c2' }))]),
    ])
    const forms = (out.match(/<form[\s\S]*?<\/form>/g) ?? []).filter((form) =>
      form.includes('name="parent"'),
    )
    expect(forms.map((form) => /name="parent" value="([^"]+)"/.exec(form)?.[1])).toEqual([
      't1_c1',
      't1_c2',
    ])
    for (const form of forms) expect(form).toContain('type="submit"')
  })

  it('keeps spoilers, code blocks and tables out of the fold control', async () => {
    const body = sanitizeRedditHtml(
      '<p><span class="md-spoiler-text">x</span></p><pre>code</pre><table><tr><th>a</th></tr></table>',
    )!
    const out = await tree([node(commentView({ body }), [node(commentView({ id: 'c2' }))])])
    const folds = out.indexOf('<details')
    const summaryEnd = out.indexOf('</summary>', folds)
    expect(folds).toBeGreaterThan(-1)
    expect(summaryEnd).toBeGreaterThan(folds)
    expect(out.slice(folds, summaryEnd)).not.toMatch(/data-spoiler|<pre|data-table-scroll/)
    for (const target of ['<label data-spoiler', '<pre', '<div data-table-scroll']) {
      expect(out.indexOf(target), target).toBeGreaterThan(summaryEnd)
    }
  })

  it('shows badges, edits, collapse state, and nested replies', async () => {
    const out = await tree([
      node(
        commentView({
          flags: {
            stickied: true,
            locked: false,
            archived: false,
            isSubmitter: true,
            collapsed: true,
          },
          distinguished: 'moderator',
          flair: {
            text: 'Expert',
            parts: [{ kind: 'text', text: 'Expert' }],
            backgroundColor: null,
            textColor: 'dark',
          },
          editedUtc: 1_700_000_100,
        }),
        [node(commentView({ id: 'c2', fullname: 't1_c2', distinguished: 'admin' }))],
      ),
    ])
    expect(out).toContain('<details class="details">')
    for (const text of ['OP', 'MOD', 'ADMIN', 'Expert', 'edited', 'Stickied comment'])
      expect(out).toContain(text)
    expect(out).toContain('id="c-c2"')
  })

  it('offers edit and a delete confirm on your own comments', async () => {
    const out = await tree([node(commentView({ mine: true, bodyMarkdown: 'Hello' }))])
    expect(out).toContain('Edit comment')
    expect(out).toContain('id="edit-c1"')
    expect(out).toContain('>Hello</textarea>')
    expect(out).toContain('Delete comment')
    expect(out).toContain('name="thing"')
    expect(out).toContain('value="t1_c1"')
  })

  it('still offers delete when the permalink has no post id to poll for', async () => {
    const out = await tree([node(commentView({ mine: true, permalink: '/odd' }))])
    expect(out).toContain('Delete')
  })

  it('offers delete without JavaScript on your own comment in a locked thread', async () => {
    const out = await tree([node(commentView({ mine: true, bodyMarkdown: null }))], {
      readOnly: true,
    })
    expect(out).toMatch(/<noscript><button[^>]*popoverTarget="delete-c1"[^>]*>Delete<\/button>/)
    expect(out).not.toContain('id="edit-c1"')
  })

  it('mutes deleted and removed comments but keeps their replies', async () => {
    const out = await tree([
      node(commentView({ author: null, body: null, removal: 'deleted' }), [
        node(commentView({ id: 'c2' })),
      ]),
      node(commentView({ id: 'c3', body: null, removal: 'removed' })),
    ])
    expect(out).toContain('[deleted]')
    expect(out).toContain('Comment deleted by user')
    expect(out).toContain('Comment removed')
    expect(out).toContain('id="c-c2"')
    // Only the live reply (c2) can be answered.
    expect(out.match(/<span>Reply<\/span><\/summary>/g)).toHaveLength(1)
  })

  it('marks readable comments for the thread summary, leaving removed ones and hidden scores out', async () => {
    const out = await tree([
      node(commentView({ depth: 0 }), [
        node(commentView({ id: 'c2', author: null, depth: 1, scoreHidden: true })),
      ]),
      node(commentView({ id: 'c3', body: null, removal: 'removed' })),
    ])
    expect(out).toMatch(
      /<article [^>]*data-comment-author="alice" data-comment-depth="0" data-comment-score="42"/,
    )
    // The design comment marks a deleted author's article without an author and a hidden score as `hidden`.
    expect(out).toMatch(/<article [^>]*data-comment-depth="1" data-comment-score="hidden"/)
    expect(out).toMatch(
      /<article [^>]*data-comment-depth="0" data-comment-score="42"[^>]*id="c-c3"/,
    )
    expect(out).toContain('data-reddit-html=""')
  })

  it('offers copy as Markdown with the post, unless the comment is gone', async () => {
    const live = await tree([node(commentView({ fullname: 't1_c9', postFullname: 't3_zzz' }))])
    expect(live).toContain('Copy as Markdown')
    const gone = await tree([
      node(commentView({ body: null, removal: 'deleted' })),
      node(commentView({ id: 'c3', body: null, removal: 'removed' })),
      node(commentView({ id: 'c4', postFullname: null })),
    ])
    expect(gone).not.toContain('Copy as Markdown')
  })

  it('offers translation for comments with text, unless the comment is gone', async () => {
    const live = await tree([node(commentView({ fullname: 't1_c9' }))])
    expect(live).toMatch(/<div [^>]*data-translate=""><p>Hello<\/p>/)
    const gone = await tree([
      node(commentView({ body: null, removal: 'deleted' })),
      node(commentView({ id: 'c3', body: null, removal: 'removed' })),
      node(commentView({ id: 'c4', body: null })),
    ])
    expect(gone).not.toContain('data-translate')
  })

  it('disables voting and replies on read-only threads', async () => {
    const out = await tree([node(commentView())], { readOnly: true })
    expect(out).not.toContain('<span>Reply</span></summary>')
    expect(out).toMatch(/<button[^>]*disabled/)
  })

  it('links "load more" in place, anchored to the parent', async () => {
    const out = await tree([node(commentView(), [more({ count: 1, children: ['x'] })])])
    expect(out).toContain('href="/r/pics/comments/abc/a_post?more=m1#c-c1"')
    expect(out).toContain('1 more reply')
    const top = await tree([more({ parentId: 't3_abc' })])
    expect(top).toContain('#comments"')
    expect(top).toContain('3 more replies')
  })

  it('links a leftover that is already expanded to an address that loads further', async () => {
    const out = await tree([more({ parentId: 't3_abc' })], {
      query: parseThreadQuery({ more: 'm1' }),
    })
    expect(out).toContain('href="/r/pics/comments/abc/a_post?more=m1.2#comments"')
  })

  it('keeps the thread-level more link past the cap, closing the oldest expansion', async () => {
    const full = parseThreadQuery({
      more: Array.from({ length: 20 }, (_, i) => `m${i}x`).join(','),
    })
    const out = await tree([more({ parentId: 't3_abc' })], { query: full })
    expect(out).toContain('3 more replies')
    expect(out).toContain('m19x%2Cm1#comments"')
    expect(out).not.toContain('m0x%2C')
  })

  it('opens on Reddit what no further click here can load', async () => {
    const top = await tree([more({ parentId: 't3_abc', spent: true })])
    expect(top).toContain('href="https://www.reddit.com/r/pics/comments/abc/a_post"')
    expect(top).toContain('Open on Reddit')
    const under = await tree([node(commentView(), [more({ spent: true })])])
    expect(under).toContain('href="https://www.reddit.com/r/pics/comments/abc/a_post/c1"')
  })

  it('keeps the link for a list that a reload could still load', async () => {
    const out = await tree([more({ parentId: 't3_abc' })], {
      query: parseThreadQuery({ more: 'm1.4' }),
    })
    expect(out).toContain('?more=m1.4#comments"')
    expect(out).not.toContain('Open on Reddit')
  })

  it('lists what a nested list sits under just before it', async () => {
    const out = await tree([node(commentView(), [more({ id: 'n', under: ['a'] })])], {
      query: parseThreadQuery({ more: 'a,b.3' }),
    })
    expect(out).toContain('?more=b.3%2Ca%2Cn#c-c1"')
  })

  it('continues deep threads on their own page', async () => {
    const out = await tree([node(commentView(), [more({ count: 0, children: [] })])])
    expect(out).toContain('href="/r/pics/comments/abc/a_post/c1"')
    expect(out).toContain('Continue this thread')
  })

  it('falls back to continuing the thread past the expansion cap, and skips it at the top level', async () => {
    const full = parseThreadQuery({
      more: Array.from({ length: 20 }, (_, i) => `m${i}x`).join(','),
    })
    expect(await tree([more({})], { query: full })).toContain('Continue this thread')
    expect(await tree([more({ parentId: 't3_abc', count: 0, children: [] })])).not.toContain(
      'data-comment-more',
    )
  })

  it('highlights the focused comment', async () => {
    expect(await tree([node(commentView())], { focusCommentId: 'c1' })).toContain('data-focus=""')
  })
})

describe('ThreadSection', () => {
  const section = (rest?: string[], search: Record<string, string> = {}) =>
    renderServer(
      <ThreadSection
        params={Promise.resolve({ subreddit: 'pics', id: 'abc', rest })}
        searchParams={Promise.resolve(search)}
      />,
    )

  it('renders the post, sorts, a composer, and the tree', async () => {
    const out = await section(['a_post'])
    expect(getThread).toHaveBeenLastCalledWith({
      id: 'abc',
      query: { sort: null, more: [] },
      focusCommentId: null,
    })
    expect(out).toMatch(
      /<a [^>]*href="\/r\/pics"[^>]*aria-label="Back to r\/pics"|<a [^>]*aria-label="Back to r\/pics"[^>]*href="\/r\/pics"/,
    )
    expect(out).toMatch(/<h1 [^>]*id="post-title-abc"/)
    expect(out).toContain('aria-label="12 comments"')
    expect(out).toContain('12 comments</h2>')
    expect(out).toContain('href="/r/pics/comments/abc/a_post?sort=qa"')
    expect(out).toContain('placeholder="What are your thoughts?"')
    expect(out).toContain('id="c-c1"')
    expect(out).toContain('<i data-summary-count="1" data-summary-title="A post"></i>')
  })

  it('puts the composer first, then the sort row with the summary in it, then the comments', async () => {
    const out = await section(['a_post'])
    const order = [
      'placeholder="What are your thoughts?"',
      'id="comment-sort-abc"',
      'data-summary-count',
      'id="c-c1"',
    ].map((part) => out.indexOf(part))
    expect(order).not.toContain(-1)
    expect(order).toEqual(order.toSorted((a, b) => a - b))
  })

  const image = {
    blurred: null,
    src: 'https://i.redd.it/original.jpg',
    srcSet: undefined,
    width: 640,
    height: 480,
  }

  it.each([
    ['text', { body: html('<p>Original words</p>') }, />Original words</g],
    ['image', { media: { type: 'image' as const, image } }, /<img[^>]* alt="A post"/g],
  ] as [string, Partial<PostView>, RegExp][])(
    'draws what a crossposted %s post borrows once, under its credit',
    async (_, borrowed, one) => {
      state.thread = {
        ...state.thread!,
        post: postView({
          ...borrowed,
          crosspostFrom: {
            subreddit: 'aww',
            author: 'someone',
            permalink: '/r/aww/comments/zzz/the_original',
            title: 'The original',
            createdUtc: 1_700_000_000,
            score: 7,
            hideScore: false,
            numComments: 2,
          },
        }),
      }
      const out = await section(['a_post'])

      expect(out.match(/aria-label="Original post"/g)).toHaveLength(1)
      expect(out.match(one)).toHaveLength(1)
    },
  )

  it('keeps an empty place for a body a watched post may gain', async () => {
    state.thread = {
      ...state.thread!,
      sort: 'new',
      post: postView({ body: null, createdUtc: 1_700_003_000 }),
    }
    const watched = await section()
    expect(watched).toMatch(/<div class="[^"]*postBody[^"]*"><\/div>/)

    state.thread = { ...state.thread, sort: 'top' }
    expect(await section()).not.toContain('postBody')
  })

  describe('watching for new comments', () => {
    const WATCHING = 'Watching for new comments'
    const asNew = (overrides: Partial<ThreadView> = {}) => {
      state.thread = { ...state.thread!, sort: 'new', ...overrides }
    }

    it('starts on a recent thread in new order', async () => {
      asNew()
      expect(await section(['a_post'], { sort: 'new' })).toContain(WATCHING)
    })

    it('starts when the thread suggests new and the URL names no sort', async () => {
      asNew({ post: postView({ suggestedSort: 'new' }) })
      expect(await section(['a_post'])).toContain(WATCHING)
    })

    it.each([
      ['another sort', {}],
      [
        'a thread older than two days',
        { post: postView({ createdUtc: 1_700_000_000 - 3 * 86_400 }) },
      ],
    ])('stays off for %s', async (name, overrides) => {
      asNew(overrides)
      if (name === 'another sort') state.thread = { ...state.thread!, sort: 'top' }
      expect(await section(['a_post'], { sort: 'top' })).not.toContain(WATCHING)
    })

    it('stays off for a locked thread and for a single comment thread', async () => {
      asNew({
        post: postView({
          flags: { nsfw: false, spoiler: false, stickied: false, archived: false, locked: true },
        }),
      })
      expect(await section(['a_post'], { sort: 'new' })).not.toContain(WATCHING)
      asNew({ focusCommentId: 'c1' })
      expect(await section(['a_post', 'c1'], { sort: 'new' })).not.toContain(WATCHING)
    })
  })

  it('opens on the sort the thread suggests, and links Best explicitly', async () => {
    state.thread = { ...state.thread!, sort: 'new', post: postView({ suggestedSort: 'new' }) }
    const out = await section(['a_post'])
    // Only New is current, and it is the one link without a sort in it.
    const sortPanel = out.slice(out.indexOf('id="comment-sort-abc"'))
    expect(sortPanel.match(/aria-current="true"/g)).toHaveLength(1)
    const current = sortPanel.match(/<a [^>]*aria-current="true"[^>]*>/)![0]
    expect(current).toContain('href="/r/pics/comments/abc/a_post"')
    expect(out).toContain('href="/r/pics/comments/abc/a_post?sort=confidence"')
    expect(out).toContain('href="/r/pics/comments/abc/a_post"')
  })

  it('shows the single-thread banner and passes the focus id', async () => {
    state.thread = { ...state.thread!, focusCommentId: 'c1' }
    const out = await section(['a_post', 'c1'], { sort: 'new' })
    expect(getThread).toHaveBeenLastCalledWith(expect.objectContaining({ focusCommentId: 'c1' }))
    expect(out).toContain('You&#x27;re viewing a single comment thread.')
    expect(out).toContain('href="/r/pics/comments/abc/a_post/c1?sort=top"')
  })

  it.each([
    [{ archived: true, locked: false }, 'This thread is archived.'],
    [{ archived: false, locked: true }, 'Locked post. New comments cannot be posted.'],
  ])('explains read-only threads and hides the composer (%o)', async (flags, text) => {
    state.thread = {
      post: postView({ flags: { nsfw: false, spoiler: false, stickied: false, ...flags } }),
      sort: 'confidence',
      comments: [],
      focusCommentId: null,
    }
    const out = await section()
    expect(out).toContain(text)
    expect(out).not.toContain('What are your thoughts?')
    expect(out).toContain('No comments yet.')
  })

  it('hides the composer without a session, and shows forbidden threads', async () => {
    state.username = null
    expect(await section()).not.toContain('What are your thoughts?')
    state.error = new errors.RedditForbiddenError('private')
    expect(await section()).toContain('This community is private')
  })

  it('has a skeleton', async () => {
    expect(await renderServer(<ThreadSkeleton />)).toContain('Loading comments…')
  })
})

describe('post page', () => {
  it('titles itself from the slug and renders the thread', async () => {
    const params = Promise.resolve({ subreddit: 'pics', id: 'abc', rest: ['a_great_post'] })
    const searchParams = Promise.resolve({})
    expect(await postPage.generateMetadata({ params, searchParams })).toEqual({
      title: 'a great post · r/pics',
    })
    expect(
      await postPage.generateMetadata({
        params: Promise.resolve({ subreddit: 'pics', id: 'abc' }),
        searchParams,
      }),
    ).toEqual({ title: 'r/pics' })
    expect(
      await renderServer(<postPage.default params={params} searchParams={searchParams} />),
    ).toContain('id="comments"')
  })
})

describe('post opened over the page', () => {
  it('renders the same thread in the stack, with the same title', async () => {
    const params = Promise.resolve({ subreddit: 'pics', id: 'abc', rest: ['a_great_post'] })
    const searchParams = Promise.resolve({})
    expect(postOverPage.generateMetadata).toBe(postPage.generateMetadata)
    const out = await renderServer(
      <postOverPage.default params={params} searchParams={searchParams} />,
    )
    expect(out).toContain('data-post-stack')
    expect(out).toContain('id="comments"')
  })

  it('leaves the slot empty when no post is open', () => {
    expect(NoPost()).toBeNull()
  })
})

describe('comment search', () => {
  const section = async (search: Record<string, string>, rest?: string[]) =>
    renderServer(
      <ThreadSection
        params={Promise.resolve({ subreddit: 'pics', id: 'abc', rest })}
        searchParams={Promise.resolve(search)}
      />,
    )
  const thread = () => {
    state.thread!.comments = [
      node(commentView({ body: html('<p>Nothing here</p>') }), [
        node(commentView({ id: 'c2', fullname: 't1_c2', body: html('<p>A fern</p>') })),
      ]),
      more({ parentId: 't3_abc' }),
    ]
  }
  const permalink = () => state.thread!.post.permalink

  it('offers a GET form on the post, keeping the sort', async () => {
    const out = await section({ sort: 'top' })
    expect(out).toContain(`action="${permalink()}#comments"`)
    expect(out).toMatch(/<input [^>]*name="q"/)
    state.thread!.sort = 'top'
    expect(await section({ sort: 'top' })).toMatch(/<input [^>]*name="sort"[^>]*value="top"/)
  })

  it('shows only the matches, saying how many comments it searched', async () => {
    thread()
    const out = await section({ q: 'fern' })
    expect(out).toContain('id="c-c2"')
    expect(out).not.toContain('id="c-c1"')
    expect(out).not.toContain('3 more replies')
    expect(out).not.toContain('data-summary-count')
    expect(out).toContain('1 comment matches')
    expect(out).toContain('Searched the 2 comments loaded here')
    expect(out).toContain('View in thread')
    expect(getThread).toHaveBeenCalledOnce()
  })

  it('links back to all comments, in the same sort', async () => {
    thread()
    state.thread!.sort = 'top'
    const out = await section({ q: 'fern', sort: 'top' })
    expect(out).toContain(`href="${permalink()}?sort=top#comments"`)
    expect(out).toContain('Show all comments')
    expect(out).toContain('q=fern&amp;sort=new')
  })

  // Next's server sends nothing for a navigation from a query to a bare address, and the router
  // asks a second time (`e2e/post-page.spec.ts` counts the requests).
  it('keeps a query on the links that leave a search or a sort', async () => {
    thread()
    const found = await section({ q: 'fern' })
    expect(found).toContain(`href="${permalink()}?sort=confidence#comments"`)
    expect(found).not.toContain(`href="${permalink()}#comments"`)

    state.thread!.sort = 'top'
    const sorted = await section({ sort: 'top' })
    expect(sorted).toContain(`href="${permalink()}?sort=confidence"`)
  })

  it('says when no comment matches', async () => {
    thread()
    const out = await section({ q: 'cactus' })
    expect(out).toContain('No comments match &quot;cactus&quot;')
    expect(out).toContain('Searched the 2 comments loaded here')
  })
})

describe('a post Reddit is still processing', () => {
  const page = async (createdUtc: number) => {
    state.thread = {
      post: postView({
        createdUtc,
        media: {
          type: 'link',
          url: 'https://v.redd.it/abc',
          domain: 'v.redd.it',
          thumbnail: null,
        },
        processing: 'video',
      }),
      sort: 'confidence',
      comments: [],
      focusCommentId: null,
    }
    return renderServer(
      await ThreadSection({
        params: Promise.resolve({ subreddit: 'pics', id: 'abc' }),
        searchParams: Promise.resolve({}),
      }),
    )
  }

  it('says so under a young post, and keeps the address for a reader without script', async () => {
    const markup = await page(1_700_003_500)
    expect(markup).toContain('Reddit is processing the video.')
    expect(markup).toContain('data-replaces-link')
    expect(markup).toContain('href="https://v.redd.it/abc"')
  })

  it('shows the link alone once the post is 10 minutes old', async () => {
    const markup = await page(1_700_003_000)
    expect(markup).not.toContain('Reddit is processing')
    expect(markup).toContain('href="https://v.redd.it/abc"')
  })
})
