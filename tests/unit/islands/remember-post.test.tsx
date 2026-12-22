// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { RememberPost } from '@/components/islands/remember-post'

afterEach(cleanup)

describe('RememberPost', () => {
  it('writes the opened post first, as a secure cookie for the whole site', () => {
    let stored = 'other=1; rv_recent=tag.old'
    const written: string[] = []
    vi.spyOn(document, 'cookie', 'get').mockImplementation(() => stored)
    vi.spyOn(document, 'cookie', 'set').mockImplementation((value) => {
      written.push(value)
      stored = value.split(';')[0]!
    })

    const view = render(<RememberPost id="abc" reader="tag" />)

    expect(written).toEqual([
      'rv_recent=tag.abc.old; Path=/; Max-Age=2592000; Secure; SameSite=Lax',
    ])
    expect(view.container.innerHTML).toBe('')

    view.rerender(<RememberPost id="def" reader="tag" />)
    expect(written.at(-1)).toContain('rv_recent=tag.def.abc.old;')

    view.rerender(<RememberPost community="2qh1i" id="ghi" reader="tag" />)
    expect(written.at(-1)).toContain('rv_recent=tag.ghi-2qh1i.def.abc.old;')
  })
})
