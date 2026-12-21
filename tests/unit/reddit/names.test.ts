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
