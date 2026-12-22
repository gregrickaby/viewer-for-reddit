import { describe, expect, it } from 'vitest'

import { cookieOptions, OAUTH_COOKIE, sealOAuthState } from '@/lib/auth/cookies'
import { safeNext } from '@/lib/auth/next-param'

describe('safeNext', () => {
  it.each([
    ['/saved', '/saved'],
    ['/r/nextjs?sort=top&t=week', '/r/nextjs?sort=top&t=week'],
    ['/r/pics/comments/abc/slug#c-def', '/r/pics/comments/abc/slug#c-def'],
    ['/user/spez', '/user/spez'],
  ])('keeps same-origin path %s', (input, expected) => {
    expect(safeNext(input)).toBe(expected)
  })

  it.each([
    null,
    undefined,
    '',
    'saved',
    'https://evil.com',
    'http://evil.com/home',
    '//evil.com',
    '///evil.com',
    '/\\evil.com',
    '\\\\evil.com',
    '/%2F%2Fevil.com',
    '%2F%2Fevil.com',
    '/%5Cevil.com',
    'javascript:alert(1)',
    '/\tevil.com',
    '/%0a/evil.com',
    '/%E0%A4%A', // malformed escape
  ])('rejects %j', (input) => {
    expect(safeNext(input)).toBe('/home')
  })

  it.each(['/..//example.org/x', '/.//example.org', '/%2e%2e//example.org', '/a/..//example.org'])(
    'rejects %j after normalizing',
    (input) => {
      expect(safeNext(input)).toBe('/home')
    },
  )

  it('keeps a query string on a normalized path', () => {
    expect(safeNext('/a/../r/pics?sort=top')).toBe('/r/pics?sort=top')
  })

  it('uses the provided fallback', () => {
    expect(safeNext('//evil.com', '/saved')).toBe('/saved')
  })
})

describe('safeNext: addresses that act on the session', () => {
  it.each([
    '/api/auth/signout',
    '/API/auth/signout',
    '/%61pi/auth/signout',
    '/api%2Fauth%2Fsignout',
    '/%2561pi/auth/signout',
    `/%${'25'.repeat(500)}61pi/auth/signout`,
    '/x/../api/auth/login',
    '/api',
    '/signout',
    '/SignOut?x=1',
    '/signout/',
    '/%73ignout',
  ])('rejects %j', (input) => {
    expect(safeNext(input)).toBe('/home')
  })

  it.each(['/r/api/about', '/signouts'])('keeps %s', (input) => {
    expect(safeNext(input)).toBe(input)
  })
})

describe('safeNext: length', () => {
  /** What the browser is sent, attributes and all: it drops a cookie over 4096 bytes. */
  async function cookieLength(next: string) {
    const value = await sealOAuthState({ state: 's'.repeat(43), next: safeNext(next) })
    const { maxAge } = cookieOptions(600, '/api/auth')
    return `${OAUTH_COOKIE}=${value}; Path=/api/auth; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=lax`
      .length
  }

  it.each([100, 2000, 2048, 2049, 5000, 20_000])(
    'keeps the sign-in cookie under 4 KB for an address of %i characters',
    async (length) => {
      expect(await cookieLength(`/r/${'a'.repeat(length - 3)}`)).toBeLessThan(4096)
      expect(await cookieLength(`/search?q=${'a'.repeat(length - 10)}`)).toBeLessThan(4096)
    },
  )

  it('drops the query of an address that is too long, then the whole address', () => {
    expect(safeNext(`/search?q=${'a'.repeat(5000)}`)).toBe('/search')
    expect(safeNext(`/r/${'a'.repeat(5000)}`)).toBe('/home')
  })
})
