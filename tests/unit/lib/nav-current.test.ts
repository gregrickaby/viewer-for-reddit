import { describe, expect, it } from 'vitest'

import { currentHref } from '@/lib/nav-current'

const HREFS = ['/home', '/r/popular', '/r/all', '/r/pics', '/m/news', '/user/greg']

describe('currentHref', () => {
  it('finds the link at the address', () => {
    expect(currentHref('/home', HREFS)).toBe('/home')
    expect(currentHref('/r/pics', HREFS)).toBe('/r/pics')
  })

  it('finds the link a page sits under, and not one that only shares a prefix', () => {
    expect(currentHref('/r/pics/comments/abc/title', HREFS)).toBe('/r/pics')
    expect(currentHref('/user/greg/m/news', HREFS)).toBe('/user/greg')
    expect(currentHref('/r/picsandmore', HREFS)).toBeNull()
  })

  it('prefers the deepest link', () => {
    expect(currentHref('/user/greg/m/news', ['/user/greg', '/user/greg/m/news'])).toBe(
      '/user/greg/m/news',
    )
  })

  it('ignores case, a trailing slash, the query and the fragment', () => {
    expect(currentHref('/r/PICS/', HREFS)).toBe('/r/pics')
    expect(currentHref('/home', ['/Home?x=1#top'])).toBe('/Home?x=1#top')
  })

  it('is null for an unknown address, a missing one, and links that leave the site', () => {
    expect(currentHref('/settings', HREFS)).toBeNull()
    expect(currentHref(null, HREFS)).toBeNull()
    expect(currentHref('', HREFS)).toBeNull()
    expect(currentHref('/', ['https://example.com/'])).toBeNull()
  })

  it('treats the root link as the home page only', () => {
    expect(currentHref('/', ['/'])).toBe('/')
    expect(currentHref('/home', ['/'])).toBeNull()
  })
})
