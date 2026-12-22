import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  absoluteTime,
  compactNumber,
  dateOnly,
  duration,
  isoTime,
  plural,
  timeAgo,
} from '@/lib/format'

describe('compactNumber', () => {
  it.each([
    [0, '0'],
    [950, '950'],
    [-12, '-12'],
    [999, '999'],
    [1000, '1K'],
    [1200, '1.2K'],
    [1204, '1.2K'],
    [12_345, '12.3K'],
    [999_949, '999.9K'],
    [999_950, '1M'],
    [1_000_000, '1M'],
    [2_100_000, '2.1M'],
    [34_000, '34K'],
    [1_500_000, '1.5M'],
  ])('%d → %s', (value, expected) => {
    expect(compactNumber(value)).toBe(expected)
  })
})

describe('timestamps and plurals', () => {
  it('formats ISO times in UTC', () => {
    expect(isoTime(0)).toBe('1970-01-01T00:00:00.000Z')
  })

  it('pluralizes compact counts', () => {
    expect(plural(1, 'comment')).toBe('1 comment')
    expect(plural(0, 'comment')).toBe('0 comments')
    expect(plural(2300, 'comment')).toBe('2.3K comments')
    expect(plural(1204, 'upvote')).toBe('1.2K upvotes')
  })
})

describe('absoluteTime', () => {
  const utc = (iso: string) => Date.parse(iso) / 1000

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it.each([
    ['2026-12-15T01:18:00Z', 'Dec 15, 2026, 1:18 AM UTC'],
    ['1970-01-01T00:00:00Z', 'Jan 1, 1970, 12:00 AM UTC'],
    ['2026-06-05T12:00:00Z', 'Jun 5, 2026, 12:00 PM UTC'],
    ['2026-03-09T23:05:59Z', 'Mar 9, 2026, 11:05 PM UTC'],
    ['2025-12-31T23:59:59Z', 'Dec 31, 2025, 11:59 PM UTC'],
    ['2026-01-01T00:00:00Z', 'Jan 1, 2026, 12:00 AM UTC'],
  ])('%s → %s', (iso, expected) => {
    expect(absoluteTime(utc(iso))).toBe(expected)
  })

  it("doesn't depend on the runtime's date formatting", () => {
    // WebKit's ICU joins date and time with " at "; newer ICU puts U+202F before AM/PM.
    const webkit = 'Dec 15, 2026 at 1:18\u202fAM'
    // `format` is a getter that returns a bound function, so stub the getter.
    const proto = Intl.DateTimeFormat.prototype as unknown as Record<'format', unknown>
    vi.spyOn(proto, 'format', 'get').mockReturnValue(() => webkit)
    vi.spyOn(Intl.DateTimeFormat.prototype, 'formatToParts').mockReturnValue([
      { type: 'literal', value: webkit },
    ])
    expect(absoluteTime(utc('2026-12-15T01:18:00Z'))).toBe('Dec 15, 2026, 1:18 AM UTC')
  })
})

describe('dateOnly', () => {
  const utc = (iso: string) => Date.parse(iso) / 1000

  it.each([
    ['2022-03-03T01:18:00Z', 'March 3, 2022'],
    ['2022-03-03T23:59:59Z', 'March 3, 2022'],
    ['1970-01-01T00:00:00Z', 'January 1, 1970'],
    ['2025-12-31T23:59:59Z', 'December 31, 2025'],
    ['2026-01-01T00:00:00Z', 'January 1, 2026'],
  ])('%s → %s', (iso, expected) => {
    expect(dateOnly(utc(iso))).toBe(expected)
  })
})

describe('waitTime', () => {
  it('counts seconds, rounded up, then minutes', async () => {
    const { waitTime } = await import('@/lib/format')
    expect(waitTime(1)).toBe('1 second')
    expect(waitTime(0)).toBe('1 second')
    expect(waitTime(41.2)).toBe('42 seconds')
    expect(waitTime(119)).toBe('119 seconds')
    expect(waitTime(121)).toBe('3 minutes')
    expect(waitTime(600)).toBe('10 minutes')
  })
})

const NOW = 1_800_000_000_000
const ago = (seconds: number) => timeAgo(NOW / 1000 - seconds, NOW)
const MIN = 60
const HOUR = 3600
const DAY = 86_400

describe('timeAgo', () => {
  it.each([
    [0, 'just now'],
    [59, 'just now'],
    [45 * DAY, '1 mo. ago'],
    [800 * DAY, '2 yr. ago'],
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

describe('duration', () => {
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
    expect(duration(seconds)).toBe(text)
  })
})

describe('countdownTime', () => {
  it('counts seconds, then minutes and seconds', async () => {
    const { countdownTime } = await import('@/lib/format')
    expect(countdownTime(1)).toBe('1 second')
    expect(countdownTime(119)).toBe('119 seconds')
    expect(countdownTime(120)).toBe('2 minutes')
    expect(countdownTime(121)).toBe('2 minutes 1 second')
    expect(countdownTime(599.2)).toBe('10 minutes')
    expect(countdownTime(245)).toBe('4 minutes 5 seconds')
  })
})
