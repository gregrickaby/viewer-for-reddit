import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { NAV_COOKIE, NAV_SCRIPT } from '@/lib/nav-cookie'

/** Runs the root layout's script against a cookie string and returns what it put on `<html>`. */
function run(cookie: string) {
  const attributes: Record<string, string> = {}
  const document = {
    cookie,
    documentElement: {
      setAttribute: (name: string, value: string) => {
        attributes[name] = value
      },
    },
  }
  new Function('document', NAV_SCRIPT)(document)
  return attributes['data-nav']
}

describe('navigation cookie', () => {
  it('restores a collapsed navigation before first paint', () => {
    expect(run(`${NAV_COOKIE}=collapsed`)).toBe('collapsed')
    expect(run(`rv_theme=dark; ${NAV_COOKIE}=collapsed; other=1`)).toBe('collapsed')
  })

  it.each([
    '',
    'rv_nav=expanded',
    'rv_nav=sideways',
    'rv_nav=collapsed-ish',
    'xrv_nav=collapsed',
    'rv_nav="><img>',
  ])('leaves the navigation expanded for the cookie %j', (cookie) => {
    expect(run(cookie)).toBe('expanded')
  })

  it('runs in the root layout, which never reads the cookie on the server', () => {
    const layout = readFileSync(path.join(process.cwd(), 'app/layout.tsx'), 'utf8')
    expect(layout).toContain('NAV_SCRIPT')
    expect(layout).not.toContain('next/headers')
  })
})
