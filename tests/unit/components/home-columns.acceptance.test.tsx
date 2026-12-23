import { Window } from 'happy-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { PageColumns } from '@/components/design/shell/page-columns'
import scroll from '@/components/design/ui/scroller.module.css'
import type { PostView } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'
import { postView } from '@/tests/helpers/views'

const state = {
  ids: [] as string[],
  posts: [] as PostView[],
}
vi.mock('@/lib/reddit/recent', () => ({
  getRecentIds: vi.fn(async () => state.ids),
  getRecentPosts: vi.fn(async () => state.posts),
}))
vi.mock('@/lib/settings', () => ({
  getSettings: vi.fn(async () => ({ blurNsfw: false })),
}))
vi.mock('@/lib/request-time', () => ({ requestTime: vi.fn(async () => 1_700_003_600_000) }))
vi.mock('@/app/actions/recent', () => ({ clearRecentPosts: vi.fn() }))

const { HomeColumns } = await import('@/components/feed/home-columns')

const show = () =>
  renderServer(
    <HomeColumns>
      <p>The feed</p>
    </HomeColumns>,
    { progressiveChunkSize: Infinity },
  )

const parse = (html: string) => new new Window().DOMParser().parseFromString(html, 'text/html')

const sideColumn = (html: string) => {
  const column = parse(html).querySelector('[data-page-columns]')?.lastElementChild
  if (!column) throw new Error('no side column')
  return column
}

beforeEach(() => {
  state.ids = ['abc']
  state.posts = [postView()]
})

describe("Home's side column", () => {
  it('scrolls with the approved scrollbar beside recent posts', async () => {
    expect(scroll.scroller).toEqual(expect.stringMatching(/.+/))
    const column = sideColumn(await show())
    expect(column.querySelector('[aria-label="Recent posts"]')).not.toBeNull()
    expect(column.classList.contains(scroll.scroller!)).toBe(true)
  })

  it('keeps the scrollbar, and the feed, with no recent posts', async () => {
    expect(scroll.scroller).toEqual(expect.stringMatching(/.+/))
    state.ids = []
    const html = await show()
    expect(parse(html).body.textContent).toContain('The feed')
    const column = sideColumn(html)
    expect(column.querySelector('[aria-label="Recent posts"]')).toBeNull()
    expect(column.classList.contains(scroll.scroller!)).toBe(true)
  })
})

describe("another page's side column", () => {
  it('has no scrollbar of its own', async () => {
    expect(scroll.scroller).toEqual(expect.stringMatching(/.+/))
    const column = sideColumn(
      await renderServer(
        <PageColumns sidebar={<h2>About</h2>}>
          <p>Post</p>
        </PageColumns>,
      ),
    )
    expect(column.textContent).toBe('About')
    expect(column.classList.contains(scroll.scroller!)).toBe(false)
  })
})
