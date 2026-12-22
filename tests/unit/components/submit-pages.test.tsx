import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { renderServer } from '@/tests/helpers/render-server'

// The pages' own output only: what Reddit is read for stays unrendered.
vi.mock('@/components/submit/submit-screen', () => ({
  SubmitAnywhere: () => null,
  SubmitTo: () => null,
}))
vi.mock('@/components/islands/feed-error', () => ({
  FeedError: ({ children }: { children: ReactNode }) => children,
}))

const { default: SubmitPage } = await import('@/app/(app)/submit/page')
const { default: CommunitySubmitPage } = await import('@/app/(app)/r/[subreddit]/submit/page')

const notes = (html: string) => html.split('Posting images or video needs JavaScript.').length - 1

describe('the create-post pages without script', () => {
  it('say files need JavaScript, once, outside what streams in', async () => {
    expect(notes(await renderServer(<SubmitPage />))).toBe(1)
    const page = (
      <CommunitySubmitPage
        params={Promise.resolve({ subreddit: 'pics' })}
        searchParams={Promise.resolve({})}
      />
    )
    expect(notes(await renderServer(page))).toBe(1)
  })
})
