// Not tested here: light and dark themes at three widths, and swipe back. Those are checked in the browser.

import type { ComponentProps } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { CommentNode, CommentView, PostView, ThreadView } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'
import { html, imageSet, postView } from '@/tests/helpers/views'

interface RecordedLink {
  href: string
  prefetch?: boolean
}

type NextLinkProps = Omit<ComponentProps<'a'>, 'href'> & {
  href: string
  prefetch?: boolean
  transitionTypes?: string[]
  interestfor?: string
  scroll?: boolean
}

const visitedLinks: RecordedLink[] = []

vi.mock('next/link', () => ({
  default: (props: NextLinkProps) => {
    const {
      children,
      href,
      interestfor: _interestfor,
      prefetch,
      scroll: _scroll,
      transitionTypes: _transitionTypes,
      ...rest
    } = props
    visitedLinks.push({ href, prefetch })
    return (
      <a href={href} {...rest}>
        {children}
      </a>
    )
  },
  useLinkStatus: () => ({ pending: false }),
}))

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
  usePathname: () => '/r/pics/comments/abc/a_great_post',
}))

const { default: PostPage } =
  await import('@/app/(app)/r/[subreddit]/comments/[id]/[[...rest]]/page')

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

const more = (overrides: Partial<Extract<CommentNode, { kind: 'more' }>> = {}): CommentNode => ({
  kind: 'more',
  id: 'm1',
  parentId: 't1_c1',
  depth: 1,
  count: 3,
  children: ['x', 'y', 'z'],
  ...overrides,
})

const renderPostPage = (rest: string[] = ['a_post'], search: Record<string, string> = {}) =>
  renderServer(
    <PostPage
      params={Promise.resolve({ subreddit: 'pics', id: 'abc', rest })}
      searchParams={Promise.resolve(search)}
    />,
  )

const articleTag = (out: string, id: string) =>
  out.match(new RegExp(`<article [^>]*id="${id}"[^>]*>`))?.[0] ?? ''

const postTypeFixtures: [kind: string, post: PostView, marker: string | RegExp][] = [
  ['text', postView({ body: html('<p>Self text</p>') }), 'Self text'],
  [
    'link',
    postView({
      media: {
        type: 'link',
        url: 'https://example.com/story',
        domain: 'example.com',
        thumbnail: imageSet(),
      },
    }),
    'https://example.com/story',
  ],
  ['image', postView({ media: { type: 'image', image: imageSet() } }), 'data-nimg='],
  [
    'gallery',
    postView({
      media: {
        type: 'gallery',
        items: [
          {
            media: { type: 'image', image: imageSet() },
            caption: 'First',
            outboundUrl: null,
          },
        ],
      },
    }),
    'First',
  ],
  [
    'GIF',
    postView({
      media: {
        type: 'animated',
        loop: null,
        gif: imageSet({ src: 'https://i.redd.it/a.gif' }),
        poster: imageSet(),
      },
    }),
    'aria-label="Play GIF"',
  ],
  [
    'video',
    postView({
      media: {
        type: 'video',
        video: {
          hls: 'https://v.redd.it/a/HLSPlaylist.m3u8',
          mp4Fallback: 'https://v.redd.it/a/DASH_720.mp4',
          width: 1280,
          height: 720,
          durationSec: 30,
        },
        poster: imageSet(),
      },
    }),
    /<div (?=[^>]*aria-label="A post")(?=[^>]*role="group")/,
  ],
  [
    'embed',
    postView({
      media: {
        type: 'embed',
        embed: {
          provider: 'youtube',
          title: 'A video',
          iframeSrc: 'https://www.youtube.com/embed/abc',
          aspectRatio: 16 / 9,
          height: null,
          allow: 'autoplay; picture-in-picture',
          sandbox: 'allow-scripts',
          originalUrl: 'https://www.youtube.com/watch?v=abc',
        },
        poster: imageSet(),
      },
    }),
    'Play video: A post',
  ],
  [
    'crosspost',
    postView({
      crosspostFrom: {
        subreddit: 'aww',
        author: 'someone',
        permalink: '/r/aww/comments/zzz/the_original',
        title: 'The original',
        createdUtc: 1_700_000_000,
        score: 101,
        hideScore: false,
        numComments: 3,
      },
    }),
    'aria-label="Original post"',
  ],
  [
    'NSFW',
    postView({
      flags: { nsfw: true, spoiler: false, stickied: false, locked: false, archived: false },
      media: { type: 'image', image: imageSet() },
    }),
    'View NSFW content',
  ],
  [
    'spoiler',
    postView({
      flags: { nsfw: false, spoiler: true, stickied: false, locked: false, archived: false },
      body: html('<p>Hidden</p>'),
    }),
    'View spoiler',
  ],
  [
    'locked',
    postView({
      flags: { nsfw: false, spoiler: false, stickied: false, locked: true, archived: false },
    }),
    'aria-label="Locked post"',
  ],
  [
    'archived',
    postView({
      flags: { nsfw: false, spoiler: false, stickied: false, locked: false, archived: true },
    }),
    'aria-label="Archived post"',
  ],
  ['removed', postView({ removal: 'removed' }), 'Post removed'],
]

beforeEach(() => {
  state.thread = {
    post: postView(),
    sort: 'confidence',
    comments: [node(commentView())],
    focusCommentId: null,
  }
  state.error = null
  state.username = 'spez'
  visitedLinks.length = 0
})

describe('post page redesign', () => {
  it('renders the post with the new design post card, not the old card', async () => {
    const out = await renderPostPage()
    expect(out).toMatch(/<article [^>]*aria-labelledby="post-title-abc"/)
    expect(out).toContain('id="post-title-abc"')
    expect(out).not.toContain('aria-labelledby="post-abc-title"')
    expect(out).not.toContain('id="post-abc-title"')
  })

  it('renders each comment with the new design comment, not the old comment tree markup', async () => {
    state.thread = {
      ...state.thread!,
      comments: [
        node(commentView({ id: 'c1', author: 'alice' }), [
          node(
            commentView({
              id: 'c2',
              fullname: 't1_c2',
              author: 'bob',
              depth: 1,
              permalink: '/r/pics/comments/abc/a_post/c2',
            }),
          ),
        ]),
      ],
    }
    const out = await renderPostPage()
    expect(articleTag(out, 'c-c1')).toContain('aria-label="Comment by alice"')
    expect(articleTag(out, 'c-c2')).toContain('aria-label="Comment by bob"')
    expect(out).toContain('aria-label="Comment thread by alice"')
    expect(out).not.toContain('aria-labelledby="c-c1-h"')
    expect(out).not.toContain('id="c-c1-h"')
    expect(out).not.toContain('aria-labelledby="c-c2-h"')
    expect(out).not.toContain('id="c-c2-h"')
  })

  it.each(postTypeFixtures)('renders a %s post on the new card', async (kind, post, marker) => {
    state.thread = { post, sort: 'confidence', comments: [], focusCommentId: null }
    const out = await renderPostPage()
    expect(out, kind).toMatch(/<article [^>]*aria-labelledby="post-title-abc"/)
    expect(out, kind).not.toContain('aria-labelledby="post-abc-title"')
    if (typeof marker === 'string') expect(out, kind).toContain(marker)
    else expect(out, kind).toMatch(marker)
  })

  it('keeps the live hooks on the new comment markup', async () => {
    state.thread = {
      ...state.thread!,
      comments: [
        node(commentView({ id: 'c1', author: 'alice', depth: 0, score: 42 })),
        node(
          commentView({
            id: 'c2',
            fullname: 't1_c2',
            author: 'bob',
            depth: 0,
            score: 7,
            permalink: '/r/pics/comments/abc/a_post/c2',
          }),
        ),
      ],
    }
    const out = await renderPostPage()
    const commentsIndex = out.search(/<section [^>]*id="comments"/)
    expect(commentsIndex).toBeGreaterThan(-1)
    const c1 = articleTag(out, 'c-c1')
    expect(c1).toContain('aria-label="Comment by alice"')
    expect(c1).toContain('data-comment-author="alice"')
    expect(c1).toContain('data-comment-depth="0"')
    expect(c1).toContain('data-comment-score="42"')
    const c2 = articleTag(out, 'c-c2')
    expect(c2).toContain('aria-label="Comment by bob"')
    expect(c2).toContain('data-comment-author="bob"')
    expect(c2).toContain('data-comment-depth="0"')
    expect(c2).toContain('data-comment-score="7"')
    const comments = out.slice(commentsIndex)
    expect(comments).toContain('aria-label="Comment by alice"')
    expect(comments).toContain('aria-label="Comment by bob"')
    // `data-pending` is skipped: today's page sets it only in the browser while a
    // navigation is pending, so it is not in the server HTML to keep.
  })

  it('turns prefetch off for the new sort, more replies and comment permalink links', async () => {
    state.thread = {
      ...state.thread!,
      comments: [node(commentView({ id: 'c1' }), [more({ count: 1, children: ['x'] })])],
    }
    visitedLinks.length = 0
    const out = await renderPostPage()
    expect(articleTag(out, 'c-c1')).toContain('aria-label="Comment by alice"')
    expect(out).toMatch(/<a (?=[^>]*data-comment-more="")[^>]*>/)
    const base = '/r/pics/comments/abc/a_post'
    const sortHrefs = [
      base,
      `${base}?sort=top`,
      `${base}?sort=new`,
      `${base}?sort=controversial`,
      `${base}?sort=old`,
      `${base}?sort=qa`,
    ]
    const moreHref = `${base}?more=m1#c-c1`
    const permalink = `${base}/c1`
    for (const href of sortHrefs) expect(out, href).toContain(`href="${href}"`)
    expect(out).toContain(`href="${moreHref}"`)
    expect(out).toContain(`href="${permalink}"`)
    for (const href of sortHrefs) {
      const matching = visitedLinks.filter((link) => link.href === href)
      expect(matching.length, href).toBeGreaterThan(0)
      if (href === base)
        expect(
          matching.some((link) => link.prefetch === false),
          href,
        ).toBe(true)
      else
        expect(
          matching.every((link) => link.prefetch === false),
          href,
        ).toBe(true)
    }
    for (const href of [moreHref, permalink]) {
      const matching = visitedLinks.filter((link) => link.href === href)
      expect(matching.length, href).toBeGreaterThan(0)
      expect(
        matching.every((link) => link.prefetch === false),
        href,
      ).toBe(true)
    }
  })

  it('keeps sort links real and the comment form posting to a Server Action without JavaScript', async () => {
    const out = await renderPostPage()
    expect(articleTag(out, 'c-c1')).toContain('aria-label="Comment by alice"')
    const base = '/r/pics/comments/abc/a_post'
    for (const sort of ['confidence', 'top', 'new', 'controversial', 'old', 'qa']) {
      const href = sort === 'confidence' ? base : `${base}?sort=${sort}`
      expect(out, sort).toContain(`href="${href}"`)
    }
    const forms = [...out.matchAll(/<form [^>]*>[\s\S]*?<\/form>/g)].map((match) => match[0])
    const commentForm = forms.find((form) => form.includes('name="text"'))
    expect(commentForm).toBeTruthy()
    expect(commentForm).toMatch(/<form [^>]*action="[^"]+"/)
  })
})
