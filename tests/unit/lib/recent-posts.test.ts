import { describe, expect, it } from 'vitest'

import {
  addRecent,
  parseEntries,
  recentCookie,
  rememberedIds,
  RECENT_MAX,
} from '@/lib/recent-posts'

const READER = 'abcDEF_123-xyz'

/** The reader's post ids, newest first. */
const parseRecent = (value: string | undefined, reader: string) =>
  parseEntries(value, reader).map(({ id }) => id)

describe('parseEntries', () => {
  it('reads the ids of this reader, newest first', () => {
    expect(parseRecent(`${READER}.abc.def`, READER)).toEqual(['abc', 'def'])
  })

  it.each([
    ['a missing cookie', undefined],
    ['an empty cookie', ''],
    ["another reader's cookie", 'someoneElse.abc'],
    ['no ids', READER],
    ['a path in an id', `${READER}.abc.../me`],
    ['a fullname', `${READER}.t3_abc`],
    ['an empty id', `${READER}.abc.`],
    ['a repeated id', `${READER}.abc.abc`],
    [
      'more ids than are kept',
      `${READER}.${Array.from({ length: 11 }, (_, i) => `a${i}`).join('.')}`,
    ],
    ['an oversized value', `${READER}.${'a'.repeat(5000)}`],
  ])('ignores %s', (_name, value) => {
    expect(parseRecent(value, READER)).toEqual([])
  })
})

describe('addRecent', () => {
  it('puts the opened post first, without repeating it', () => {
    expect(addRecent(`${READER}.abc.def`, READER, 'def')).toBe(`${READER}.def.abc`)
  })

  it(`keeps the last ${RECENT_MAX}`, () => {
    let value: string | undefined
    for (let index = 0; index < RECENT_MAX + 3; index += 1) {
      value = addRecent(value, READER, `p${index}`)
    }
    const ids = parseRecent(value, READER)
    expect(ids).toHaveLength(RECENT_MAX)
    expect(ids[0]).toBe('p12')
    expect(ids.at(-1)).toBe('p3')
  })

  it("starts over from another reader's list", () => {
    expect(addRecent('someoneElse.abc', READER, 'def')).toBe(`${READER}.def`)
  })
})

describe('community ids', () => {
  it('keeps each community id beside its post id, and reads an old entry without one', () => {
    const value = addRecent(`${READER}.abc`, READER, 'def', '2qh1i')
    expect(value).toBe(`${READER}.def-2qh1i.abc`)
    expect(parseEntries(value, READER)).toEqual([{ id: 'def', community: '2qh1i' }, { id: 'abc' }])
    expect(parseRecent(value, READER)).toEqual(['def', 'abc'])
  })

  it('moves a reopened post first without repeating it', () => {
    expect(addRecent(`${READER}.abc.def-s1`, READER, 'def', 's1')).toBe(`${READER}.def-s1.abc`)
  })

  it('leaves out a community id that is not one', () => {
    expect(addRecent(undefined, READER, 'abc', '../me')).toBe(`${READER}.abc`)
  })

  it.each([
    ['a path', `${READER}.abc-../me`],
    ['an empty one', `${READER}.abc-`],
    ['a fullname', `${READER}.abc-t5_x`],
    ['two of them', `${READER}.abc-a-b`],
    ['a repeated post', `${READER}.abc-a.abc-b`],
  ])('ignores a value whose community id is %s', (_name, value) => {
    expect(parseEntries(value, READER)).toEqual([])
  })

  it('holds ten of the longest entries', () => {
    let value: string | undefined
    for (let index = 0; index < RECENT_MAX; index += 1) {
      const id = `${index}`.padStart(20, 'a')
      value = addRecent(value, 'r'.repeat(22), id, id)
    }
    expect(parseEntries(value, 'r'.repeat(22))).toHaveLength(RECENT_MAX)
  })
})

describe('reading the cookie in the browser', () => {
  it('finds the value among the other cookies', () => {
    expect(recentCookie('a=1; rv_recent=tag.abc; b=2')).toBe('tag.abc')
    expect(recentCookie('a=1')).toBeUndefined()
  })

  it('names the remembered posts, whoever they belong to', () => {
    expect(rememberedIds('tag.def-s1.abc')).toBe('def.abc')
    expect(rememberedIds(undefined)).toBe('')
  })
})
