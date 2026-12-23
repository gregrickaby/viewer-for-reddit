import { createFormSubmitDestinationUrl } from 'next/dist/client/form-shared'
// @vitest-environment happy-dom
import type * as Navigation from 'next/navigation'
import type { ComponentProps, ReactNode } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

interface Replace {
  replace?: boolean
}

const router = { push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), refresh: vi.fn() }
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof Navigation>()),
  usePathname: () => '/home',
  useRouter: () => router,
}))
// The App Router's `next/form` can't load outside a Next build, so this stands in for it: a
// submit goes through the router to the address Next itself would build.
vi.mock('next/form', () => ({
  default: ({ action, onSubmit, replace, ...props }: ComponentProps<'form'> & Replace) => (
    <form
      {...props}
      action={action}
      onSubmit={(event) => {
        onSubmit?.(event)
        if (event.defaultPrevented || typeof action !== 'string') return
        event.preventDefault()
        const { href } = createFormSubmitDestinationUrl(action, event.currentTarget)
        router[replace ? 'replace' : 'push'](href)
      }}
    />
  ),
}))

const { SearchBox } = await import('@/components/design/search/search-box')
const { FilterBox } = await import('@/components/design/search/filter-box')

beforeEach(() => {
  router.push.mockClear()
  router.replace.mockClear()
})
afterEach(cleanup)

/** Sends the form, and says where the router was sent. */
function submit(text: string) {
  const field = screen.getByRole<HTMLInputElement>('searchbox')
  fireEvent.input(field, { target: { value: text } })
  const stayed = !fireEvent.submit(field.form!)
  const went = [...router.push.mock.calls, ...router.replace.mock.calls].map(([address]) => {
    const url = new URL(String(address), window.location.origin)
    return url.pathname + url.search
  })
  return { stayed, went }
}

const searchBox = (
  <SearchBox action="/search">
    <input name="tab" type="hidden" value="comments & more" />
  </SearchBox>
)

const filterBox = (
  <FilterBox
    action="/subreddits"
    fields={{ tab: 'people' }}
    label="Filter people"
    placeholder="Filter people"
  />
)

describe('searching with script', () => {
  it('goes through the router to the address the form would give', () => {
    render(searchBox)
    const { stayed, went } = submit('cats & dogs #1')
    expect(went).toEqual(['/search?q=cats+%26+dogs+%231&tab=comments+%26+more'])
    expect(stayed).toBe(true)
  })

  it('filters through the router to the address the form would give', () => {
    render(filterBox)
    const { stayed, went } = submit('a+b c')
    expect(went).toEqual(['/subreddits?tab=people&q=a%2Bb+c'])
    expect(stayed).toBe(true)
  })
})

describe('searching without script', () => {
  const served = (ui: ReactNode) => {
    const root = document.createElement('div')
    root.innerHTML = renderToString(ui)
    const form = root.querySelector('form')!
    return {
      method: form.method.toLowerCase(),
      action: form.getAttribute('action'),
      fields: [...form.querySelectorAll('input')].map((input) => input.name),
    }
  }

  it('sends the search box as a GET form', () => {
    expect(served(searchBox)).toEqual({ method: 'get', action: '/search', fields: ['q', 'tab'] })
  })

  it('sends the filter box as a GET form', () => {
    expect(served(filterBox)).toEqual({
      method: 'get',
      action: '/subreddits',
      fields: ['tab', 'q'],
    })
  })
})
