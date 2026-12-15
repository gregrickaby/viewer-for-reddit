import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`)
  }),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
  unstable_rethrow: vi.fn(),
}))

const { handleReadError } = await import('@/lib/reddit/read-errors')
const errors = await import('@/lib/reddit/errors')
const {
  isMultiMember,
  isMultiName,
  isSubredditName,
  isUsername,
  isCommentFullname,
  isPostFullname,
  isVotableFullname,
  memberUsername,
  profileMember,
} = await import('@/lib/reddit/names')

describe('handleReadError', () => {
  it('signs out, 404s, returns forbidden reasons, and rethrows the rest', () => {
    expect(() => handleReadError(new errors.RedditAuthError())).toThrow(
      'NEXT_REDIRECT /api/auth/signout?reason=expired',
    )
    expect(() => handleReadError(new errors.RedditNotFoundError())).toThrow('NEXT_NOT_FOUND')
    expect(handleReadError(new errors.RedditForbiddenError('private'))).toBe('private')
    const other = new errors.RedditRateLimitError(5)
    expect(() => handleReadError(other)).toThrow(other)
  })
})

describe('names', () => {
  it('caps the id part of a fullname at 12 characters', () => {
    const ok = 'a'.repeat(12)
    const long = 'a'.repeat(13)
    expect([
      isVotableFullname(`t3_${ok}`),
      isVotableFullname(`t3_${long}`),
      isCommentFullname(`t1_${ok}`),
      isCommentFullname(`t1_${long}`),
      isPostFullname(`t3_${ok}`),
      isPostFullname(`t3_${long}`),
    ]).toEqual([true, false, true, false, true, false])
  })

  it('accepts a profile subreddit named after a username, and nothing else new', () => {
    expect(isSubredditName('u_Word-Word-1234')).toBe(true)
    expect(isSubredditName('u_a-very-long-username-x')).toBe(false)
    expect(isSubredditName('u_a b')).toBe(false)
    expect(isSubredditName('u_spez/x')).toBe(false)
    expect(isSubredditName('a-b-c')).toBe(false)
    expect(isSubredditName('pics-')).toBe(false)
  })

  it('validates what goes into API paths', () => {
    expect([isSubredditName('pics'), isSubredditName('a'), isSubredditName('a/b')]).toEqual([
      true,
      false,
      false,
    ])
    expect([isUsername('spez'), isUsername('x'), isUsername('bad name')]).toEqual([
      true,
      false,
      false,
    ])
    expect([isMultiName('news_2'), isMultiName('n'), isMultiName('../x')]).toEqual([
      true,
      false,
      false,
    ])
    expect([
      isMultiMember('pics'),
      isMultiMember('u_spez'),
      isMultiMember('u_funsized-fucktoy'),
      isMultiMember('u_'),
      isMultiMember('u_a b'),
      isMultiMember('../x'),
    ]).toEqual([true, true, true, false, false, false])
    expect([profileMember('spez'), memberUsername('u_spez'), memberUsername('pics')]).toEqual([
      'u_spez',
      'spez',
      null,
    ])
    expect([
      isVotableFullname('t3_abc'),
      isVotableFullname('t1_abc'),
      isVotableFullname('t5_abc'),
    ]).toEqual([true, true, false])
  })
})
