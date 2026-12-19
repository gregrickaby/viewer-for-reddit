import { describe, expect, it } from 'vitest'

import { isPseudoSubreddit, usesListingFeed } from '@/lib/feed-source'

describe('isPseudoSubreddit', () => {
  it('knows Popular and All in any letter case, and no other community', () => {
    expect(['popular', 'ALL', 'Popular'].every(isPseudoSubreddit)).toBe(true)
    expect(isPseudoSubreddit('reactjs')).toBe(false)
    expect(isPseudoSubreddit('popular+all')).toBe(false)
  })
})

describe('usesListingFeed', () => {
  it('is true for Home, Popular, All and every multi', () => {
    expect(usesListingFeed({ type: 'home' })).toBe(true)
    expect(usesListingFeed({ type: 'subreddit', name: 'Popular' })).toBe(true)
    expect(usesListingFeed({ type: 'subreddit', name: 'all' })).toBe(true)
    expect(usesListingFeed({ type: 'multi', owner: 'alice', name: 'one' })).toBe(true)
  })

  it('is false for a community or several joined with a plus', () => {
    expect(usesListingFeed({ type: 'subreddit', name: 'reactjs' })).toBe(false)
    expect(usesListingFeed({ type: 'subreddit', name: 'reactjs+webdev' })).toBe(false)
  })
})
