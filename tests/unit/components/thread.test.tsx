import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { CommentNode, CommentView, ThreadView } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'
import { html, postView } from '@/tests/helpers/views'

const state = {
  thread: null as ThreadView | null,
  error: null as unknown,
  username: 'spez' as string | null,
  layout: 'full-bleed' as 'full-bleed' | 'grouped' | 'compact',
}
const getThread = vi.fn(async () => {
  if (state.error) throw state.error
  return state.thread!
})
vi.mock('@/lib/reddit/thread', () => ({ getThread }))
vi.mock('@/lib/auth/session', () => ({ getUsername: vi.fn(async () => state.username) }))
vi.mock('@/lib/settings', () => ({
  getSettings: vi.fn(async () => ({ theme: 'system', blurNsfw: true, layout: state.layout })),
}))
vi.mock('@/lib/request-time', () => ({ requestTime: vi.fn(async () => 1_700_003_600_000) }))
vi.mock('@/app/actions/things', () => ({ vote: vi.fn(), setSaved: vi.fn() }))
vi.mock('@/components/islands/copy-markdown', () => ({
  CopyMarkdown: ({ fullname, post }: { fullname: string; post: string | null }) => (
    <i data-copy={fullname} data-post={post ?? 'none'} />
  ),
}))
vi.mock('@/components/islands/translate-button', () => ({
  TranslateButton: ({ fullname, iconOnly }: { fullname: string; iconOnly?: boolean }) => (
    <i data-icon-only={iconOnly ? '' : undefined} data-translate-for={fullname} />
  ),
}))
vi.mock('@/app/actions/thread-live', () => ({ pollThreadLive: vi.fn() }))
vi.mock('@/components/islands/thread-summary', () => ({
  ThreadSummary: ({ commentCount, title }: { commentCount: number; title: string }) => (
    <i data-summary-count={commentCount} data-summary-title={title} />
  ),
}))
vi.mock('@/app/actions/comments', () => ({
  postComment: vi.fn(),
  editComment: vi.fn(),
  deleteCommentForm: vi.fn(),
}))
vi.mock('next/navigation', () => ({
  redirect: vi.fn(),
  notFound: vi.fn(),
  unstable_rethrow: vi.fn(),
}))

const { CommentTree, CommentTreeSkeleton } = await import('@/components/thread/comment-tree')
const { ThreadSection, ThreadSkeleton } = await import('@/components/thread/thread-section')
const postPage = await import('@/app/(app)/r/[subreddit]/comments/[id]/[[...rest]]/page')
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
    expect(out).toContain('<details class="details" open="">')
    expect(out).toContain('u/alice')
    expect(out).toContain('>1h</time>')
    expect(out).toContain('<p>Hello</p>')
    expect(out).toContain('aria-label="Upvote comment, score 42"')
    expect(out).toContain('<summary class="action">Reply</summary>')
    expect(out).not.toContain('Edit')
    expect(out).not.toContain('Delete')
    expect(out).toContain('href="/r/pics/comments/abc/a_post/c1"')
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
    for (const text of ['OP', 'Mod', 'Admin', 'Expert', 'edited', 'Pinned'])
      expect(out).toContain(text)
    expect(out).toContain('id="c-c2"')
  })

  it('offers edit and a delete confirm on your own comments', async () => {
    const out = await tree([node(commentView({ mine: true, bodyMarkdown: 'Hello' }))])
    expect(out).toContain('<summary class="action">Edit</summary>')
    expect(out).toContain('>Hello</textarea>')
    expect(out).toMatch(/popoverTarget="[^"]+" type="button">Delete<\/button>/)
    expect(out).toContain('Delete this comment? This can&#x27;t be undone.')
    expect(out).toContain('popoverTargetAction="hide"')
  })

  it('mutes deleted and removed comments but keeps their replies', async () => {
    const out = await tree([
      node(commentView({ author: null, body: null, removal: 'deleted' }), [
        node(commentView({ id: 'c2' })),
      ]),
      node(commentView({ id: 'c3', body: null, removal: 'removed' })),
    ])
    expect(out).toContain('[deleted]')
    expect(out).toContain('Deleted by its author.')
    expect(out).toContain('Removed.')
    expect(out).toContain('id="c-c2"')
    // Only the live reply (c2) can be answered.
    expect(out.match(/>Reply<\/summary>/g)).toHaveLength(1)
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
    expect(out).toMatch(/data-comment-author="" data-comment-depth="1"(?! data-comment-score)/)
    expect(out).toMatch(/<article (?![^>]*data-comment-depth)[^>]*id="c-c3"/)
    expect(out).toContain('data-reddit-html=""')
  })

  it('offers copy as Markdown with the post, unless the comment is gone', async () => {
    const live = await tree([node(commentView({ fullname: 't1_c9', postFullname: 't3_zzz' }))])
    expect(live).toContain('<i data-copy="t1_c9" data-post="t3_zzz"></i>')
    const gone = await tree([
      node(commentView({ body: null, removal: 'deleted' })),
      node(commentView({ id: 'c3', body: null, removal: 'removed' })),
      node(commentView({ id: 'c4', postFullname: null })),
    ])
    expect(gone).not.toContain('data-copy')
  })

  it('offers translation for comments with text, unless the comment is gone', async () => {
    const live = await tree([node(commentView({ fullname: 't1_c9' }))])
    expect(live).toContain('<i data-translate-for="t1_c9"></i>')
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
    expect(out).not.toContain('>Reply</summary>')
    expect(out).toMatch(/<button[^>]*disabled/)
  })

  it('links "load more" in place, anchored to the parent', async () => {
    const out = await tree([node(commentView(), [more({ count: 1, children: ['x'] })])])
    expect(out).toContain('href="/r/pics/comments/abc/a_post?more=m1#c-c1"')
    expect(out).toContain('Load <!-- -->1<!-- --> more <!-- -->reply')
    const top = await tree([more({ parentId: 't3_abc' })])
    expect(top).toContain('#comments"')
    expect(top).toContain('replies')
  })

  it('continues deep threads on their own page', async () => {
    const out = await tree([node(commentView(), [more({ count: 0, children: [] })])])
    expect(out).toContain('href="/r/pics/comments/abc/a_post/c1"')
    expect(out).toContain('Continue this thread →')
  })

  it('falls back to continuing the thread past the expansion cap, and skips it at the top level', async () => {
    const full = parseThreadQuery({
      more: Array.from({ length: 20 }, (_, i) => `m${i}x`).join(','),
    })
    expect(await tree([more({})], { query: full })).toContain('Continue this thread →')
    expect(await tree([more({ parentId: 't3_abc', count: 0, children: [] })])).toBe(
      '<ol class="tree" role="list"><li></li></ol>',
    )
  })

  it('highlights the focused comment', async () => {
    expect(await tree([node(commentView())], { focusCommentId: 'c1' })).toContain('data-focus=""')
  })

  it('has a skeleton', async () => {
    expect(await renderServer(<CommentTreeSkeleton />)).toContain('Loading comments…')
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
    expect(out).toMatch(/<a [^>]*href="\/r\/pics"[^>]*>← r\/pics<\/a>/)
    expect(out).toMatch(/<h1 [^>]*id="post-abc-title"/)
    expect(out).toContain('href="#comments"')
    expect(out).toContain('12 comments</h2>')
    expect(out).toContain('href="/r/pics/comments/abc/a_post?sort=qa"')
    expect(out).toContain('placeholder="Add a comment"')
    expect(out).toContain('id="c-c1"')
    expect(out).toContain('<i data-summary-count="1" data-summary-title="A post"></i>')
  })

  it('has a phone nav bar with the community and the "More" menu', async () => {
    const out = await section(['a_post'])
    expect(out).toMatch(/<nav [^>]*data-post-nav=""/)
    expect(out).toContain('aria-label="More"')
    expect(out).toContain('popoverTarget="more-menu"')
  })

  it('sorts comments from a menu, with segments for the main three', async () => {
    state.thread = { ...state.thread!, sort: 'qa' }
    const out = await section(['a_post'], { sort: 'qa' })
    expect(out).toContain('aria-label="Sort comments, Q&amp;A"')
    const menu = out.slice(out.indexOf('popover="auto"'))
    for (const sort of ['top', 'new', 'controversial', 'old']) {
      expect(menu).toContain(`href="/r/pics/comments/abc/a_post?sort=${sort}"`)
    }
    expect(out.match(/data-primary=""/g)).toHaveLength(3)
  })

  it('marks the composer to pin on phones', async () => {
    expect(await section(['a_post'])).toContain('class="root pinned"')
  })

  it('flags the composer wrapper so the shell can swap the tab bar', async () => {
    expect(await section(['a_post'])).toContain('data-pinned-composer=""')
  })

  it('puts the composer before the comments, and after them in Grouped', async () => {
    const at = (out: string) => [out.indexOf('Add a comment'), out.indexOf('id="c-c1"')]
    const [composer, comment] = at(await section(['a_post']))
    expect(composer).toBeLessThan(comment!)
    state.layout = 'grouped'
    try {
      const [pinned, first] = at(await section(['a_post']))
      expect(pinned).toBeGreaterThan(first!)
    } finally {
      state.layout = 'full-bleed'
    }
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
    // In the tabs and in the menu, only New is current, and it is the one link without a sort.
    const tabs = out.slice(
      out.indexOf('aria-label="Sort comments"'),
      out.indexOf('</nav>', out.indexOf('aria-label="Sort comments"')),
    )
    const menu = out.slice(
      out.indexOf('popover="auto"'),
      out.indexOf('</ul>', out.indexOf('popover="auto"')),
    )
    for (const list of [tabs, menu]) {
      expect(list.match(/aria-current="page"/g)).toHaveLength(1)
      const current = list.match(/<a [^>]*aria-current="page"[^>]*>/)![0]
      expect(current).toContain('href="/r/pics/comments/abc/a_post"')
    }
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
    [{ archived: false, locked: true }, 'Comments are locked.'],
  ])('explains read-only threads and hides the composer (%o)', async (flags, text) => {
    state.thread = {
      post: postView({ flags: { nsfw: false, spoiler: false, stickied: false, ...flags } }),
      sort: 'confidence',
      comments: [],
      focusCommentId: null,
    }
    const out = await section()
    expect(out).toContain(text)
    expect(out).not.toContain('Add a comment')
    expect(out).toContain('No comments yet.')
  })

  it('hides the composer without a session, and shows forbidden threads', async () => {
    state.username = null
    expect(await section()).not.toContain('Add a comment')
    state.error = new errors.RedditForbiddenError('private')
    expect(await section()).toContain('This community is private')
  })

  it('has a skeleton', async () => {
    const skeleton = await renderServer(<ThreadSkeleton />)
    expect(skeleton).toContain('Loading comments…')
    expect(skeleton).toContain('data-post-nav=""')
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
