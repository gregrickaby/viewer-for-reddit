import { describe, expect, it } from 'vitest'

const names = await import('@/lib/reddit/names')

describe('thing ids', () => {
  const long = '19ruo33ofgh8i'

  it('accept 13-character ids as well as short ones', () => {
    expect(names.isThingId(long)).toBe(true)
    expect(names.isThingId('abc')).toBe(true)
    expect(names.isVotableFullname(`t1_${long}`)).toBe(true)
    expect(names.isVotableFullname(`t3_${long}`)).toBe(true)
    expect(names.isCommentFullname(`t1_${long}`)).toBe(true)
    expect(names.isPostFullname(`t3_${long}`)).toBe(true)
  })

  it('reject junk and absurdly long ids', () => {
    const tooLong = 'a'.repeat(21)
    expect(names.isThingId(tooLong)).toBe(false)
    expect(names.isThingId('../x')).toBe(false)
    expect(names.isThingId('')).toBe(false)
    expect(names.isVotableFullname(`t1_${tooLong}`)).toBe(false)
    expect(names.isCommentFullname(`t3_${long}`)).toBe(false)
    expect(names.isPostFullname(`t1_${long}`)).toBe(false)
    expect(names.isCommentFullname('t1_')).toBe(false)
    expect(names.isCommentFullname('t1_ABC')).toBe(false)
  })
})

describe('joinedSubreddits', () => {
  it('returns one community, or each of several joined with a plus', () => {
    expect(names.joinedSubreddits('pics')).toEqual(['pics'])
    expect(names.joinedSubreddits('pics+aww')).toEqual(['pics', 'aww'])
    expect(names.joinedSubreddits('u_spez+aww_2')).toEqual(['u_spez', 'aww_2'])
  })

  it('keeps one of each community, ignoring letter case, in the order first written', () => {
    expect(names.joinedSubreddits('Pics+aww+pics+AWW')).toEqual(['Pics', 'aww'])
  })

  it.each(['', '+', 'pics+', '+pics', 'pics++aww', 'pics+ aww', 'a+b', 'pics+../aww', 'pics/aww'])(
    'refuses %j',
    (value) => {
      expect(names.joinedSubreddits(value)).toBeNull()
    },
  )

  it('refuses path tricks, encoded or not', () => {
    for (const value of [
      'pics+..%2Faww',
      'pics+aww/new',
      'pics+aww?x=1',
      'pics+aww#',
      'pics+aww\n',
    ]) {
      expect(names.joinedSubreddits(value)).toBeNull()
    }
  })

  it('takes up to the limit and refuses one more, counting repeats', () => {
    const many = (count: number) =>
      Array.from({ length: count }, (_, index) => `sub${String(index).padStart(2, '0')}`).join('+')
    expect(names.joinedSubreddits(many(names.MAX_JOINED_SUBREDDITS))).toHaveLength(
      names.MAX_JOINED_SUBREDDITS,
    )
    expect(names.joinedSubreddits(many(names.MAX_JOINED_SUBREDDITS + 1))).toBeNull()
    expect(
      names.joinedSubreddits(
        Array(names.MAX_JOINED_SUBREDDITS + 1)
          .fill('pics')
          .join('+'),
      ),
    ).toBeNull()
  })

  it('leaves isSubredditName rejecting the plus, so no other read takes a joined name', () => {
    expect(names.isSubredditName('pics+aww')).toBe(false)
  })
})

describe('memberKinds', () => {
  it.each([
    [['pics', 'aww'], 'communities'],
    [['u_spez'], 'people'],
    [['u_spez', 'pics'], 'communities and people'],
  ] as const)('names %j as %s', async (members, expected) => {
    const { memberKinds } = await import('@/lib/reddit/names')
    expect(memberKinds([...members])).toBe(expected)
  })
})
