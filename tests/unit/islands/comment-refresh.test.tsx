// @vitest-environment happy-dom

import type { ReactNode } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActionResult } from '@/lib/actions/result'
import type { CommentView } from '@/lib/view-models'
import { html } from '@/tests/helpers/views'

// Comment rows sit inside the page's `Pulled`, so a newer server render resets what was kept.

const vote = vi.fn<(data: FormData) => Promise<ActionResult<{ likes: number }>>>()
const setSaved = vi.fn<(data: FormData) => Promise<ActionResult<{ saved: boolean }>>>()
const loadPulled = vi.fn()
vi.mock('@/app/actions/things', () => ({ vote, setSaved, copyMarkdown: vi.fn() }))
vi.mock('@/app/actions/pull', () => ({ loadPulled }))
vi.mock('@/app/actions/comments', () => ({
  postComment: vi.fn(),
  editComment: vi.fn(),
  deleteThing: vi.fn(),
  deleteCommentForm: vi.fn(),
}))
vi.mock('@/app/actions/thread-live', () => ({ pollThreadLive: vi.fn() }))
vi.mock('@/lib/reddit/reply-targets', () => ({ getReplyTargets: vi.fn(async () => new Map()) }))
vi.mock('next/navigation', () => ({
  unstable_rethrow: vi.fn(),
  usePathname: () => '/r/pics/comments/abc/a_post',
  useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }),
}))

const { ActivityList } = await import('@/components/feed/activity-list')
const { forgetKept } = await import('@/components/islands/kept')
const { LiveThread } = await import('@/components/islands/live-thread')
const { Pulled } = await import('@/components/islands/pulled')
const { ContentReveal } = await import('@/components/motion/transitions')
const { CommentTree } = await import('@/components/thread/comment-tree')
const { pullRead } = await import('@/lib/browser/pull-refresh')

const NOW = 1_700_003_600_000

/** What one server render read. Only the text differs between reads, to tell them apart. */
interface Read {
  text?: string
  saved?: boolean
}

function comment({ text = 'First read', saved = false }: Read): CommentView {
  return {
    id: 'c1',
    fullname: 't1_c1',
    postFullname: 't3_abc',
    parentFullname: 't3_abc',
    author: 'alice',
    body: html(`<p>${text}</p>`),
    createdUtc: 1_700_000_000,
    editedUtc: null,
    score: 10,
    scoreHidden: false,
    likes: 0,
    saved,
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
    permalink: '/r/pics/comments/abc/a_post/c1/',
    depth: 0,
    context: {
      postTitle: 'Growing ferns',
      postPermalink: '/r/pics/comments/abc/a_post/',
      subreddit: 'pics',
    },
    mine: false,
    bodyMarkdown: null,
  }
}

/** Nested as `ThreadSection` and `drawThread` nest the comments. */
const postPage = (read: Read = {}) => (
  <Pulled request={{ type: 'thread', id: 'abc', focus: null, search: { more: '' } }}>
    <LiveThread
      bodyHash=""
      cursor={{ since: 0, seen: [] }}
      id="abc"
      key="still"
      me="spez"
      watching={false}
    >
      <section>
        <ContentReveal contentKey="confidence">
          <div>
            <CommentTree
              ctx={{
                postPath: '/r/pics/comments/abc/a_post',
                threadBase: '/r/pics/comments/abc/a_post',
                query: { sort: null, more: [] },
                now: NOW,
                me: 'spez',
                readOnly: false,
                focusCommentId: null,
              }}
              nodes={[{ kind: 'comment', comment: comment(read), replies: [] }]}
            />
          </div>
        </ContentReveal>
      </section>
    </LiveThread>
  </Pulled>
)

/** Nested as `SavedSection` and `drawSaved` nest the rows; a profile's lists are the same. */
const savedList = (read: Read = {}) => (
  <Pulled
    request={{
      type: 'saved',
      filter: 'all',
      query: { sort: 'new', t: 'all', after: null, before: null, count: 0 },
    }}
  >
    <section aria-label="Saved items">
      <ContentReveal contentKey="all">
        <ActivityList
          blurNsfw={false}
          empty={{ title: 'Nothing saved yet', detail: 'Nothing here' }}
          items={[{ kind: 'comment', comment: comment(read) }]}
          now={NOW}
          view="card"
        />
      </ContentReveal>
    </section>
  </Pulled>
)

const press = (name: string) =>
  act(async () => fireEvent.click(screen.getByRole('button', { hidden: true, name })))

const button = (name: string) => screen.queryByRole('button', { hidden: true, name })

/** The server renders the page again, as after an action that calls `refresh()`. */
async function refresh(rerender: (ui: ReactNode) => void, page: typeof postPage) {
  await act(async () => rerender(page({ text: 'Read again' })))
  expect(screen.getByText('Read again')).toBeTruthy()
}

/** A pull, or the menu's Refresh, reads the section again. */
async function pull(_rerender: (ui: ReactNode) => void, page: typeof postPage) {
  loadPulled.mockResolvedValue({ ok: true, data: page({ text: 'Read again' }).props.children })
  const read = await pullRead(false)!()
  act(() => read.apply())
  expect(screen.getByText('Read again')).toBeTruthy()
}

function expectVote(score: 10 | 11) {
  const arrow = button(`Upvote comment, score ${score}`)
  expect(arrow?.getAttribute('aria-pressed')).toBe(String(score === 11))
  expect(screen.getByText(String(score))).toBeTruthy()
}

// Answer the action a test left waiting.
let answerVote: ((result: ActionResult<{ likes: number }>) => void) | undefined
let answerSave: ((result: ActionResult<{ saved: boolean }>) => void) | undefined

beforeEach(() => {
  forgetKept()
  vote.mockReset().mockResolvedValue({ ok: true, data: { likes: 1 } })
  setSaved.mockReset().mockResolvedValue({ ok: true, data: { saved: true } })
  loadPulled.mockReset()
  // happy-dom has no popover API.
  HTMLElement.prototype.showPopover = vi.fn()
  HTMLElement.prototype.hidePopover = vi.fn()
})
// An action nobody answered would hold up every later transition in the file.
afterEach(async () => {
  await act(async () => {
    answerVote?.({ ok: true, data: { likes: 1 } })
    answerSave?.({ ok: true, data: { saved: true } })
  })
  cleanup()
})

describe.each([
  ['a comment on the post page', postPage],
  ['a comment row in a list', savedList],
])('%s, when the server reads it again', (_, page) => {
  describe.each([
    ['as new children', refresh],
    ['through a pull', pull],
  ])('read again %s', (_way, readAgain) => {
    it("shows the server's vote and score", async () => {
      const { rerender } = render(page())
      await press('Upvote comment, score 10')
      expectVote(11)

      await readAgain(rerender, page)

      expectVote(10)
    })

    it("shows the server's saved state in the menu", async () => {
      const { rerender } = render(page())
      await press('Save')
      expect(button('Remove from saved')).toBeTruthy()

      await readAgain(rerender, page)

      expect(button('Save')).toBeTruthy()
      expect(button('Remove from saved')).toBeNull()
    })
  })

  it('keeps a vote that is still being sent', async () => {
    vote.mockReturnValue(new Promise((resolve) => (answerVote = resolve)))
    const { rerender } = render(page())
    await press('Upvote comment, score 10')

    await refresh(rerender, page)
    expectVote(11)

    await act(async () => answerVote!({ ok: true, data: { likes: 1 } }))
    expectVote(11)
  })

  it('keeps a save that is still being sent', async () => {
    setSaved.mockReturnValue(new Promise((resolve) => (answerSave = resolve)))
    // A saved list reads itself again once Reddit accepts the save.
    loadPulled.mockResolvedValue({ ok: true, data: page({ saved: true }).props.children })
    const { rerender } = render(page())
    await press('Save')

    await refresh(rerender, page)
    expect(button('Remove from saved')).toBeTruthy()

    await act(async () => answerSave!({ ok: true, data: { saved: true } }))
    expect(button('Remove from saved')).toBeTruthy()
  })
})
