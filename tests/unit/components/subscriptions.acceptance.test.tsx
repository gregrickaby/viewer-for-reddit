// @vitest-environment happy-dom
import type * as Navigation from 'next/navigation'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { MultiView, SubredditView } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'
import { multiView, subredditView } from '@/tests/helpers/views'

const world = {
  subscriptions: [] as SubredditView[],
  multis: [] as MultiView[],
  error: null as unknown,
}

vi.mock('@/lib/reddit/reads', () => ({
  getMySubscriptions: vi.fn(async () => {
    if (world.error) throw world.error
    return world.subscriptions
  }),
  getMyMultis: vi.fn(async () => world.multis),
}))
vi.mock('@/app/actions/subscriptions', () => ({ setSubscription: vi.fn() }))
vi.mock('@/app/actions/multis', () => ({ setMembership: vi.fn() }))
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof Navigation>()),
  usePathname: () => '/subreddits',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}))

const { default: SubscriptionsPage } = await import('@/app/(app)/subreddits/page')
const { RedditApiError } = await import('@/lib/reddit/errors')

const community = (name: string, overrides: Partial<SubredditView> = {}) =>
  subredditView({
    name,
    fullname: `t5_${name}`,
    title: `${name} title`,
    href: `/r/${name}`,
    ...overrides,
  })
const person = (name: string) =>
  subredditView({
    name,
    fullname: `t5_u_${name}`,
    title: name,
    href: `/user/${name}`,
    kind: 'user',
  })

async function open(search: Record<string, string> = {}) {
  const out = await renderServer(
    <SubscriptionsPage params={Promise.resolve({})} searchParams={Promise.resolve(search)} />,
  )
  document.body.innerHTML = out
  return document.body
}

const rows = (body: HTMLElement) =>
  [...body.querySelectorAll('li')].filter((item) => {
    const link = item.querySelector('a')
    return link !== null && /^[ru]\//.test(text(link))
  })
const dialogWith = (body: HTMLElement, words: string) =>
  [...body.querySelectorAll('dialog, [role="dialog"]')].find((item) => text(item).includes(words))
const text = (element: Element) => element.textContent ?? ''
const tabLink = (body: HTMLElement, label: string) =>
  [...body.querySelectorAll('a')].find((link) => text(link).startsWith(label))

beforeEach(() => {
  world.subscriptions = [
    community('pics'),
    community('reactjs'),
    community('aww'),
    person('spez'),
    person('fernfan'),
  ]
  world.multis = [multiView()]
  world.error = null
})

afterEach(() => {
  document.body.innerHTML = ''
})

describe('Subscriptions page', () => {
  it('has Communities and People tabs that each show their count', async () => {
    const body = await open()
    const links = [...body.querySelectorAll('a')].map((link) => text(link).trim())
    expect(links).toContain('Communities (3)')
    expect(links).toContain('People (2)')
    expect(body.querySelector('h1')?.textContent).toBe('Subscriptions')
  })

  it('lists communities first and people on their own tab, with the tab in the address', async () => {
    const communities = await open()
    expect(communities.textContent).toContain('r/pics')
    expect(communities.textContent).not.toContain('u/spez')
    expect(tabLink(communities, 'People')?.getAttribute('href')).toBe('/subreddits?tab=people')

    const onPeople = await open({ tab: 'people' })
    expect(onPeople.textContent).toContain('u/spez')
    expect(onPeople.textContent).toContain('u/fernfan')
    expect(onPeople.textContent).not.toContain('r/pics')
  })

  it('filters with a plain GET form, so it works without JavaScript', async () => {
    const body = await open({ tab: 'people', q: 'fern' })
    const form = body.querySelector('form[role="search"], search form')!
    expect(form.getAttribute('method')?.toLowerCase()).toBe('get')
    expect(form.getAttribute('action')).toBe('/subreddits')
    expect(form.querySelector<HTMLInputElement>('input[name="q"]')?.getAttribute('value')).toBe(
      'fern',
    )
    expect(form.querySelector<HTMLInputElement>('input[name="tab"]')?.value).toBe('people')
    expect(body.textContent).toContain('u/fernfan')
    expect(body.textContent).not.toContain('u/spez')
  })

  it('narrows the communities to the filter and keeps the filter on the other tab link', async () => {
    const body = await open({ q: 'react' })
    expect(body.textContent).toContain('r/reactjs')
    expect(body.textContent).not.toContain('r/pics')
    expect(tabLink(body, 'People')?.getAttribute('href')).toBe('/subreddits?tab=people&q=react')
  })

  it('asks before leaving a community or unfollowing a person, with no JavaScript needed', async () => {
    const communities = await open()
    const leave = dialogWith(communities, 'Leave r/pics?')!
    expect(leave).toBeDefined()
    expect(leave.querySelector('form') ?? leave.closest('form')).not.toBeNull()
    expect(leave.querySelector('button[type="submit"]')).not.toBeNull()
    const cancel = [...leave.querySelectorAll('button')].find(
      (button) => text(button).trim() === 'Cancel',
    )!
    expect(cancel.getAttribute('popovertarget')).toBe(leave.id)
    const opener = communities.querySelector(
      `button[popovertarget="${leave.id}"]:not([popovertargetaction])`,
    )
    expect(opener).not.toBeNull()

    const people = await open({ tab: 'people' })
    expect(dialogWith(people, 'Unfollow u/spez?')).toBeDefined()
  })

  it('offers each community a way to add it to a custom feed', async () => {
    const body = await open()
    const row = rows(body).find((item) => text(item).includes('r/pics'))!
    const menu = [...row.querySelectorAll('[role="dialog"], [popover]')].find((item) =>
      /custom feed/i.test(`${item.getAttribute('aria-label') ?? ''} ${text(item)}`),
    )
    expect(menu).toBeDefined()
    const feedForm = [...menu!.querySelectorAll('form')].find((form) => text(form).includes('News'))
    expect(feedForm).toBeDefined()
    expect(feedForm!.querySelector('button[type="submit"]')).not.toBeNull()
    const opener = row.querySelector(`button[popovertarget="${menu!.id}"]`)
    expect(opener).not.toBeNull()
  })

  it('says so when nothing matches the filter', async () => {
    const body = await open({ q: 'zzz' })
    expect(body.textContent).toContain('No matches for "zzz"')
    expect(rows(body)).toHaveLength(0)
  })

  it('says so when there are no communities or no people yet', async () => {
    world.subscriptions = []
    expect(text(await open())).toContain('No communities yet')
    expect(text(await open({ tab: 'people' }))).toContain('No people yet')
  })

  it('does not pass a failed read off as an empty list', async () => {
    world.error = new RedditApiError('boom', 500)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const body = await open()
    // The failure goes to the page's error boundary, which offers "Try again" in the browser.
    expect(body.textContent).not.toContain('No communities yet')
    expect(rows(body)).toHaveLength(0)
  })
})
