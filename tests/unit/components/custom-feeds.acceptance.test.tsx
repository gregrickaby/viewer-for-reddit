// @vitest-environment happy-dom
import type * as Navigation from 'next/navigation'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { MultiView, SubredditView } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'
import { multiView, subredditView } from '@/tests/helpers/views'

const world = {
  multis: [] as MultiView[],
  multi: multiView(),
  multiError: null as unknown,
  subscriptions: [] as SubredditView[],
}

vi.mock('@/lib/reddit/reads', () => ({
  getMyMultis: vi.fn(async () => world.multis),
  getMySubscriptions: vi.fn(async () => world.subscriptions),
}))
vi.mock('@/lib/reddit/multis', () => ({
  getMulti: vi.fn(async () => {
    if (world.multiError) throw world.multiError
    return world.multi
  }),
}))
vi.mock('@/app/actions/multis', () => ({
  createMultiForm: vi.fn(),
  updateMultiForm: vi.fn(),
  addToMultiForm: vi.fn(),
  deleteMultiForm: vi.fn(),
  setMembership: vi.fn(),
}))
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof Navigation>()),
  usePathname: () => '/multis',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
}))

const { default: ListPage, metadata } = await import('@/app/(app)/multis/page')
const { default: EditPage } = await import('@/app/(app)/multis/[multi]/page')
const { AddToMultiMenu } = await import('@/components/multi/add-to-multi-menu')
const { RedditForbiddenError } = await import('@/lib/reddit/errors')

async function show(node: React.ReactNode) {
  document.body.innerHTML = await renderServer(node)
  return document.body
}
const list = () => show(<ListPage />)
const edit = () =>
  show(<EditPage params={Promise.resolve({ multi: 'news' })} searchParams={Promise.resolve({})} />)

const text = (element: Element) => element.textContent ?? ''
const field = (scope: ParentNode, name: string) =>
  scope.querySelector<HTMLInputElement>(`[name="${name}"]`)
const formWith = (scope: ParentNode, name: string, value?: string) =>
  [...scope.querySelectorAll('form')].find((form) => {
    const control = field(form, name)
    return control !== null && (value === undefined || control.getAttribute('value') === value)
  })
const memberForms = (body: HTMLElement, member: 'true' | 'false') =>
  [...body.querySelectorAll('form')].filter(
    (form) =>
      field(form, 'member')?.getAttribute('value') === member &&
      field(form, 'subreddit')?.getAttribute('type') === 'hidden',
  )

beforeEach(() => {
  world.multis = [
    multiView(),
    multiView({
      name: 'solo',
      displayName: 'Solo',
      href: '/m/solo',
      subreddits: ['a'],
      visibility: 'public',
    }),
    multiView({ name: 'shared', displayName: 'Shared', href: '/user/x/m/shared', canEdit: false }),
  ]
  world.multi = multiView({ descriptionMd: 'World news' })
  world.multiError = null
  world.subscriptions = [
    subredditView({ name: 'aww', fullname: 't5_aww' }),
    subredditView({ name: 'news', fullname: 't5_news' }),
  ]
})

afterEach(() => {
  document.body.innerHTML = ''
})

describe('Custom feeds list', () => {
  it('lists each feed with its size and who can see it, and links to the ones you can edit', async () => {
    const body = await list()
    expect(text(body)).toContain('News')
    expect(text(body)).toMatch(/2\s*communities\s*·\s*Private/)
    expect(text(body)).toMatch(/1\s*community\s*·\s*Public/)
    const hrefs = [...body.querySelectorAll('a')].map((link) => link.getAttribute('href'))
    expect(hrefs).toContain('/multis/news')
    expect(hrefs).toContain('/multis/solo')
    expect(hrefs).not.toContain('/multis/shared')
    expect(hrefs).toContain('/user/x/m/shared')
  })

  it('has a create form with a name and a description', async () => {
    const body = await list()
    const form = formWith(body, 'displayName')!
    expect(form).toBeDefined()
    expect(field(form, 'displayName')?.hasAttribute('required')).toBe(true)
    expect(form.querySelector('textarea[name="description"]')).not.toBeNull()
    expect(form.querySelector('button')).not.toBeNull()
  })

  it('says so when there are no feeds yet, and still offers the create form', async () => {
    world.multis = []
    const body = await list()
    expect(text(body)).toMatch(/no custom feeds/i)
    expect(formWith(body, 'displayName')).toBeDefined()
  })

  it('shows why Reddit refused the list', async () => {
    const { getMyMultis } = await import('@/lib/reddit/reads')
    vi.mocked(getMyMultis).mockRejectedValueOnce(new RedditForbiddenError('unknown'))
    expect(text(await list())).toContain("Reddit won't show this")
  })
})

describe('Custom feed editor', () => {
  it('edits the name, description and visibility in one form', async () => {
    const body = await edit()
    const form = formWith(body, 'visibility')!
    expect(field(form, 'displayName')?.getAttribute('value')).toBe('News')
    expect(form.querySelector('textarea[name="description"]')?.textContent).toBe('World news')
    const radios = [...form.querySelectorAll<HTMLInputElement>('input[name="visibility"]')]
    expect(radios.map((radio) => radio.value).sort()).toEqual(['hidden', 'private', 'public'])
    expect(radios.find((radio) => radio.checked)?.value).toBe('private')
  })

  it('adds a community by its typed name, in a form that submits without JavaScript', async () => {
    const body = await edit()
    const addForm = [...body.querySelectorAll('form')].find(
      (item) => item.querySelector('input[name="subreddit"]:not([type="hidden"])') !== null,
    )!
    expect(addForm).toBeDefined()
    expect(field(addForm, 'multi')?.getAttribute('value')).toBe('news')
    expect(field(addForm, 'subreddit')?.hasAttribute('required')).toBe(true)
    expect(addForm.querySelector('button[type="submit"], button:not([type])')).not.toBeNull()
  })

  it('removes a community with a form of its own, one per member', async () => {
    const body = await edit()
    const removers = memberForms(body, 'false')
    expect(removers).toHaveLength(2)
    const first = removers[0]!
    expect(field(first, 'multi')?.getAttribute('value')).toBe('news')
    expect(field(first, 'subreddit')?.getAttribute('value')).toBe('news')
    expect(first.querySelector('button[type="submit"]')).not.toBeNull()
  })

  it('adds a suggested community from your subscriptions with a form of its own', async () => {
    const body = await edit()
    const adders = memberForms(body, 'true')
    expect(adders).toHaveLength(1)
    expect(field(adders[0]!, 'multi')?.getAttribute('value')).toBe('news')
    expect(field(adders[0]!, 'subreddit')?.getAttribute('value')).toBe('aww')
    expect(adders[0]!.querySelector('button[type="submit"]')).not.toBeNull()
  })

  it('asks before deleting, names the feed, and needs no JavaScript to open or cancel', async () => {
    const body = await edit()
    const dialog = [...body.querySelectorAll('[role="dialog"]')].find((item) =>
      text(item).includes("Delete News? This can't be undone."),
    )!
    expect(dialog).toBeDefined()
    const cancel = [...dialog.querySelectorAll('button')].find(
      (button) => text(button).trim() === 'Cancel',
    )!
    expect(cancel.getAttribute('popovertarget')).toBe(dialog.id)
    expect(
      body.querySelector(`button[popovertarget="${dialog.id}"]:not([popovertargetaction])`),
    ).not.toBeNull()
    const form = dialog.querySelector('form')!
    expect(field(form, 'name')?.getAttribute('value')).toBe('news')
    expect(form.querySelector('button[type="submit"], button:not([type])')).not.toBeNull()
  })

  it("explains a feed you can't edit", async () => {
    world.multiError = new RedditForbiddenError('unknown')
    expect(text(await edit())).toMatch(/won't let you edit/)
  })
})

describe('Words', () => {
  const pages: [string, () => Promise<HTMLElement>][] = [
    ['the list', list],
    ['the editor', edit],
    [
      'the "+ Multi" menu',
      () => show(<AddToMultiMenu label="r/pics" member="pics" multis={world.multis} />),
    ],
    [
      'the "+ Multi" menu with no feeds',
      () => show(<AddToMultiMenu label="r/pics" member="pics" multis={[]} />),
    ],
  ]

  it.each(pages)('never says "multireddit" on %s, even in labels', async (_, open) => {
    const body = await open()
    expect(body.innerHTML).not.toMatch(/multireddit/i)
  })

  it('names them custom feeds in the page titles', async () => {
    expect(String(metadata.title)).not.toMatch(/multireddit/i)
    const { generateMetadata } = await import('@/app/(app)/multis/[multi]/page')
    const edited = await generateMetadata({
      params: Promise.resolve({ multi: 'news' }),
      searchParams: Promise.resolve({}),
    } as never)
    expect(JSON.stringify(edited)).not.toMatch(/multireddit/i)
  })

  it('never says it when the feed cannot be edited', async () => {
    world.multiError = new RedditForbiddenError('unknown')
    expect((await edit()).innerHTML).not.toMatch(/multireddit/i)
  })
})
