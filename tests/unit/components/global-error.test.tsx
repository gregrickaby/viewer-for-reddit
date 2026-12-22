import { describe, expect, it, vi } from 'vitest'

import { renderServer } from '@/tests/helpers/render-server'

vi.mock('@datadog/browser-rum-nextjs', () => ({ addNextjsError: vi.fn() }))

const { default: GlobalError } = await import('@/app/global-error')

describe('the global error page', () => {
  it('sets the viewport itself, because it replaces the root layout that did', async () => {
    const out = await renderServer(<GlobalError error={new Error('x')} retry={vi.fn()} />)
    expect(out).toMatch(/<meta [^>]*name="viewport"/)
    expect(out).toContain('width=device-width, initial-scale=1')
  })
})
