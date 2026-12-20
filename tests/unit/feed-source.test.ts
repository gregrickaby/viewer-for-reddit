import { describe, expect, it } from 'vitest'

import { isCommunityFeed, isPseudoSubreddit, usesListingFeed } from '@/lib/feed-source'

describe('isPseudoSubreddit', () => {
  it('knows Popular and All in any letter case, and no other community', () => {
    expect(['popular', 'ALL', 'Popular'].every(isPseudoSubreddit)).toBe(true)
    expect(isPseudoSubreddit('reactjs')).toBe(false)
    expect(isPseudoSubreddit('popular+all')).toBe(false)
  })
})

describe('usesListingFeed', () => {
  it('is true for Home, Popular, All, every multi and a single community', () => {
    expect(usesListingFeed({ type: 'home' })).toBe(true)
    expect(usesListingFeed({ type: 'subreddit', name: 'Popular' })).toBe(true)
    expect(usesListingFeed({ type: 'subreddit', name: 'reactjs' })).toBe(true)
    expect(usesListingFeed({ type: 'multi', owner: 'alice', name: 'one' })).toBe(true)
  })

  it('is false for several communities joined with a plus', () => {
    expect(usesListingFeed({ type: 'subreddit', name: 'reactjs+webdev' })).toBe(false)
  })
})

describe('isCommunityFeed', () => {
  it('is true for a real community', () => {
    expect(isCommunityFeed({ type: 'subreddit', name: 'reactjs' })).toBe(true)
  })

  it('is false for Popular, All, Home and every multi', () => {
    expect(isCommunityFeed({ type: 'subreddit', name: 'Popular' })).toBe(false)
    expect(isCommunityFeed({ type: 'subreddit', name: 'all' })).toBe(false)
    expect(isCommunityFeed({ type: 'subreddit', name: 'reactjs+webdev' })).toBe(false)
    expect(isCommunityFeed({ type: 'home' })).toBe(false)
    expect(isCommunityFeed({ type: 'multi', owner: 'alice', name: 'one' })).toBe(false)
  })
})
