import { describe, expect, it } from 'vitest'

import { addRecent, parseRecent, RECENT_MAX } from '@/lib/recent-posts'

const READER = 'abcDEF_123-xyz'

describe('parseRecent', () => {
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
