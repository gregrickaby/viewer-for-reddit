import { describe, expect, it } from 'vitest'

import { scrubStrings, scrubText } from '@/lib/logging/scrub-private'

describe('searched words', () => {
  it.each([
    [
      'https://reddit-viewer.com/search?q=red%20pandas&tab=posts',
      'https://reddit-viewer.com/search?q=redacted&tab=posts',
    ],
    ['/search?q=red+pandas#top', '/search?q=redacted#top'],
    ['?tab=people&q=pandas', '?tab=people&q=redacted'],
    ['/search?q=pandas&_rsc=1a2b3', '/search?q=redacted&_rsc=1a2b3'],
    ['/subreddits?q=pandas', '/subreddits?q=redacted'],
    ['/search?q=cats%26dogs&tab=posts', '/search?q=redacted&tab=posts'],
    ['/search?q=panda(red)', '/search?q=redacted'],
    ['/search?tab=posts&amp;q=pandas', '/search?tab=posts&amp;q=redacted'],
    [String.raw`/search?tab=posts\u0026q=pandas`, String.raw`/search?tab=posts\u0026q=redacted`],
    [
      '/api/auth/login?next=%2Fsearch%3Fq%3Dpandas%26tab%3Dposts',
      '/api/auth/login?next=%2Fsearch%3Fq%3Dredacted%26tab%3Dposts',
    ],
    [
      '/?next=%2Fsearch%3Ftab%3Dposts%26q%3Dred%2520pandas',
      '/?next=%2Fsearch%3Ftab%3Dposts%26q%3Dredacted',
    ],
    [
      '/?next=%2Flogin%3Fnext%3D%252Fsearch%253Fq%253Dpandas%2526tab%253Dposts',
      '/?next=%2Flogin%3Fnext%3D%252Fsearch%253Fq%253Dredacted%2526tab%253Dposts',
    ],
    ['/search%3Fq=pandas', '/search%3Fq=redacted'],
    [
      'Fetch error GET https://reddit-viewer.com/search?q=pandas failed',
      'Fetch error GET https://reddit-viewer.com/search?q=redacted failed',
    ],
    // A backslash is part of what was typed, unless it escapes what comes after it.
    [String.raw`/search?q=a\b-secret&tab=posts`, '/search?q=redacted&tab=posts'],
    [String.raw`/search?q=a\\b-secret`, '/search?q=redacted'],
    ['/search?q=secret\\', '/search?q=redacted'],
    [
      String.raw`/?next=%2Fsearch%3Fq%3Da\b-secret%26tab%3Dposts`,
      String.raw`/?next=%2Fsearch%3Fq%3Dredacted%26tab%3Dposts`,
    ],
    [String.raw`{"url":"/search?q=pandas\\b"}`, '{"url":"/search?q=redacted"}'],
    [
      String.raw`{"a":"{\"url\":\"/search?q=pandas\"}"}`,
      String.raw`{"a":"{\"url\":\"/search?q=redacted\"}"}`,
    ],
    [String.raw`/search?q=pandas\u0026tab=posts`, String.raw`/search?q=redacted\u0026tab=posts`],
    [String.raw`/search?q=pandas\\u0026tab=posts`, String.raw`/search?q=redacted\\u0026tab=posts`],
    [
      String.raw`{"url":"/?next=%2Fsearch%3Fq%3Dpandas"}`,
      '{"url":"/?next=%2Fsearch%3Fq%3Dredacted"}',
    ],
    [
      String.raw`{"a":"\"/?next=%2Fsearch%3Fq%3Dpandas\""}`,
      String.raw`{"a":"\"/?next=%2Fsearch%3Fq%3Dredacted\""}`,
    ],
  ])('takes the searched words out of %s', (input, output) => {
    expect(scrubText(input)).toBe(output)
    expect(scrubText(output)).toBe(output)
  })

  it.each([
    'https://reddit-viewer.com/r/aquariums?sort=top&t=week',
    '/search?tab=posts',
    '/search?q=',
    '/search?seq=12&faq=1',
    'The q=1 setting',
  ])('leaves %s alone', (input) => {
    expect(scrubText(input)).toBe(input)
  })

  it('stays fast on a long run of backslashes', () => {
    const run = '\\'.repeat(100_000)
    const start = performance.now()
    expect(scrubText(`/search?q=${run}"`)).toContain('"')
    scrubText(`/search?q=a${run}&`.repeat(3))
    expect(performance.now() - start).toBeLessThan(1000)
  })

  it('cleans every string in an event, however deep', () => {
    const event = {
      count: 2,
      empty: null,
      view: { url: '/search?q=pandas' },
      list: [{ invoker: '/search?q=pandas' }, '/search?q=pandas'],
    }
    scrubStrings(event)
    expect(JSON.stringify(event)).not.toContain('pandas')
    expect(event.count).toBe(2)
  })
})

describe('usernames', () => {
  const site = 'https://reddit-viewer.com'

  it.each([
    [`${site}/user/panda_fan-1`, `${site}/user/redacted`],
    [`${site}/user/pandafan?tab=comments`, `${site}/user/redacted?tab=comments`],
    ['/u/pandafan', '/u/redacted'],
    ['/USER/PandaFan/', '/USER/redacted/'],
    ['/user/pandafan/m/plants', '/user/redacted/m/redacted'],
    [
      '/api/multi/user/pandafan/m/plants/r/u_mossfan',
      '/api/multi/user/redacted/m/redacted/r/u_redacted',
    ],
    ['/user/pandafan/about', '/user/redacted/about'],
    ['/r/u_pandafan/comments/abc', '/r/u_redacted/comments/abc'],
    ['/r/pics+u_pandafan+u_mossfan', '/r/pics+u_redacted+u_redacted'],
    ['/?next=%2Fuser%2Fpandafan', '/?next=%2Fuser%2Fredacted'],
    ['/?next=%2fu%2fpandafan%2Fm%2Fplants', '/?next=%2fu%2fredacted%2Fm%2Fredacted'],
    ['/m/my_divorce', '/m/redacted'],
    ['/multis/my_divorce?sort=new', '/multis/redacted?sort=new'],
    ['/u/pandafan/m/plants', '/u/redacted/m/redacted'],
    ['/?next=%2Fmultis%2Fmy_divorce', '/?next=%2Fmultis%2Fredacted'],
    ['/?next=%252Fm%252Fmy_divorce', '/?next=%252Fm%252Fredacted'],
    ['/?next=%252Fuser%252Fpandafan', '/?next=%252Fuser%252Fredacted'],
    ['/?next=%2Fr%2Fu_pandafan', '/?next=%2Fr%2Fu_redacted'],
    ['/?next=%2Fr%2Fpics%2Bu_pandafan', '/?next=%2Fr%2Fpics%2Bu_redacted'],
    ['Failed GET /user/pandafan: offline', 'Failed GET /user/redacted: offline'],
    [`at ${site}/user/pandafan:12:3`, `at ${site}/user/redacted:12:3`],
    ['{"path":"/user/pandafan"}', '{"path":"/user/redacted"}'],
  ])('takes the username out of %s', (input, output) => {
    expect(scrubText(input)).toBe(output)
    expect(scrubText(output)).toBe(output)
  })

  it.each([
    '/user/[username]',
    '/user/[username]/m/[multi]',
    'GET /user/[username]',
    '/_next/static/chunks/app/(app)/user/%5Busername%5D/page-1a2b.js',
    '/users/list',
    '/r/menu_items',
    '/m/[multi]',
    '/multis/[multi]',
    'GET /user/[username]/m/[multi]',
    '/m/%5Bmulti%5D',
    '?next=%2Fm%2F%5Bmulti%5D',
    'the user/agent header',
  ])('leaves %s alone', (input) => {
    expect(scrubText(input)).toBe(input)
  })
})
