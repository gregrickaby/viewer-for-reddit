// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { SearchSuggestion } from '@/components/design/search/search-box'
import type { ActionResult } from '@/lib/actions/result'

type Result = ActionResult<SearchSuggestion[]>
const suggestCommunities = vi.fn<(input: unknown) => Promise<Result>>()
vi.mock('@/app/actions/search', () => ({ suggestCommunities }))
const nav = { pathname: '/home', params: new URLSearchParams() }
vi.mock('next/navigation', () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => nav.params,
}))

const { SiteSearch } = await import('@/components/islands/site-search')
const { setCommunityIcons } = await import('@/lib/browser/community-icons')

const row = (name: string): SearchSuggestion => ({ href: `/r/${name}`, name, detail: null })
const answer = (...names: string[]): Result => ({ ok: true, data: names.map(row) })
const failure: Result = { ok: false, error: { code: 'UNKNOWN', message: 'Something went wrong.' } }

const field = () => screen.getByRole('combobox')
const listed = () =>
  screen
    .queryAllByRole('option')
    .map((option) => option.textContent ?? '')
    .join('|')

async function type(value: string) {
  await act(async () => {
    fireEvent.input(field(), { target: { value } })
  })
}
async function wait(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

beforeEach(() => {
  nav.pathname = '/home'
  nav.params = new URLSearchParams()
  vi.useFakeTimers()
  suggestCommunities.mockReset()
  suggestCommunities.mockResolvedValue(answer('pics'))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('SiteSearch', () => {
  it('asks for no suggestions once the search is sent, until the next typing', async () => {
    render(<SiteSearch />)
    await type('cats')
    await wait(100)
    await act(async () => {
      fireEvent.submit(field().closest('form')!)
    })
    await wait(1000)
    expect(suggestCommunities).not.toHaveBeenCalled()

    await type('cat')
    await wait(300)
    expect(suggestCommunities).toHaveBeenCalledExactlyOnceWith('cat')
  })

  it('drops the suggestions for older text when a search is sent', async () => {
    render(<SiteSearch />)
    await act(async () => fireEvent.click(field()))
    await type('cat')
    await wait(300)
    expect(listed()).toContain('pics')

    await type('cats')
    await act(async () => {
      fireEvent.submit(field().closest('form')!)
    })
    await act(async () => fireEvent.click(field()))
    expect(listed()).not.toContain('pics')

    await type('cat')
    await wait(300)
    expect(suggestCommunities).toHaveBeenLastCalledWith('cat')
    expect(suggestCommunities).toHaveBeenCalledTimes(2)
  })

  it('keeps the suggestions for the text that was sent', async () => {
    render(<SiteSearch />)
    await act(async () => fireEvent.click(field()))
    await type('cat')
    await wait(300)
    await act(async () => {
      fireEvent.submit(field().closest('form')!)
    })
    await act(async () => fireEvent.click(field()))
    expect(listed()).toContain('pics')
  })

  describe('when the query changes without a search being sent', () => {
    const on = (q: string) => {
      nav.pathname = '/search'
      nav.params = new URLSearchParams({ q })
    }
    const open = () => act(async () => fireEvent.click(field()))
    const send = () =>
      act(async () => {
        fireEvent.submit(field().closest('form')!)
      })

    beforeEach(() => {
      suggestCommunities.mockImplementation(async (text) => answer(`found-${String(text)}`))
    })

    /** Searches "dogs" from the "cats" results, with whatever `before` leaves pending. */
    async function searchDogs(before: () => Promise<void>) {
      on('cats')
      const view = render(<SiteSearch />)
      await type('dogs')
      await before()
      await send()
      on('dogs')
      view.rerender(<SiteSearch />)
      return async () => {
        on('cats')
        view.rerender(<SiteSearch />)
        await open()
      }
    }

    it('drops the list for the other query, as on Back', async () => {
      const back = await searchDogs(() => wait(300))
      await open()
      expect(listed()).toContain('found-dogs')

      await back()
      expect(listed()).not.toContain('found-dogs')
    })

    it('drops an answer still on its way, and a timer', async () => {
      let finish!: (result: Result) => void
      suggestCommunities.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)))
      on('cats')
      const view = render(<SiteSearch />)
      await type('dogs')
      await wait(300)
      await type('dogsx')
      on('owls')
      view.rerender(<SiteSearch />)
      await act(async () => finish(answer('found-dogs')))
      await wait(1000)
      await open()
      expect(listed()).not.toContain('found-dogs')
      expect(suggestCommunities).toHaveBeenCalledExactlyOnceWith('dogs')
    })

    it('keeps the list that is for the new query', async () => {
      await searchDogs(() => wait(300))
      await open()
      expect(listed()).toContain('found-dogs')
    })
  })

  it('is the search box, posting to /search', () => {
    const { container } = render(<SiteSearch />)
    expect(container.querySelector('form')?.getAttribute('action')).toBe('/search')
    expect(field()).toBeTruthy()
  })

  it('is empty away from the results page, whatever the address says', () => {
    nav.params = new URLSearchParams('q=pics&tab=people')
    const { container } = render(<SiteSearch />)
    expect((field() as HTMLInputElement).value).toBe('')
    expect(container.querySelector('input[name="tab"]')).toBeNull()
  })

  it('shows the query on the results page and keeps a tab other than the first', () => {
    nav.pathname = '/search'
    nav.params = new URLSearchParams('q=typescript&tab=posts')
    const { container } = render(<SiteSearch />)
    expect((field() as HTMLInputElement).value).toBe('typescript')
    expect(container.querySelector<HTMLInputElement>('input[name="tab"]')?.value).toBe('posts')
  })

  it('keeps Communities for an old community cursor with no tab', () => {
    nav.pathname = '/search'
    nav.params = new URLSearchParams('q=plants&after=t5_prev')
    const { container } = render(<SiteSearch />)
    expect(container.querySelector<HTMLInputElement>('input[name="tab"]')?.value).toBe(
      'communities',
    )
  })

  it('sends no tab for the first one, and replaces typed text when the query changes', () => {
    nav.pathname = '/search'
    nav.params = new URLSearchParams('q=one&tab=all')
    const { container, rerender } = render(<SiteSearch />)
    expect(container.querySelector('input[name="tab"]')).toBeNull()
    nav.params = new URLSearchParams('q=two')
    rerender(<SiteSearch />)
    expect((field() as HTMLInputElement).value).toBe('two')
  })

  it('asks once, 300ms after the last keystroke', async () => {
    render(<SiteSearch />)
    await type('p')
    await wait(200)
    await type('pi')
    await wait(200)
    expect(suggestCommunities).not.toHaveBeenCalled()
    await wait(100)
    expect(suggestCommunities).toHaveBeenCalledTimes(1)
    expect(suggestCommunities).toHaveBeenCalledWith('pi')
    expect(listed()).toContain('r/pics')
  })

  it('shows no answer before the first one arrives', async () => {
    suggestCommunities.mockReturnValue(new Promise(() => {}))
    render(<SiteSearch />)
    await type('pi')
    await wait(300)
    expect(screen.queryAllByRole('option')).toHaveLength(1)
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('keeps the last list while a newer answer is on its way', async () => {
    render(<SiteSearch />)
    await type('pi')
    await wait(300)
    suggestCommunities.mockReturnValue(new Promise(() => {}))
    await type('pic')
    await wait(300)
    expect(listed()).toContain('r/pics')
  })

  it('drops an answer that is not for the newest text', async () => {
    let first!: (result: Result) => void
    suggestCommunities.mockImplementationOnce(() => new Promise<Result>((r) => (first = r)))
    render(<SiteSearch />)
    await type('pi')
    await wait(300)
    suggestCommunities.mockResolvedValueOnce(answer('newer'))
    await type('pic')
    await wait(300)
    await act(async () => first(answer('older')))
    expect(listed()).toContain('r/newer')
    expect(listed()).not.toContain('r/older')
  })

  it('drops an answer that arrives after the text was cleared', async () => {
    let late!: (result: Result) => void
    suggestCommunities.mockImplementationOnce(() => new Promise<Result>((r) => (late = r)))
    render(<SiteSearch />)
    await type('pi')
    await wait(300)
    await type('')
    await act(async () => late(answer('stale')))
    await type('x')
    expect(listed()).not.toContain('r/stale')
  })

  it('asks nothing for empty or blank text, and cancels a waiting ask', async () => {
    render(<SiteSearch />)
    await type('pi')
    await wait(200)
    await type('')
    await wait(500)
    await type('   ')
    await wait(500)
    expect(suggestCommunities).not.toHaveBeenCalled()
  })

  it('goes back to no answer when cleared', async () => {
    render(<SiteSearch />)
    await type('pi')
    await wait(300)
    await type('')
    await type('p')
    expect(screen.getByRole('status').textContent).toBe('')
    expect(listed()).not.toContain('r/pics')
  })

  it('does not ask again for the same trimmed text', async () => {
    render(<SiteSearch />)
    await type('pi')
    await wait(300)
    await type('pi ')
    await wait(300)
    await type(' pi')
    await wait(300)
    expect(suggestCommunities).toHaveBeenCalledTimes(1)
  })

  it('asks again once the text differs', async () => {
    render(<SiteSearch />)
    await type('pi')
    await wait(300)
    await type('pic')
    await wait(300)
    expect(suggestCommunities).toHaveBeenCalledTimes(2)
  })

  it('goes back to no answer when an ask for the newest text fails, and asks again for it', async () => {
    render(<SiteSearch />)
    await type('pi')
    await wait(300)
    suggestCommunities.mockResolvedValue(failure)
    await type('pic')
    await wait(300)
    expect(screen.getByRole('status').textContent).toBe('')
    expect(listed()).not.toContain('r/pics')
    await type('pi')
    await type('pic')
    await wait(300)
    expect(suggestCommunities).toHaveBeenCalledTimes(3)
  })

  it('treats a rejected promise as no answer', async () => {
    suggestCommunities.mockRejectedValue(new Error('network'))
    render(<SiteSearch />)
    await type('zzz')
    await wait(300)
    expect(screen.getByRole('status').textContent).toBe('')
    expect(listed()).not.toContain('r/pics')
    await type('zzz ')
    await type('zzzz')
    await wait(300)
    expect(suggestCommunities).toHaveBeenCalledTimes(2)
  })

  it('changes nothing when an ask for older text fails', async () => {
    let first!: (result: Result) => void
    suggestCommunities.mockImplementationOnce(() => new Promise<Result>((r) => (first = r)))
    render(<SiteSearch />)
    await type('pi')
    await wait(300)
    suggestCommunities.mockResolvedValueOnce(answer('newer'))
    await type('pic')
    await wait(300)
    await act(async () => first(failure))
    expect(listed()).toContain('r/newer')
  })

  describe('with an ask in flight', () => {
    let first!: (result: Result) => void
    let reject!: (error: Error) => void
    async function startSlow() {
      suggestCommunities.mockImplementationOnce(
        () =>
          new Promise<Result>((resolve, no) => {
            first = resolve
            reject = no
          }),
      )
      const view = render(<SiteSearch />)
      await type('a')
      await wait(300)
      expect(suggestCommunities).toHaveBeenCalledTimes(1)
      return view
    }

    it('sends only the newest text typed meanwhile, once it settles', async () => {
      await startSlow()
      await type('ab')
      await wait(300)
      await type('abc')
      await wait(300)
      expect(suggestCommunities).toHaveBeenCalledTimes(1)
      await act(async () => first(answer('x')))
      expect(suggestCommunities).toHaveBeenCalledTimes(2)
      expect(suggestCommunities).toHaveBeenLastCalledWith('abc')
    })

    it('sends nothing more when the box is cleared', async () => {
      await startSlow()
      await type('ab')
      await wait(300)
      await type('')
      await act(async () => first(answer('x')))
      await wait(500)
      expect(suggestCommunities).toHaveBeenCalledTimes(1)
    })

    it('sends nothing more after unmount', async () => {
      const view = await startSlow()
      await type('ab')
      await wait(300)
      view.unmount()
      await act(async () => first(answer('x')))
      await wait(500)
      expect(suggestCommunities).toHaveBeenCalledTimes(1)
    })

    it('sends the remembered text after a rejection', async () => {
      await startSlow()
      await type('ab')
      await wait(300)
      await act(async () => reject(new Error('timeout')))
      expect(suggestCommunities).toHaveBeenCalledTimes(2)
      expect(suggestCommunities).toHaveBeenLastCalledWith('ab')
    })

    it('does not ask again for text that was just answered', async () => {
      await startSlow()
      await type('ab')
      await wait(300)
      await type('a')
      await wait(300)
      await act(async () => first(answer('x')))
      expect(suggestCommunities).toHaveBeenCalledTimes(1)
    })
  })

  it('asks nothing after unmount', async () => {
    const { unmount } = render(<SiteSearch />)
    await type('pi')
    await wait(100)
    unmount()
    await wait(500)
    expect(suggestCommunities).not.toHaveBeenCalled()
  })
})

describe('SiteSearch with an ended session', () => {
  it('lists nothing and stops asking', async () => {
    suggestCommunities.mockResolvedValue({
      ok: false,
      error: { code: 'SIGNED_OUT', message: 'Reddit needs you to sign in again.' },
    })
    render(<SiteSearch />)
    await type('pi')
    await wait(300)
    await type('pics')
    await wait(1000)
    expect(listed()).toBe('Search for "pics"')
    expect(suggestCommunities).toHaveBeenCalledTimes(1)
  })
})

describe('after a failed ask, or a chosen row', () => {
  it('asks again for text whose list a later failure took away', async () => {
    suggestCommunities.mockResolvedValueOnce(answer('pics')).mockResolvedValueOnce(failure)
    suggestCommunities.mockResolvedValue(answer('pics'))
    render(<SiteSearch />)
    await type('pi')
    await wait(300)
    await type('pic')
    await wait(300)
    await type('pi')
    await wait(300)
    expect(suggestCommunities).toHaveBeenCalledTimes(3)
  })

  it('empties the field on a new page away from the results', async () => {
    nav.pathname = '/home'
    const { rerender } = render(<SiteSearch />)
    await type('pic')
    nav.pathname = '/r/pics'
    rerender(<SiteSearch />)
    await wait(10)
    expect((field() as HTMLInputElement).value).toBe('')
    nav.pathname = '/home'
  })
})

describe('NSFW pictures in the suggestions', () => {
  it.each([
    [true, 1],
    [false, 0],
  ])('are blurred under the blur setting (%s)', async (blurNsfw, blurred) => {
    suggestCommunities.mockResolvedValue({
      ok: true,
      data: [{ ...row('pics'), nsfw: true, src: 'https://i.redd.it/a.png' }],
    })
    render(<SiteSearch blurNsfw={blurNsfw} />)
    await type('pic')
    await wait(300)
    expect(document.querySelectorAll('.blurred img')).toHaveLength(blurred)
  })
})

describe('SiteSearch in a community', () => {
  const form = () => document.querySelector('form')!
  const chip = (name = 'nfl') =>
    screen.queryByRole('button', {
      name: `Remove r/${name} filter and expand search to all of Reddit`,
    })

  it('searches the community of the page, until the chip is removed', () => {
    nav.pathname = '/r/nfl/comments/abc/a_post'
    render(<SiteSearch />)
    expect(form().getAttribute('action')).toBe('/r/nfl/search')
    expect(field().getAttribute('placeholder')).toBe('Search in r/nfl')
    fireEvent.click(chip()!)
    expect(form().getAttribute('action')).toBe('/search')
    expect(chip()).toBeNull()
    expect(document.activeElement).toBe(field())
  })

  it('points the "Search for" row at the community', async () => {
    nav.pathname = '/r/nfl'
    render(<SiteSearch />)
    await type('draft')
    expect(screen.getAllByRole('option')[0]!.getAttribute('href')).toBe('/r/nfl/search?q=draft')
  })

  it('follows client navigation, and Back brings a removed chip back', () => {
    nav.pathname = '/r/nfl'
    const { rerender } = render(<SiteSearch />)
    fireEvent.click(chip()!)
    nav.pathname = '/r/pics'
    rerender(<SiteSearch />)
    expect(form().getAttribute('action')).toBe('/r/pics/search')
    nav.pathname = '/r/nfl'
    rerender(<SiteSearch />)
    expect(chip()).toBeTruthy()
    nav.pathname = '/home'
    rerender(<SiteSearch />)
    expect(form().getAttribute('action')).toBe('/search')
    expect(chip()).toBeNull()
  })

  it('shows the query on the community results page, with no tab', () => {
    nav.pathname = '/r/nfl/search'
    nav.params = new URLSearchParams('q=draft&tab=people')
    const { container } = render(<SiteSearch />)
    expect((field() as HTMLInputElement).value).toBe('draft')
    expect(chip()).toBeTruthy()
    expect(container.querySelector('input[name="tab"]')).toBeNull()
  })

  it("draws the community's picture from the sidebar's list, whatever the case", () => {
    nav.pathname = '/r/NFL'
    render(<SiteSearch />)
    expect(chip('NFL')!.querySelector('img')).toBeNull()
    act(() =>
      setCommunityIcons([
        { name: 'nfl', icon: 'https://styles.redditmedia.com/nfl.png', blurred: false },
      ]),
    )
    expect(chip('NFL')!.querySelector('img')?.getAttribute('src')).toContain('nfl.png')
    act(() => setCommunityIcons([]))
  })
})
