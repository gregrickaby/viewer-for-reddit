import { describe, expect, it } from 'vitest'

import { Logo } from '@/components/brand/logo'
import { renderServer } from '@/tests/helpers/render-server'

describe('Logo', () => {
  it('renders a decorative mark at the given size', async () => {
    const mark = await renderServer(<Logo />)
    expect(mark).toContain('alt=""')
    expect(mark).toContain('width="40"')
    expect(mark).not.toContain('Reddit Viewer')
    expect(await renderServer(<Logo size={24} />)).toContain('width="24"')
  })
})
