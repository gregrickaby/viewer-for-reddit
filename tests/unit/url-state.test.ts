import { describe, expect, it } from 'vitest'

import {
  COMMENT_SORTS,
  expandMoreHref,
  feedKey,
  HOME_SORTS,
  href,
  LISTING_SORTS,
  MAX_MORE_IDS,
  nextMoreToken,
  nextHref,
  PAGE_SIZE,
  pageOffset,
  parseFeedQuery,
  parseText,
  parseThreadQuery,
  pick,
  prevHref,
  PROFILE_SORTS,
  PROFILE_TABS,
  SAVED_TYPES,
  searchTab,
  sortHref,
  SUBSCRIPTION_TABS,
  threadSortHref,
  usesTimeRange,
} from '@/lib/url-state'

describe('parseFeedQuery', () => {
  it('defaults everything', () => {
    expect(parseFeedQuery({})).toEqual({
      sort: 'best',
      t: 'week',
      after: null,
      before: null,
      count: 0,
    })
    expect(parseFeedQuery({}, LISTING_SORTS).sort).toBe('hot')
  })

  it('reads valid values and the first of repeated ones', () => {
    expect(
      parseFeedQuery({ sort: ['top', 'new'], t: 'week', after: 't3_abc', count: '25' }),
    ).toEqual({ sort: 'top', t: 'week', after: 't3_abc', before: null, count: 25 })
  })

  it('falls back on anything unexpected', () => {
    expect(
      parseFeedQuery(
        { sort: 'best', t: 'decade', after: 'javascript:', before: 'x', count: '-3' },
        LISTING_SORTS,
      ),
    ).toEqual({ sort: 'hot', t: 'week', after: null, before: null, count: 0 })
    expect(parseFeedQuery({ count: '1.5' }).count).toBe(0)
    expect(parseFeedQuery({ count: '20000' }).count).toBe(0)
  })

  it('takes one cursor at a time, preferring after', () => {
    expect(parseFeedQuery({ after: 't3_a', before: 't3_b' })).toMatchObject({
      after: 't3_a',
      before: null,
    })
    expect(parseFeedQuery({ before: 't3_b' })).toMatchObject({ after: null, before: 't3_b' })
  })
})

describe('offsets and keys', () => {
  const base = parseFeedQuery({})

  it('knows how many items precede the page', () => {
    expect(pageOffset(base)).toBe(0)
    expect(pageOffset({ ...base, after: 't3_a', count: 50 })).toBe(50)
    // A `before` jump carries "first index + 1".
    expect(pageOffset({ ...base, before: 't3_a', count: 51 })).toBe(25)
    expect(pageOffset({ ...base, before: 't3_a', count: 3 })).toBe(0)
  })

  it('keys the visible page by sort, range, and cursor', () => {
    expect(feedKey(base)).toBe('best:-:first')
    expect(feedKey({ ...base, sort: 'top', t: 'week', after: 't3_a' })).toBe('top:week:t3_a')
    expect(usesTimeRange('top')).toBe(true)
    expect(usesTimeRange('hot')).toBe(false)
  })
})

describe('hrefs', () => {
  const home = parseFeedQuery({})

  it('leaves the default sort and irrelevant ranges out of URLs', () => {
    expect(sortHref('/home', 'best', 'day', 'best')).toBe('/home')
    expect(sortHref('/home', 'new', 'week', 'best')).toBe('/home?sort=new')
    expect(sortHref('/r/pics', 'top', 'week', 'hot')).toBe('/r/pics?sort=top&t=week')
  })

  it('moves forward with after and a running count', () => {
    expect(nextHref('/home', home, 't3_z', 'best')).toBe(`/home?after=t3_z&count=${PAGE_SIZE}`)
    const top = { ...home, sort: 'top' as const, t: 'all' as const, after: 't3_a', count: 25 }
    expect(nextHref('/r/pics', top, 't3_z', 'hot')).toBe(
      '/r/pics?sort=top&t=all&after=t3_z&count=50',
    )
  })

  it('moves back with before, or to the first page when that is where it lands', () => {
    const page3 = { ...home, after: 't3_b', count: 50 }
    expect(prevHref('/home', page3, 't3_first', 'best')).toBe('/home?before=t3_first&count=51')
    const page2 = { ...home, sort: 'new' as const, after: 't3_a', count: 25 }
    expect(prevHref('/home', page2, 't3_first', 'best')).toBe('/home?sort=new')
  })

  it('exposes the sort lists', () => {
    expect(HOME_SORTS[0]).toBe('best')
    expect(LISTING_SORTS).not.toContain('best')
  })
})

describe('thread query', () => {
  it('defaults to best with nothing expanded', () => {
    expect(parseThreadQuery({})).toEqual({ sort: null, more: [] })
  })

  it('reads the sort and valid, unique more ids up to the cap', () => {
    const ids = Array.from({ length: 25 }, (_, i) => `m${i}`)
    expect(parseThreadQuery({ sort: 'qa', more: 'a1,a1,BAD,../x,b2' })).toEqual({
      sort: 'qa',
      more: ['a1', 'b2'],
    })
    expect(parseThreadQuery({ more: ids.join(',') }).more).toHaveLength(MAX_MORE_IDS)
    expect(parseThreadQuery({ sort: 'hot' }).sort).toBeNull()
  })

  it('keeps 13-character more ids and drops absurdly long ones', () => {
    expect(parseThreadQuery({ more: `19ruo33ofgh8i,${'a'.repeat(21)}` }).more).toEqual([
      '19ruo33ofgh8i',
    ])
  })

  it('builds sort links that collapse expansions', () => {
    expect(threadSortHref('/r/a/comments/x/t', 'confidence')).toBe('/r/a/comments/x/t')
    expect(threadSortHref('/r/a/comments/x/t', 'new')).toBe('/r/a/comments/x/t?sort=new')
    // A thread that suggests new leaves new out, and so must name Best.
    expect(threadSortHref('/r/a/comments/x/t', 'new', 'new')).toBe('/r/a/comments/x/t')
    expect(threadSortHref('/r/a/comments/x/t', 'confidence', 'new')).toBe(
      '/r/a/comments/x/t?sort=confidence',
    )
  })

  it('adds a more id, keeping the sort and an anchor', () => {
    const query = parseThreadQuery({ sort: 'top', more: 'a1' })
    expect(expandMoreHref('/p', query, 'b2', 'c-xyz')).toBe('/p?sort=top&more=a1%2Cb2#c-xyz')
    expect(expandMoreHref('/p', parseThreadQuery({ more: 'a1' }), 'a1', 'comments')).toBe(
      '/p?more=a1#comments',
    )
    const full = parseThreadQuery({ more: Array.from({ length: 20 }, (_, i) => `m${i}`).join(',') })
    expect(expandMoreHref('/p', full, 'z', 'comments')).toBeNull()
    // A node already in the list keeps its link at the cap, and does not grow the list.
    expect(expandMoreHref('/p', full, 'm3', 'comments')).toMatch(/#comments$/)
    expect(expandMoreHref('/p', full, 'm3', 'comments')?.split('%2C')).toHaveLength(20)
  })

  it('lists every comment sort', () => {
    expect(COMMENT_SORTS).toContain('controversial')
  })
})

describe('list state', () => {
  it('picks from fixed lists with a default', () => {
    expect(pick(SAVED_TYPES, 'comments')).toBe('comments')
    expect(pick(SAVED_TYPES, ['links', 'x'])).toBe('links')
    expect(pick(PROFILE_TABS, 'nope')).toBe('overview')
    expect(pick(SUBSCRIPTION_TABS, undefined)).toBe('communities')
    expect(PROFILE_SORTS).toEqual(['new', 'hot', 'top'])
  })

  it('trims and caps free text', () => {
    expect(parseText('  typescript  ')).toBe('typescript')
    expect(parseText(undefined)).toBe('')
    expect(parseText('x'.repeat(200), 10)).toHaveLength(10)
  })

  it('keeps extra state in every link', () => {
    expect(href('/saved', { type: 'links', q: null })).toBe('/saved?type=links')
    const query = parseFeedQuery({ after: 't1_a', count: '50' }, ['new'])
    expect(nextHref('/saved', query, 't1_b', 'new', { type: 'comments' })).toBe(
      '/saved?type=comments&after=t1_b&count=75',
    )
    expect(prevHref('/saved', query, 't1_first', 'new', { type: 'comments' })).toBe(
      '/saved?type=comments&before=t1_first&count=51',
    )
    expect(
      prevHref('/saved', parseFeedQuery({ after: 't1_a', count: '25' }, ['new']), 't1_f', 'new', {
        type: 'links',
      }),
    ).toBe('/saved?type=links')
    expect(sortHref('/user/spez', 'top', 'week', 'new', { tab: 'comments' })).toBe(
      '/user/spez?tab=comments&sort=top&t=week',
    )
  })
})

describe('search tab', () => {
  it('reads an old community cursor as Communities when the tab is missing', () => {
    expect(searchTab(undefined, 't5_prev')).toBe('communities')
    expect(searchTab(null, 't5_prev')).toBe('communities')
    expect(searchTab(undefined, 't3_prev')).toBe('all')
    expect(searchTab('posts', 't5_prev')).toBe('posts')
    expect(searchTab('all', 't5_prev')).toBe('all')
    expect(searchTab(null, undefined)).toBe('all')
  })
})

describe('Fullname', () => {
  it('takes 13-character ids and caps the id part at 20 characters', async () => {
    const { Fullname } = await import('@/lib/reddit/schemas/fullname')
    expect(Fullname.safeParse('t1_19ruo33ofgh8i').success).toBe(true)
    expect(Fullname.safeParse(`t3_${'a'.repeat(20)}`).success).toBe(true)
    expect(Fullname.safeParse(`t3_${'a'.repeat(21)}`).success).toBe(false)
    expect(Fullname.safeParse('t3_').success).toBe(false)
  })
})

describe('a more node expanded more than once', () => {
  it('keeps one token per id, the one expanded the most', () => {
    expect(parseThreadQuery({ more: 'a1,b2,a1.3,a1.2,c3.1,d4.0,e5.100' }).more).toEqual([
      'a1.3',
      'b2',
    ])
  })

  it('asks for no more repeats than one page can load', () => {
    expect(parseThreadQuery({ more: 'a1.99,b2' }).more).toEqual(['a1.4', 'b2'])
  })

  it('replaces the id in the URL, so repeats take one place', () => {
    const query = parseThreadQuery({ more: 'a1,b2' })
    expect(nextMoreToken(query.more, 'c3')).toBe('c3')
    expect(nextMoreToken(query.more, 'a1')).toBe('a1.2')
    expect(nextMoreToken(['a1.4'], 'a1')).toBe('a1.4')
    expect(expandMoreHref('/p', query, 'a1.2', 'comments')).toBe('/p?more=b2%2Ca1.2#comments')
  })
})

describe('comment search', () => {
  it('reads the search from the URL, trimmed and capped', () => {
    expect(parseThreadQuery({ q: '  fern  ' }).q).toBe('fern')
    expect(parseThreadQuery({ q: ['a', 'b'] }).q).toBe('a')
    expect(parseThreadQuery({ q: 'x'.repeat(200) }).q).toHaveLength(100)
    expect(parseThreadQuery({ q: '   ' })).toEqual({ sort: null, more: [] })
  })

  it('keeps the search when the sort changes', () => {
    expect(threadSortHref('/p', 'top', 'confidence', 'big fern')).toBe('/p?q=big+fern&sort=top')
    expect(threadSortHref('/p', 'confidence', 'confidence', 'fern')).toBe('/p?q=fern')
    expect(threadSortHref('/p', 'confidence')).toBe('/p')
  })
})
