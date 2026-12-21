import { describe, expect, it } from 'vitest'

import { scrubSearch, scrubStrings } from '@/lib/scrub-search'

describe('scrubSearch', () => {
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
  ])('takes the searched words out of %s', (input, output) => {
    expect(scrubSearch(input)).toBe(output)
    expect(scrubSearch(output)).toBe(output)
  })

  it.each([
    'https://reddit-viewer.com/r/aquariums?sort=top&t=week',
    '/search?tab=posts',
    '/search?q=',
    '/search?seq=12&faq=1',
    'The q=1 setting',
  ])('leaves %s alone', (input) => {
    expect(scrubSearch(input)).toBe(input)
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
