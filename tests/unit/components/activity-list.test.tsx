import { renderToReadableStream } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { CommentView, ListItem } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'
import { html, imageSet, postView } from '@/tests/helpers/views'

const getReplyTargets = vi.fn(async (_parents: readonly string[]) => new Map<string, string>())
vi.mock('@/lib/reddit/reply-targets', () => ({ getReplyTargets }))
vi.mock('@/app/actions/things', () => ({
  vote: vi.fn(),
  setSaved: vi.fn(),
  setHidden: vi.fn(),
  setFollowed: vi.fn(),
  report: vi.fn(),
  copyMarkdown: vi.fn(),
}))
vi.mock('@/app/actions/comments', () => ({ deleteCommentForm: vi.fn() }))

const { ActivityItems, ActivityList } = await import('@/components/feed/activity-list')

const NOW = 1_700_000_000_000 + 3 * 3600_000

function commentView(overrides: Partial<CommentView> = {}): CommentView {
  return {
    id: 'c1',
    fullname: 't1_c1',
    postFullname: 't3_abc',
    parentFullname: 't3_abc',
    author: 'alice',
    body: html('<p>Water them weekly</p>'),
    createdUtc: 1_700_000_000,
    editedUtc: null,
    score: 5,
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
    permalink: '/r/pics/comments/abc/a_post/c1/',
    depth: 0,
    context: {
      postTitle: 'Growing ferns',
      postPermalink: '/r/pics/comments/abc/a_post/',
      subreddit: 'pics',
    },
    mine: false,
    bodyMarkdown: null,
    ...overrides,
  }
}

const post = (id: string): ListItem => ({
  kind: 'post',
  post: postView({ id, fullname: `t3_${id}`, title: `Post ${id}` }),
})
const comment = (overrides: Partial<CommentView> = {}): ListItem => ({
  kind: 'comment',
  comment: commentView(overrides),
})

const rows = (out: string) => out.match(/<li class="(?:post|comment)"/g) ?? []

const show = (items: ListItem[], view: 'card' | 'compact' = 'card') =>
  renderServer(
    <ol>
      <ActivityItems blurNsfw={false} items={items} now={NOW} view={view} />
    </ol>,
  )

beforeEach(() => getReplyTargets.mockClear())

describe('ActivityItems', () => {
  it('draws posts as cards and comments as rows, in the order given', async () => {
    const out = await show([post('p1'), comment(), post('p2')])

    expect(rows(out)).toHaveLength(3)
    expect(out.indexOf('Post p1')).toBeLessThan(out.indexOf('Water them weekly'))
    expect(out.indexOf('Water them weekly')).toBeLessThan(out.indexOf('Post p2'))
    expect(out).toMatch(/<li [^>]*data-fullname="t1_c1"/)
    expect(out).toContain('commented')
    expect(out).toContain('r/<!-- -->pics')
  })

  it('names the community on a post, not its author', async () => {
    const out = await show([post('p1')])
    expect(out).toContain('r/<!-- -->pics')
    expect(out).not.toContain('href="/user/spez"')
  })

  it('leaves out the community link and the delete form when the comment names neither', async () => {
    const out = await show([
      comment({ context: null, mine: true, permalink: '/user/alice/comment/c1/' }),
    ])
    expect(out).not.toContain('href="/r/"')
    expect(out).not.toContain('r/<!-- -->')
    expect(out).not.toContain('Delete this comment')
  })

  it('draws posts compact in the Compact view', async () => {
    const picture: ListItem = {
      kind: 'post',
      post: postView({ media: { type: 'image', image: imageSet() } }),
    }
    expect(await show([picture], 'card')).not.toContain('Expand post')
    expect(await show([picture], 'compact')).toContain('Expand post')
  })

  it('shows each item once when Reddit repeats one', async () => {
    const out = await show([comment(), comment(), post('p1'), post('p1')])
    expect(rows(out)).toHaveLength(2)
  })

  it('asks for the parents of replies once, and reads "replied to" with the name', async () => {
    getReplyTargets.mockResolvedValue(new Map([['t1_p1', 'ivydan']]))
    const out = await show([
      comment({ id: 'a', fullname: 't1_a', parentFullname: 't1_p1' }),
      comment({ id: 'b', fullname: 't1_b', parentFullname: 't1_p1' }),
      comment({ id: 'c', fullname: 't1_c', parentFullname: 't3_abc' }),
    ])

    expect(getReplyTargets).toHaveBeenCalledTimes(1)
    expect(getReplyTargets).toHaveBeenCalledWith(['t1_p1', 't1_p1'])
    expect((out.match(/replied to/g) ?? []).length).toBe(2)
    expect(out).toContain('ivydan')
    expect((out.match(/commented/g) ?? []).length).toBe(1)
  })

  it('reads "replied" alone when the parent is unknown', async () => {
    const out = await show([comment({ parentFullname: 't1_gone' })])
    expect(out).toContain('replied')
    expect(out).not.toContain('replied to')
  })

  it('draws the rows before the names arrive, and streams the name in after', async () => {
    let arrive!: (names: Map<string, string>) => void
    getReplyTargets.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)))
    const stream = await renderToReadableStream(
      <ol>
        <ActivityItems
          blurNsfw={false}
          items={[comment({ parentFullname: 't1_p1' })]}
          now={NOW}
          view="card"
        />
      </ol>,
    )
    const reader = stream.pipeThrough(new TextDecoderStream()).getReader()
    const shell = (await reader.read()).value!
    expect(shell).toContain('Water them weekly')
    expect(shell).toContain('replied')
    expect(shell).not.toContain('replied to')

    arrive(new Map([['t1_p1', 'ivydan']]))
    let rest = ''
    for (let part = await reader.read(); !part.done; part = await reader.read()) rest += part.value
    expect(rest).toContain('ivydan')
  })

  it('keeps the row, reading "replied", when the lookup is rejected', async () => {
    getReplyTargets.mockRejectedValueOnce(new Error('session store down'))
    const out = await show([comment({ parentFullname: 't1_p1' })])
    expect(out).toContain('Water them weekly')
    expect(out).toContain('replied')
    expect(out).not.toContain('replied to')
  })

  it('asks for no one when no comment answers a comment', async () => {
    await show([post('p1'), comment()])
    expect(getReplyTargets).toHaveBeenCalledWith([])
  })

  it('carries OP, locked, a distinguished mark and flair onto the row', async () => {
    const out = await show([
      comment({
        flags: {
          stickied: false,
          locked: true,
          archived: false,
          isSubmitter: true,
          collapsed: false,
        },
        distinguished: 'moderator',
        flair: {
          text: 'Fern wrangler',
          backgroundColor: null,
          textColor: 'dark',
          parts: [{ kind: 'text', text: 'Fern wrangler' }],
        },
      }),
    ])
    expect(out).toContain('>OP<')
    expect(out).toContain('Locked comment')
    expect(out).toContain('Fern wrangler')
    expect(out).toMatch(/moderator/i)
    expect(out).not.toContain('>Reply<')
  })

  it('leaves the actions off a removed comment and says so', async () => {
    const out = await show([comment({ body: null, removal: 'removed' })])
    expect(out).toContain('Comment removed')
    expect(out).not.toContain('Comment actions')
  })

  it('offers Reply, a link to the comment, and Share without a post-style label', async () => {
    const out = await show([comment()])
    expect(out).toMatch(
      /<a [^>]*href="\/r\/pics\/comments\/abc\/a_post\/c1"[^>]*><svg.*?<span>Reply<\/span>/s,
    )
    expect(out).not.toContain('aria-label="Share"')
    expect(out).toContain('Share')
  })

  it('shows a hidden score as a dot', async () => {
    const out = await show([comment({ scoreHidden: true })])
    expect(out).toContain('•')
  })
})

describe('ActivityList', () => {
  it('shows the notice when there is nothing to list', async () => {
    const out = await renderServer(
      <ActivityList
        blurNsfw={false}
        empty={{ title: 'Nothing here', detail: 'Try later.' }}
        items={[]}
        now={NOW}
        view="card"
      />,
    )
    expect(out).toContain('Nothing here')
    expect(out).not.toContain('<ol')
  })

  it('lists the items in an ordered list', async () => {
    const out = await renderServer(
      <ActivityList
        blurNsfw={false}
        empty={{ title: 'x', detail: 'y' }}
        items={[comment()]}
        now={NOW}
        view="card"
      />,
    )
    expect(out).toMatch(/<ol [^>]*role="list"/)
    expect(out).toContain('Water them weekly')
  })
})
