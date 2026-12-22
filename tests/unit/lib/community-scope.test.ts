import { describe, expect, it } from 'vitest'

import { communityPlace } from '@/lib/community-scope'

describe('communityPlace', () => {
  it('is the community of its page, its posts, its submit page and its search', () => {
    for (const path of ['/r/nfl', '/r/nfl/', '/r/nfl/comments/abc/a_post', '/r/nfl/submit']) {
      expect(communityPlace(path)).toEqual({ name: 'nfl', searching: false })
    }
    expect(communityPlace('/r/nfl/search')).toEqual({ name: 'nfl', searching: true })
  })

  it('is nothing for feeds, joined or bad names, profiles and other pages', () => {
    for (const path of [
      '/home',
      '/search',
      '/r/popular',
      '/r/All',
      '/r/pics+aww',
      '/r/pics%2Baww',
      '/r/a',
      '/r/u_spez',
      '/r/nfl/wiki',
      '/user/spez',
    ]) {
      expect(communityPlace(path), path).toBeNull()
    }
  })
})
