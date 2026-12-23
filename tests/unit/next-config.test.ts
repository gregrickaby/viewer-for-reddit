import {
  getRedirectUrl,
  unstable_getResponseFromNextConfig,
} from 'next/experimental/testing/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import nextConfig from '@/next.config'

describe('/u/name redirects', () => {
  it('permanently redirects to /user/name', async () => {
    const response = await unstable_getResponseFromNextConfig({
      url: 'https://localhost:3000/u/spez',
      nextConfig,
    })

    expect(response.status).toBe(308)
    expect(getRedirectUrl(response)).toBe('https://localhost:3000/user/spez')
  })

  it('keeps the query string', async () => {
    const response = await unstable_getResponseFromNextConfig({
      url: 'https://localhost:3000/u/spez?tab=comments&sort=top',
      nextConfig,
    })

    expect(getRedirectUrl(response)).toBe('https://localhost:3000/user/spez?tab=comments&sort=top')
  })

  it('allows underscores and hyphens in names', async () => {
    const response = await unstable_getResponseFromNextConfig({
      url: 'https://localhost:3000/u/some_user-1',
      nextConfig,
    })

    expect(getRedirectUrl(response)).toBe('https://localhost:3000/user/some_user-1')
  })

  it('does not redirect paths outside /u/name', async () => {
    for (const path of ['/user/spez', '/u', '/r/pics', '/u/spez/extra']) {
      const response = await unstable_getResponseFromNextConfig({
        url: `https://localhost:3000${path}`,
        nextConfig,
      })

      expect(getRedirectUrl(response)).toBeNull()
    }
  })
})

describe('CSS chunks', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('are grouped by the routes that import them, so a page loads less of the others', () => {
    expect(nextConfig.experimental?.cssChunking).toMatchObject({ type: 'graph' })
  })

  // A very high cost puts nearly all the app's styles in one file, which signed-out pages load too.
  it('stop merging before signed-out pages get the signed-in app’s styles', () => {
    const chunking = nextConfig.experimental?.cssChunking as { requestCost: number }
    expect(chunking.requestCost).toBeLessThanOrEqual(200_000)
  })

  // Storybook loads this file as a build that isn't Turbopack's, and Next refuses the option there.
  it('are left alone when Storybook loads the config', async () => {
    vi.stubEnv('STORYBOOK', 'true')
    vi.resetModules()
    const { default: config } = await import('@/next.config')
    expect(config.experimental?.cssChunking).toBeUndefined()
  })
})
