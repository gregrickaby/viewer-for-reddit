import { describe, expect, it } from 'vitest'

import { Logo } from '@/components/brand/logo'
import { Wordmark } from '@/components/brand/wordmark'
import { SITE } from '@/lib/site'
import { renderServer } from '@/tests/helpers/render-server'

describe('Wordmark', () => {
  it('draws the name, with the site name as hidden text and no script', async () => {
    const mark = await renderServer(<Wordmark />)
    expect(mark).toContain(`<span class="visually-hidden">${SITE.name}</span>`)
    expect(mark).toContain('aria-hidden="true"')
    expect(mark).not.toContain('<script')
  })
})

describe('Logo', () => {
  it('renders a decorative mark at the given size', async () => {
    const mark = await renderServer(<Logo />)
    expect(mark).toContain('alt=""')
    expect(mark).toContain('width="40"')
    expect(mark).not.toContain('Reddit Viewer')
    expect(await renderServer(<Logo size={24} />)).toContain('width="24"')
  })
})
