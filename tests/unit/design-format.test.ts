import { describe, expect, it } from 'vitest'

import { designCount, designDuration, designPlural, designTimeAgo } from '@/lib/design-format'

const NOW = 1_800_000_000_000
const ago = (seconds: number) => designTimeAgo(NOW / 1000 - seconds, NOW)
const MIN = 60
const HOUR = 3600
const DAY = 86_400

describe('designTimeAgo', () => {
  it.each([
    [0, 'just now'],
    [59, 'just now'],
    [MIN, '1 min. ago'],
    [59 * MIN, '59 min. ago'],
    [59 * MIN + 59, '59 min. ago'],
    [HOUR, '1 hr. ago'],
    [3 * HOUR, '3 hr. ago'],
    [23 * HOUR + 59 * MIN, '23 hr. ago'],
    [DAY, '1 day ago'],
    [2 * DAY, '2 days ago'],
    [29 * DAY, '29 days ago'],
    [30 * DAY, '1 mo. ago'],
    [90 * DAY, '3 mo. ago'],
    [364 * DAY, '12 mo. ago'],
    [365 * DAY, '1 yr. ago'],
    [3 * 365 * DAY, '3 yr. ago'],
  ])('reads %d seconds as %s', (seconds, text) => {
    expect(ago(seconds)).toBe(text)
  })

  it('reads a time in the future as just now', () => {
    expect(ago(-500)).toBe('just now')
  })
})

describe('designCount', () => {
  it.each([
    [0, '0'],
    [999, '999'],
    [1000, '1K'],
    [1204, '1.2K'],
    [12_345, '12.3K'],
    [999_949, '999.9K'],
    [999_950, '1M'],
    [1_000_000, '1M'],
    [2_100_000, '2.1M'],
    [-5, '-5'],
  ])('writes %d as %s', (value, text) => {
    expect(designCount(value)).toBe(text)
  })
})

describe('designPlural', () => {
  it('uses the singular for exactly one', () => {
    expect(designPlural(1, 'comment')).toBe('1 comment')
    expect(designPlural(0, 'comment')).toBe('0 comments')
    expect(designPlural(1204, 'upvote')).toBe('1.2K upvotes')
  })
})

describe('designDuration', () => {
  it.each([
    [0, '0:00'],
    [7, '0:07'],
    [37, '0:37'],
    [600, '10:00'],
    [3599, '59:59'],
    [3600, '1:00:00'],
    [3723, '1:02:03'],
    [37.9, '0:37'],
  ])('writes %s seconds as %s', (seconds, text) => {
    expect(designDuration(seconds)).toBe(text)
  })
})
