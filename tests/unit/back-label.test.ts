import { describe, expect, it } from 'vitest'

import { backLabel, isPostPath } from '@/lib/back-label'

describe('backLabel', () => {
  it('names the feeds and pages a post is opened from', () => {
    expect(backLabel('/home')).toBe('Home')
    expect(backLabel('/saved')).toBe('Saved')
    expect(backLabel('/search')).toBe('Search')
    expect(backLabel('/active')).toBe('Active threads')
    expect(backLabel('/subreddits')).toBe('Subscriptions')
    expect(backLabel('/multis')).toBe('Multireddits')
    expect(backLabel('/settings')).toBe('Settings')
  })

  it('names communities, multireddits, profiles, and live threads by their address', () => {
    expect(backLabel('/r/aww')).toBe('r/aww')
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
})
