import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { Icon } from '@/components/design/ui/icon'
import type { MultiView, SubredditView } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'
import { multiView, subredditView } from '@/tests/helpers/views'

const state = {
  multis: [] as MultiView[],
  multi: multiView(),
  multiError: null as unknown,
  subscriptions: [] as SubredditView[],
  subscriptionsError: false,
}
vi.mock('@/lib/reddit/reads', () => ({
  getMyMultis: vi.fn(async () => state.multis),
  getMySubscriptions: vi.fn(async () => {
    if (state.subscriptionsError) throw new Error('down')
    return state.subscriptions
  }),
}))
vi.mock('@/lib/reddit/multis', () => ({
  getMulti: vi.fn(async () => {
    if (state.multiError) throw state.multiError
    return state.multi
  }),
}))
vi.mock('@/components/islands/reload-on-return', () => ({
  ReloadOnReturn: ({ children }: { children: ReactNode }) => (
    <div data-asks-again="">{children}</div>
  ),
}))
vi.mock('@/app/actions/multis', () => ({
  createMultiForm: vi.fn(),
  updateMultiForm: vi.fn(),
  addToMultiForm: vi.fn(),
  deleteMultiForm: vi.fn(),
  setMembership: vi.fn(),
}))
const warn = vi.fn()
vi.mock('@/lib/settings', () => ({ getSettings: vi.fn(async () => ({ blurNsfw: true })) }))
vi.mock('@/lib/logger', () => ({ logger: { warn, info: vi.fn(), error: vi.fn() } }))
vi.mock('next/navigation', () => ({
  redirect: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
  unstable_rethrow: vi.fn(),
  useRouter: () => ({ refresh: vi.fn() }),
}))

const { AddToMultiMenu } = await import('@/components/multi/add-to-multi-menu')
const listPage = await import('@/app/(app)/multis/page')
const editPage = await import('@/app/(app)/multis/[multi]/page')
const errors = await import('@/lib/reddit/errors')
const { notFound } = await import('next/navigation')

beforeEach(() => {
  warn.mockClear()
  state.multis = []
  state.multi = multiView()
  state.multiError = null
  state.subscriptions = []
  state.subscriptionsError = false
})

describe('AddToMultiMenu', () => {
  it('lists editable multis with checkmarks for membership', async () => {
    const out = await renderServer(
      <AddToMultiMenu
        label="r/News"
        member="News"
        multis={[
          multiView(),
          multiView({ name: 'dev', displayName: 'Dev', subreddits: ['nextjs'] }),
          multiView({ name: 'theirs', displayName: 'Theirs', canEdit: false }),
        ]}
      />,
    )
    expect(out).toContain('aria-label="+ Multi: Add r/News to a custom feed"')
    expect(out).toContain('Add r/News to')
    expect(out).toMatch(/aria-checked="true"[^>]*>.*News/)
    expect(out).toMatch(/aria-checked="false"[^>]*>.*Dev/)
    expect(out).not.toContain('Theirs')
    expect(out).toContain('href="/multis"')
  })

  it('adds a person by their profile name', async () => {
    const out = await renderServer(
      <AddToMultiMenu
        label="u/spez"
        member="u_spez"
        multis={[
          multiView({ subreddits: ['u_Spez'] }),
          multiView({ name: 'dev', displayName: 'Dev' }),
        ]}
      />,
    )
    expect(out).toContain('aria-label="+ Multi: Add u/spez to a custom feed"')
    expect(out).toContain('Add u/spez to')
    expect(out).toContain('value="u_spez"')
    expect(out).toMatch(/aria-checked="true"[^>]*>.*News/)
  })

  it('says when there are no multis', async () => {
    expect(
      await renderServer(<AddToMultiMenu label="r/pics" member="pics" multis={[]} />),
    ).toContain('You don&#x27;t have any custom feeds yet.')
  })
})

describe('/multis', () => {
  it('lists multis with counts, visibility, and edit links, plus a create form', async () => {
    state.multis = [
      multiView(),
      multiView({
        name: 'solo',
        displayName: 'Solo',
        href: '/m/solo',
        subreddits: ['a'],
        visibility: 'public',
      }),
      multiView({
        name: 'shared',
        displayName: 'Shared',
        href: '/user/x/m/shared',
        canEdit: false,
      }),
    ]
    expect(listPage.metadata).toEqual({ title: 'Custom feeds' })
    const out = await renderServer(<listPage.default />)
    expect(out).toContain('2 communities · Private')
    expect(out).toContain('1 community · Public')
    expect(out).toContain('href="/multis/news"')
    expect(out).not.toContain('href="/multis/shared"')
    expect(out).toContain('name="displayName"')
  })

  it('explains multis when there are none', async () => {
    expect(await renderServer(<listPage.default />)).toContain('No custom feeds yet')
  })

  it('shows why Reddit refused the list', async () => {
    const { getMyMultis } = await import('@/lib/reddit/reads')
    vi.mocked(getMyMultis).mockRejectedValueOnce(new errors.RedditForbiddenError('unknown'))
    expect(await renderServer(<listPage.default />)).toContain('Reddit won&#x27;t show this')
  })
})

describe('/multis/[multi]', () => {
  const params = Promise.resolve({ multi: 'news' })
  const render = () =>
    renderServer(<editPage.default params={params} searchParams={Promise.resolve({})} />)

  it('edits details, members, suggestions, and offers delete', async () => {
    state.subscriptions = [
      subredditView({ name: 'News', fullname: 't5_n' }),
      subredditView({ name: 'aww', fullname: 't5_a' }),
      subredditView({ name: 'spez', fullname: 't5_u', kind: 'user' }),
    ]
    expect(await editPage.generateMetadata({ params, searchParams: Promise.resolve({}) })).toEqual({
      title: 'Edit m/news',
    })
    const out = await render()
    expect(out).toContain('href="/m/news"')
    expect(out).toContain('value="News"')
    expect(out).toMatch(/value="private" checked=""|checked="" value="private"/)
    expect(out).toContain('Communities (2)')
    expect(out).toContain('aria-label="Remove r/news from News"')
    expect(out).toContain('From your subscriptions')
    expect(out).toContain('aria-label="Add r/aww to News"')
    expect(out).not.toContain('r/<!-- -->spez')
    expect(out).toContain('Delete News?')
    expect(out).toContain('This can&#x27;t be undone.')
  })

  it('shows people as u/ links and removes them by member name', async () => {
    state.multi = multiView({ subreddits: ['news', 'u_potted-basil'] })
    const out = await render()
    expect(out).toContain('href="/user/potted-basil"')
    expect(out).toContain('u/potted-basil</span>')
    expect(out).toContain('aria-label="Remove u/potted-basil from News"')
    expect(out).toContain('Like r/pics or u/spez')
  })

  it('draws a community without a picture with the r/ icon, and a person with the person icon', async () => {
    state.multi = multiView({ subreddits: ['news', 'u_potted-basil'] })
    state.subscriptions = [subredditView({ name: 'aww', fullname: 't5_aww', icon: null })]
    const rows = (await render()).split('<li').slice(1)
    const icon = (name: 'community-fill' | 'you-filled', size: number) =>
      renderToStaticMarkup(<Icon name={name} size={size} />)
    expect(rows).toHaveLength(3)
    expect(rows[0]).toContain(icon('community-fill', 40))
    expect(rows[1]).toContain(icon('you-filled', 26))
    expect(rows[2]).toContain(icon('community-fill', 40))
  })

  it('handles an empty multi and missing subscriptions', async () => {
    state.multi = multiView({ subreddits: [] })
    state.subscriptionsError = true
    const out = await render()
    expect(out).toContain('No communities yet.')
    expect(out).not.toContain('From your subscriptions')
  })

  it('logs a failed subscriptions read once, by error name only, and still draws the editor', async () => {
    state.subscriptionsError = true
    const out = await render()
    expect(out).toContain('Communities (2)')
    expect(out).not.toContain('From your subscriptions')
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('read failed'), { error: 'Error' })
  })

  it.each([
    ['unknown', true],
    ['private', false],
  ] as const)('asks again on return after a %s refusal: %s', async (reason, asks) => {
    state.multiError = new errors.RedditForbiddenError(reason)
    const out = await render()
    expect(out).toContain('Reddit won&#x27;t let you edit this custom feed')
    expect(out.includes('data-asks-again')).toBe(asks)
  })

  it("refuses multis the viewer can't edit, and 404s missing ones", async () => {
    state.multiError = new errors.RedditForbiddenError('unknown')
    expect(await render()).toContain('Reddit won&#x27;t let you edit this custom feed')
    state.multiError = new errors.RedditNotFoundError()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    // The section's error boundary receives the 404, and Next renders the not-found page.
    await render().catch(() => {})
    expect(notFound).toHaveBeenCalled()
  })
})

describe('a feed that holds people', () => {
  it('does not count them as communities only', async () => {
    state.multis = [multiView({ subreddits: ['u_spez', 'pics'] })]
    state.multi = multiView({ subreddits: ['u_spez', 'pics'] })
    state.multiError = null
    expect(await renderServer(<listPage.default />)).toContain('2 communities and people')
    expect(
      await renderServer(
        <editPage.default
          {...({ params: Promise.resolve({ multi: 'news' }) } as Parameters<
            typeof editPage.default
          >[0])}
        />,
      ),
    ).toContain('Communities and people (2)')
  })
})

describe('an NSFW community offered to a feed, under the blur setting', () => {
  it('has its picture blurred', async () => {
    state.multi = multiView({ subreddits: [] })
    state.multiError = null
    state.subscriptions = [subredditView({ nsfw: true, icon: 'https://i.redd.it/a.png' })]
    state.subscriptionsError = false
    const out = await renderServer(
      <editPage.default
        {...({ params: Promise.resolve({ multi: 'news' }) } as Parameters<
          typeof editPage.default
        >[0])}
      />,
    )
    expect(out).toContain('class="blurred"')
  })
})

describe('a feed of one person', () => {
  it('counts a person', async () => {
    state.multis = [multiView({ subreddits: ['u_spez'] })]
    expect(await renderServer(<listPage.default />)).toContain('1 person')
  })
})
