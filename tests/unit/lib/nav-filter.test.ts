import { describe, expect, it } from 'vitest'

import { filterNeedle, filterRows, matchNotice } from '@/lib/nav-filter'

const ROWS = [{ label: 'r/houseplants' }, { label: 'r/Baking' }, { label: 'r/AskReddit' }]
const labels = (text: string) => filterRows(ROWS, filterNeedle(text)).map((row) => row.label)

describe('the community filter', () => {
  it('matches any part of the name, ignoring case', () => {
    expect(labels('PLANT')).toEqual(['r/houseplants'])
    expect(labels('ki')).toEqual(['r/Baking'])
  })

  it('ignores a typed r/ and the spaces around the text', () => {
    expect(labels(' r/bak ')).toEqual(['r/Baking'])
    expect(labels('/R/bak')).toEqual(['r/Baking'])
  })

  it('does not match the r/ of every label', () => {
    expect(labels('r/r')).toEqual(['r/AskReddit'])
  })

  it('keeps every row for empty text or a bare r/', () => {
    expect(labels('')).toHaveLength(3)
    expect(labels('r/')).toHaveLength(3)
  })

  it('says how many communities match', () => {
    expect(matchNotice(0)).toBe('No communities match')
    expect(matchNotice(1)).toBe('1 community matches')
    expect(matchNotice(3)).toBe('3 communities match')
  })
})
