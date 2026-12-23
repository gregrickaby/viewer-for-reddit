import { beforeEach, vi } from 'vitest'

import { clearProcessMaps } from '@/lib/reddit/process-map'

// Deterministic fake configuration for unit tests. `lib/env.ts` parses process.env on import,
// so these must be set before any module under test loads.
Object.assign(process.env, {
  BASE_URL: 'https://localhost:3000',
  REDDIT_CLIENT_ID: 'test-client-id',
  REDDIT_CLIENT_SECRET: 'test-client-secret',
  REDDIT_REDIRECT_URI: 'https://localhost:3000/api/auth/callback/reddit',
  SESSION_SECRET: 'test-session-secret-that-is-at-least-32-chars',
  USER_AGENT: 'web-app:viewer-for-reddit:test (by u/test)',
  REDDIT_API_BASE: 'https://oauth.reddit.test',
  REDDIT_WWW_BASE: 'https://www.reddit.test',
})

// `next/font` is compiled away by Next, so a test that renders the signed-out shell needs a stand-in.
vi.mock('next/font/google', () => ({
  Reddit_Mono: () => ({ variable: 'font-mono-var' }),
  Reddit_Sans: () => ({ variable: 'font-sans-var' }),
}))

// The App Router's `next/form` can't load outside a Next build.
vi.mock('next/form', async () => ({
  default: (await import('@/tests/helpers/next-form')).TestForm,
}))

// What the server keeps about a reader between requests starts empty in every test.
beforeEach(() => clearProcessMaps('reader-cache', 'recent-subscriptions'))
