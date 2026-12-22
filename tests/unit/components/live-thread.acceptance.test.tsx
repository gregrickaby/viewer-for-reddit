// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { LiveEventView, LiveUpdateView } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'
import { html } from '@/tests/helpers/views'

const CURSOR = 'LiveUpdate_6603ce62-b094-11f1-94e4-7ec5abe59ad0'

const world = {
  event: null as unknown as LiveEventView,
  updates: [] as LiveUpdateView[],
  after: null as string | null,
}

const eventView = (overrides: Partial<LiveEventView> = {}): LiveEventView => ({
  id: 'abc1234567',
  title: 'Big Match',
  description: html('<p>Scores and news</p>'),
  resources: null,
  live: true,
  viewers: 12,
  nsfw: false,
  createdUtc: 1_700_000_000,
  ...overrides,
})
const update = (name: string, overrides: Partial<LiveUpdateView> = {}): LiveUpdateView => ({
  name,
  author: 'alice',
  body: html('<p>Goal</p>'),
  createdUtc: 1_700_000_000,
  stricken: false,
  ...overrides,
})

vi.mock('@/lib/reddit/live', () => ({
  getLiveEvent: vi.fn(async () => world.event),
  getLiveUpdates: vi.fn(async () => ({ items: world.updates, after: world.after, before: null })),
}))
vi.mock('@/lib/request-time', () => ({ requestTime: vi.fn(async () => 1_700_003_600_000) }))
vi.mock('@/app/actions/live', () => ({ pollLive: vi.fn(), loadOlderLive: vi.fn() }))
vi.mock('next/navigation', () => ({
  redirect: vi.fn(),
  notFound: vi.fn(),
  unstable_rethrow: vi.fn(),
  usePathname: () => '/live/abc1234567',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}))

const { default: LivePage } = await import('@/app/(app)/live/[id]/page')

async function open(search: Record<string, string> = {}) {
  document.body.innerHTML = await renderServer(
    <LivePage
      params={Promise.resolve({ id: 'abc1234567' })}
      searchParams={Promise.resolve(search)}
    />,
  )
  return document.body
}
const text = (element: Element) => element.textContent ?? ''

beforeEach(() => {
  world.event = eventView()
  world.updates = [update('LiveUpdate_a'), update('LiveUpdate_b')]
  world.after = null
})

afterEach(() => {
  document.body.innerHTML = ''
})

describe('Live thread', () => {
  it('shows the title, the notes, and the updates with their authors', async () => {
    const body = await open()
    expect(body.querySelector('h1')?.textContent).toBe('Big Match')
    expect(text(body)).toContain('Scores and news')
    expect(text(body)).toContain('Goal')
    expect(body.querySelector('a[href="/user/alice"]')).not.toBeNull()
  })

  it('says it is live and how many people are watching', async () => {
    expect(text(await open())).toMatch(/Live\s*·\s*12 viewers/)
  })

  it('says one viewer in the singular', async () => {
    world.event = eventView({ viewers: 1 })
    expect(text(await open())).toMatch(/1 viewer(?!s)/)
  })

  it('says the thread has ended instead of showing a live count', async () => {
    world.event = eventView({ live: false, viewers: null })
    const body = await open()
    expect(text(body)).toContain('This live thread has ended.')
    expect(text(body)).not.toMatch(/viewers?\b/)
  })

  it('marks a struck update as "Struck"', async () => {
    world.updates = [update('LiveUpdate_a'), update('LiveUpdate_b', { stricken: true, body: null })]
    const body = await open()
    expect(text(body).match(/Struck/g)).toHaveLength(1)
  })

  it('does not mark ordinary updates as struck', async () => {
    expect(text(await open())).not.toContain('Struck')
  })

  it('says so when the thread has no updates yet', async () => {
    world.updates = []
    expect(text(await open())).toMatch(/no updates yet/i)
  })

  it('links to older updates with a plain link, and to the latest from an older page', async () => {
    world.after = CURSOR
    const latest = await open()
    const older = [...latest.querySelectorAll('a')].find((link) => text(link) === 'Older updates')
    expect(older?.getAttribute('href')).toBe(`/live/abc1234567?after=${CURSOR}`)

    const page = await open({ after: CURSOR })
    const hrefs = [...page.querySelectorAll('nav[aria-label="Pages"] a')].map((link) =>
      link.getAttribute('href'),
    )
    expect(hrefs).toEqual(['/live/abc1234567', `/live/abc1234567?after=${CURSOR}`])
  })

  it('has no older link on the last page', async () => {
    const body = await open({ after: CURSOR })
    expect(text(body)).not.toContain('Older updates')
  })
})
