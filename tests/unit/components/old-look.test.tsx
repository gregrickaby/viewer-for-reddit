import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

import { renderServer } from '@/tests/helpers/render-server'

vi.mock('@datadog/browser-rum-nextjs', () => ({ addNextjsError: vi.fn() }))

const { default: GlobalError } = await import('@/app/global-error')
const { default: NotFound } = await import('@/app/not-found')

const tokens = readFileSync('app/styles/redesign-tokens.css', 'utf8')

/** The first value the redesign tokens give a name. */
function token(name: string): string {
  return new RegExp(`${name}:\\s*([^;]+);`).exec(tokens)![1]!
}

describe('the last-resort error page', () => {
  it('writes out the approved colors and type, since it can load no stylesheet', async () => {
    const out = await renderServer(<GlobalError error={new Error('x')} retry={vi.fn()} />)
    for (const name of [
      '--surface-page',
      '--text-1',
      '--text-2',
      '--primary-fill',
      '--primary-fill-hover',
      '--primary-contrast',
      '--focus-ring',
    ]) {
      expect(out, name).toContain(token(name))
    }
    for (const name of ['--type-state-title', '--type-body', '--type-button']) {
      expect(out, name).toContain(token(name).replace(' var(--font-ui)', ''))
    }
  })
})

describe('the 404 page for an unknown address', () => {
  it('draws the redesign buttons, not the old ones', async () => {
    const out = await renderServer(<NotFound />)
    const classOf = (href: string) => {
      const link = out
        .match(/<a [^>]*>/g)!
        .find((tag) => tag.includes(`href="${href}"`) && tag.includes('button'))
      return /class="([^"]*)"/.exec(link ?? '')?.[1]
    }
    // Module class names are unscoped here: these are the design `ButtonLink`'s.
    expect(classOf('/')).toBe('button primary link lg')
    expect(classOf('/about')).toBe('button secondary link lg')
  })
})
