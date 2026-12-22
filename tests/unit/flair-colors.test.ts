import { describe, expect, it } from 'vitest'

import { withFlairColor } from '@/lib/flair-colors'
import type { FlairView } from '@/lib/view-models'

const gray: FlairView = {
  text: 'Highlight',
  parts: [{ kind: 'text', text: 'Highlight' }],
  backgroundColor: null,
  textColor: 'dark',
  filter: 'Highlight',
}
const known: FlairView[] = [
  { ...gray, templateId: 'a', backgroundColor: '#ffd635' },
  {
    ...gray,
    templateId: 'b',
    text: 'News',
    filter: 'News',
    backgroundColor: '#0079d3',
    textColor: 'light',
  },
]

describe('withFlairColor', () => {
  it('takes the color of the same template, then of the same text', () => {
    expect(withFlairColor({ ...gray, templateId: 'b' }, known)).toMatchObject({
      backgroundColor: '#0079d3',
      textColor: 'light',
      text: 'Highlight',
    })
    expect(withFlairColor(gray, known).backgroundColor).toBe('#ffd635')
    expect(withFlairColor({ ...gray, templateId: 'gone' }, known).backgroundColor).toBe('#ffd635')
  })

  it('leaves a flair with its own color, or with no match, as it is', () => {
    const own = { ...gray, backgroundColor: '#ff0000' }
    expect(withFlairColor(own, known)).toBe(own)
    const other = { ...gray, text: 'Other', filter: 'Other' }
    expect(withFlairColor(other, known)).toBe(other)
  })
})
