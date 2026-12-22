import { describe, expect, it } from 'vitest'

import { isOwnProfile, profileSection, redditAge } from '@/lib/profile'

describe('isOwnProfile', () => {
  it('compares names without case', () => {
    expect(isOwnProfile('Fernfan', 'FERNFAN')).toBe(true)
    expect(isOwnProfile('fernfan', 'mossmaker')).toBe(false)
  })

  it('is false for a signed-out or unknown viewer', () => {
    expect(isOwnProfile(null, 'fernfan')).toBe(false)
  })
})

describe('profileSection', () => {
  it('opens the three listings by their address', () => {
    expect(profileSection(undefined, false)).toEqual({ kind: 'listing', tab: 'overview' })
    expect(profileSection('submitted', false)).toEqual({ kind: 'listing', tab: 'submitted' })
    expect(profileSection('comments', true)).toEqual({ kind: 'listing', tab: 'comments' })
  })

  it('opens Saved only on your own profile', () => {
    expect(profileSection('saved', true)).toEqual({ kind: 'saved' })
    expect(profileSection('saved', false)).toEqual({ kind: 'listing', tab: 'overview' })
  })

  it('falls back to Overview for an unknown tab', () => {
    expect(profileSection('nope', true)).toEqual({ kind: 'listing', tab: 'overview' })
    expect(profileSection(['saved', 'comments'], true)).toEqual({ kind: 'saved' })
  })
})

describe('redditAge', () => {
  const now = Date.UTC(2026, 11, 21)
  const ago = (days: number) => (now - days * 86_400_000) / 1000

  it('counts whole years', () => {
    expect(redditAge(ago(365 * 4 + 40), now)).toBe('4 y')
  })

  it('counts months under a year and days under a month', () => {
    expect(redditAge(ago(100), now)).toBe('3 mo')
    expect(redditAge(ago(12), now)).toBe('12 d')
  })

  it('never rounds the last days of a year up to 12 months', () => {
    expect(redditAge(ago(359), now)).toBe('11 mo')
    expect(redditAge(ago(360), now)).toBe('11 mo')
    expect(redditAge(ago(364), now)).toBe('11 mo')
    expect(redditAge(ago(365), now)).toBe('1 y')
  })

  it('never goes below a day', () => {
    expect(redditAge(ago(0), now)).toBe('0 d')
    expect(redditAge(ago(-3), now)).toBe('0 d')
  })
})
