import { beforeEach, describe, expect, it, vi } from 'vitest'

import { sample, samples } from '@/tests/helpers/fixtures'
import { renderServer } from '@/tests/helpers/render-server'

const redditFetch = vi.fn()
vi.mock('@/lib/reddit/client', () => ({ redditFetch }))
vi.mock('@/lib/auth/session', () => ({
  getUsername: vi.fn(async () => 'fixture_user'),
  requireAuth: vi.fn(async () => ({ accessToken: 'tok', username: 'fixture_user' })),
}))
vi.mock('@/lib/settings', () => ({
  getSettings: vi.fn(async () => ({ theme: 'system', blurNsfw: true })),
}))
vi.mock('@/lib/request-time', () => ({ requestTime: vi.fn(async () => Date.now()) }))
vi.mock('@/app/actions/things', () => ({ vote: vi.fn(), setSaved: vi.fn() }))
vi.mock('@/app/actions/comments', () => ({
  postComment: vi.fn(),
  editComment: vi.fn(),
  deleteThing: vi.fn(),
  deleteCommentForm: vi.fn(),
}))
vi.mock('@/components/islands/translate-button', () => ({ TranslateButton: () => null }))
vi.mock('@/components/islands/thread-summary', () => ({ ThreadSummary: () => null }))
vi.mock('next/navigation', () => ({
  redirect: vi.fn(),
  notFound: vi.fn(),
  unstable_rethrow: vi.fn(),
  usePathname: () => '/r/pics/comments/abc/a_post',
}))

const { getThread } = await import('@/lib/reddit/thread')
const { drawThread } = await import('@/components/thread/thread-section')
const { pollThreadLive } = await import('@/app/actions/thread-live')
const { clearAvatarCache } = await import('@/lib/reddit/avatars')
const { clearThreadCache } = await import('@/lib/reddit/thread-live')
const { parseThreadQuery } = await import('@/lib/url-state')

const post = sample('Link', (v) => v.is_self === true && !v.removed_by_category)
const [template] = samples('Comment')
const picture = (id: string) => `https://styles.redditmedia.com/${id}.png`

const listing = (children: unknown[]) => ({
  kind: 'Listing',
  data: { after: null, before: null, children },
})
const comment = (id: string, author: string, parent = 't3_abc', created = 1_700_000_000) => ({
  kind: 't1',
  data: {
    ...template,
    id,
    name: `t1_${id}`,
    author,
    author_fullname: author === '[deleted]' ? undefined : `t2_${author}`,
    parent_id: parent,
    created_utc: created,
    replies: '',
  },
})

let comments: unknown[] = []
const avatarCalls = () =>
  redditFetch.mock.calls
    .filter(([path]) => path === '/api/user_data_by_account_ids')
    .map(([, request]) => request.query.ids as string)

beforeEach(() => {
  clearAvatarCache()
  clearThreadCache()
  redditFetch.mockReset()
  redditFetch.mockImplementation(async (path: string, { query }) => {
    if (path === '/api/user_data_by_account_ids') {
      return Object.fromEntries(
        (query.ids as string)
          .split(',')
          // Reddit leaves out a suspended account.
          .filter((id) => id !== 't2_suspended')
          .map((id) => [id, { profile_img: picture(id) }]),
      )
    }
    if (path === '/api/morechildren') {
      const things = [comment('d', 'alice', 't3_abc'), comment('e', 'dora', 't3_abc')]
      return { json: { errors: [], data: { things } } }
    }
    return [listing([{ kind: 't3', data: post }]), listing(comments)]
  })
})

async function page(more: string[] = [], q?: string) {
  const query = parseThreadQuery({ more: more.join(','), q })
  const thread = await getThread({ id: 'abc', query, focusCommentId: null })
  return renderServer(await drawThread(thread, query), { progressiveChunkSize: Infinity })
}

const pictureOf = (out: string, id: string) =>
  out.slice(out.indexOf(`id="c-${id}"`)).split('</header>')[0]!

describe('comment pictures', () => {
  it('shows each author their picture, with one call for the page', async () => {
    comments = [
      comment('a', 'alice'),
      comment('b', 'bob'),
      comment('c', 'alice'),
      comment('s', 'suspended'),
      comment('x', '[deleted]'),
    ]
    const out = await page()
    expect(pictureOf(out, 'a')).toContain(`src="${picture('t2_alice')}"`)
    expect(pictureOf(out, 'b')).toContain(`src="${picture('t2_bob')}"`)
    for (const id of ['s', 'x']) {
      expect(pictureOf(out, id)).not.toContain('<img')
      expect(pictureOf(out, id)).toContain('<svg')
    }
    expect(avatarCalls()).toEqual(['t2_alice,t2_bob,t2_suspended'])
  })

  it('shows the pictures on search results, with no extra call', async () => {
    const match = comment('a', 'alice')
    Object.assign(match.data, {
      body_html: '&lt;div class="md"&gt;&lt;p&gt;a fern&lt;/p&gt;&lt;/div&gt;',
    })
    comments = [match, comment('b', 'bob')]
    const out = await page([], 'fern')
    expect(out).toContain('Matching comments')
    expect(pictureOf(out, 'a')).toContain(`src="${picture('t2_alice')}"`)
    expect(avatarCalls()).toEqual(['t2_alice,t2_bob'])
  })

  it('blurs an NSFW profile picture for a reader who blurs NSFW', async () => {
    comments = [comment('a', 'alice')]
    const served = redditFetch.getMockImplementation()!
    redditFetch.mockImplementation(async (path: string, request) =>
      path === '/api/user_data_by_account_ids'
        ? { t2_alice: { profile_img: picture('t2_alice'), profile_over_18: true } }
        : served(path, request),
    )
    expect(pictureOf(await page(), 'a')).toMatch(/class="[^"]*blurred[^"]*"><img/)
  })

  it('asks only about new people when more replies are opened', async () => {
    const more = {
      kind: 'more',
      data: {
        id: 'm1',
        name: 't1_m1',
        parent_id: 't3_abc',
        count: 2,
        depth: 0,
        children: ['d', 'e'],
      },
    }
    comments = [comment('a', 'alice'), more]
    await page()
    const out = await page(['m1'])
    expect(pictureOf(out, 'e')).toContain(`src="${picture('t2_dora')}"`)
    expect(avatarCalls()).toEqual(['t2_alice', 't2_dora'])
  })

  it('shows the comments with the icon when the pictures call fails', async () => {
    comments = [comment('a', 'alice')]
    const served = redditFetch.getMockImplementation()!
    redditFetch.mockImplementation(async (path: string, request) => {
      if (path === '/api/user_data_by_account_ids') throw new Error('down')
      return served(path, request)
    })
    const out = await page()
    expect(pictureOf(out, 'a')).toContain('<svg')
    expect(pictureOf(out, 'a')).not.toContain('<img')
  })

  it('asks once for a poll of live comments, and only about new people', async () => {
    comments = [comment('a', 'alice')]
    await page()
    comments = [
      comment('h', 'gina', 't3_abc', 1_700_000_300),
      comment('g', 'gina', 't3_abc', 1_700_000_200),
      comment('f', 'alice', 't3_abc', 1_700_000_100),
      comment('a', 'alice'),
    ]
    const result = await pollThreadLive({
      id: 'abc',
      cursor: { since: 1_700_000_000, seen: ['a'] },
      bodyHash: '',
    })
    if (!result.ok) throw new Error(result.error.message)
    const out = await renderServer(
      result.data.items.map((item) => <ul key={item.id}>{item.node}</ul>),
    )
    expect(out).toContain(`src="${picture('t2_gina')}"`)
    expect(avatarCalls()).toEqual(['t2_alice', 't2_gina'])
  })
})
