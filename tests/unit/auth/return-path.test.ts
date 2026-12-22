import type * as React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeCookieJar } from '@/tests/helpers/cookie-jar'

const jar = { current: fakeCookieJar() }

// `cache()` keeps one value per request while a page renders. Anywhere else, a Server Action
// included, it remembers nothing.
const rendering = vi.hoisted(() => ({ on: true }))
vi.mock('react', async (original) => ({
  ...(await original<typeof React>()),
  cache: <T>(load: () => T) => {
    let kept: { value: T } | undefined
    return () => (rendering.on ? (kept ??= { value: load() }).value : load())
  },
}))
vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => jar.current),
  headers: vi.fn(async () => new Headers({ 'x-rv-path': '/r/pics?sort=top' })),
}))
vi.mock('next/cache', () => ({ io: vi.fn(async () => {}) }))

const { requireAuth } = await import('@/lib/auth/session')
const { handleReadError } = await import('@/lib/reddit/read-errors')
const { runAction } = await import('@/lib/actions/run-action')
const { RedditAuthError } = await import('@/lib/reddit/errors')

const TARGET = '/api/auth/signout?reason=expired&next=%2Fr%2Fpics%3Fsort%3Dtop'
const toTarget = { digest: expect.stringContaining(`;${TARGET};`) }

beforeEach(() => {
  rendering.on = true
  jar.current = fakeCookieJar()
})

describe('an ended session remembers the page', () => {
  it('when an action finds no session', async () => {
    rendering.on = false
    await expect(requireAuth()).rejects.toMatchObject(toTarget)
  })

  it('when there is no session at all', async () => {
    await expect(requireAuth()).rejects.toMatchObject(toTarget)
  })

  it('when a page read is rejected', async () => {
    await requireAuth().catch(() => {})
    expect(() => handleReadError(new RedditAuthError())).toThrow(
      expect.objectContaining(toTarget) as unknown as Error,
    )
  })

  it('when an action is rejected', async () => {
    rendering.on = false
    await expect(
      runAction(async () => {
        throw new RedditAuthError()
      }),
    ).rejects.toMatchObject(toTarget)
  })
})
