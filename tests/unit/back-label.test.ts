import { describe, expect, it } from 'vitest'

import { backLabel, isPostPath, postIdOf, stepsBeforePost } from '@/lib/back-label'

describe('backLabel', () => {
  it('names the feeds and pages a post is opened from', () => {
    expect(backLabel('/home')).toBe('Home')
    expect(backLabel('/saved')).toBe('Saved')
    expect(backLabel('/search')).toBe('Search')
    expect(backLabel('/active')).toBe('Active threads')
    expect(backLabel('/subreddits')).toBe('Subscriptions')
    expect(backLabel('/multis')).toBe('Custom feeds')
    expect(backLabel('/settings')).toBe('Settings')
  })

  it('names communities, custom feeds, profiles, and live threads by their address', () => {
    expect(backLabel('/r/aww')).toBe('r/aww')
    expect(backLabel('/r/aww/search')).toBe('Search')
    expect(backLabel('/r/aww/')).toBe('r/aww')
    expect(backLabel('/m/cats')).toBe('m/cats')
    expect(backLabel('/multis/cats')).toBe('m/cats')
    expect(backLabel('/user/spez/m/cats')).toBe('m/cats')
    expect(backLabel('/user/spez')).toBe('u/spez')
    expect(backLabel('/live/xyz')).toBe('Live thread')
  })

  it('decodes an encoded name, and keeps one that will not decode', () => {
    expect(backLabel('/r/%C3%A9t%C3%A9')).toBe('r/été')
    expect(backLabel('/r/100%')).toBe('r/100%')
  })

  it('names another post', () => {
    expect(backLabel('/r/aww/comments/xyz/a_post')).toBe('Post')
  })

  it('has no label for pages outside the signed-in app', () => {
    expect(backLabel('/')).toBeNull()
    expect(backLabel('/about')).toBeNull()
    expect(backLabel('/r')).toBeNull()
    expect(backLabel('/r/aww/about')).toBeNull()
  })

  it('tells the same post apart from other pages', () => {
    expect(isPostPath('/r/aww/comments/abc/a_post', 'abc')).toBe(true)
    expect(isPostPath('/r/aww/comments/abc/a_post/c1/', 'abc')).toBe(true)
    expect(isPostPath('/r/aww/comments/xyz/a_post', 'abc')).toBe(false)
    expect(isPostPath('/r/aww', 'abc')).toBe(false)
  })

  it('reads the post id from a post address, and nothing from any other page', () => {
    expect(postIdOf('/r/aww/comments/abc/a_post')).toBe('abc')
    expect(postIdOf('/r/aww/comments/abc')).toBe('abc')
    expect(postIdOf('/r/aww/comments/abc/a_post/c1/')).toBe('abc')
    expect(postIdOf('/r/aww')).toBeNull()
    expect(postIdOf('/r/aww/comments')).toBeNull()
    expect(postIdOf('/user/spez/comments/abc')).toBeNull()
    expect(postIdOf('/')).toBeNull()
  })

  describe('stepsBeforePost', () => {
    const origin = 'https://example.test'
    const entry = (path: string, sameDocument = true) => ({ url: origin + path, sameDocument })
    const post = (search = '') => entry(`/r/aww/comments/abc/a_post${search}`)

    it("counts back past the post's own entries to the page before it", () => {
      const entries = [entry('/home'), post(), post('?sort=new'), post('?sort=top')]
      expect(stepsBeforePost(entries, 3, 'abc', origin)).toBe(3)
      expect(stepsBeforePost([entry('/home'), post()], 1, 'abc', origin)).toBe(1)
    })

    it('gives null when the page before is another document, another site, or missing', () => {
      expect(stepsBeforePost([entry('/home', false), post()], 1, 'abc', origin)).toBeNull()
      expect(
        stepsBeforePost(
          [{ url: 'https://elsewhere.test/', sameDocument: true }, post()],
          1,
          'abc',
          origin,
        ),
      ).toBeNull()
      expect(
        stepsBeforePost([{ url: null, sameDocument: true }, post()], 1, 'abc', origin),
      ).toBeNull()
      expect(stepsBeforePost([post(), post('?sort=new')], 1, 'abc', origin)).toBeNull()
      expect(stepsBeforePost([post()], 0, 'abc', origin)).toBeNull()
    })
  })
})
