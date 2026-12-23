import { describe, expect, it, vi } from 'vitest'

import { generateMetadata } from '@/app/(public)/shared-post/[id]/page'

const mocks = vi.hoisted(() => ({ calls: [] as string[] }))

vi.mock('next/cache', () => ({ io: async () => void mocks.calls.push('io') }))
vi.mock('@/components/site/sign-in-screen', () => ({ SignInScreen: () => null }))
vi.mock('@/lib/reddit/link-card', () => ({
  getLinkCard: async () => {
    mocks.calls.push('card')
    return 'general'
  },
}))

describe("a shared post's metadata", () => {
  it('leaves the prerender before the card reads the clock', async () => {
    await generateMetadata({
      params: Promise.resolve({ id: 'abc' }),
      searchParams: Promise.resolve({}),
    })
    expect(mocks.calls).toEqual(['io', 'card'])
  })
})
