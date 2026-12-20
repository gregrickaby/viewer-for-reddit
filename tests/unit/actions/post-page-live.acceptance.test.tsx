import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { NewComment, ThreadPoll } from '@/lib/reddit/thread-live'
import type { CommentView } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'
import { html, postView } from '@/tests/helpers/views'

const commentView = (id: string): CommentView =>
  ({
    id,
    fullname: `t1_${id}`,
    postFullname: 't3_abc',
    author: 'alice',
    body: html('<p>What a goal</p>'),
    createdUtc: 1_700_000_000,
    editedUtc: null,
    score: 3,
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
    permalink: `/r/hockey/comments/abc/x/${id}`,
    depth: 0,
    context: null,
    mine: false,
    bodyMarkdown: null,
  }) satisfies CommentView

const state = {
  comments: [] as NewComment[],
  body: html('<p>Final</p>') as ReturnType<typeof html> | null,
}
const pollThread = vi.fn<(id: string, cursor: unknown) => Promise<ThreadPoll>>(async () => ({
  comments: state.comments,
  cursor: { since: 200, seen: ['b'] },
  post: postView({ body: state.body, numComments: 99 }),
  bodyHash: 'hash-now',
}))
vi.mock('@/lib/reddit/thread-live', () => ({ pollThread }))
vi.mock('@/lib/settings', () => ({ getSettings: vi.fn(async () => ({ blurNsfw: false })) }))
vi.mock('@/app/actions/things', () => ({ vote: vi.fn(), setSaved: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn(), unstable_rethrow: vi.fn() }))
vi.mock('@/lib/auth/session', () => ({ SessionUnavailableError: class extends Error {} }))

const { pollThreadLive } = await import('@/app/actions/thread-live')

const request = { id: 'abc123', cursor: { since: 100, seen: ['a'] }, bodyHash: 'hash-before' }

beforeEach(() => {
  pollThread.mockClear()
  state.comments = [{ comment: commentView('b'), replyTo: 'bob' }]
  state.body = html('<p>Final</p>')
})

describe('pollThreadLive with the post page redesign', () => {
  it('renders new comments as new design comments, not the old CommentCard', async () => {
    const result = await pollThreadLive(request)
    if (!result.ok) throw new Error('expected success')
    const markup = await renderServer(<ol>{result.data.items[0]?.node}</ol>)
    expect(markup).toMatch(/<article [^>]*id="c-b"[^>]*>/)
    const article = markup.match(/<article [^>]*id="c-b"[^>]*>/)?.[0] ?? ''
    expect(article).toContain('aria-label="Comment by alice"')
    expect(article).toContain('data-comment-author="alice"')
    expect(article).toContain('data-comment-depth="0"')
    expect(article).toContain('data-comment-score="3"')
    expect(markup).not.toContain('View context')
    expect(markup).toContain('What a goal')
  })

  it('renders an edited post body with the new design body, not the old PostBody', async () => {
    const result = await pollThreadLive(request)
    if (!result.ok || !result.data.body) throw new Error('expected a body')
    const markup = await renderServer(<>{result.data.body.node}</>)
    expect(markup).toMatch(/<div [^>]*data-place="post"/)
    expect(markup).toMatch(/data-place="post"[\s\S]*Final/)
    expect(markup).not.toMatch(/^<div [^>]*data-reddit-html/)
  })
})
