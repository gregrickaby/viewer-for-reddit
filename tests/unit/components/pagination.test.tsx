import { describe, expect, it } from 'vitest'

import { Pagination } from '@/components/feed/pagination'
import { parseFeedQuery, HOME_SORTS } from '@/lib/url-state'
import { renderServer } from '@/tests/helpers/render-server'

const END = 'reached the end'
const first = parseFeedQuery({}, HOME_SORTS)
const later = parseFeedQuery({ after: 't3_x', count: '50' }, HOME_SORTS)

const show = (props: Partial<Parameters<typeof Pagination>[0]>) =>
  renderServer(
    <Pagination
      after={null}
      base="/r/pics"
      defaultSort="best"
      firstFullname="t3_abc"
      infinite
      query={first}
      {...props}
    />,
  )

describe('Pagination', () => {
  it('says the end is reached on a feed that fits on one page', async () => {
    expect(await show({})).toContain(END)
  })

  it('says the end is reached on the last page of a longer feed, under Previous', async () => {
    const out = await show({ query: later })
    expect(out).toContain('rel="prev"')
    expect(out).toContain(END)
    expect(out.indexOf('rel="prev"')).toBeLessThan(out.indexOf(END))
  })

  it('says nothing of an end on an empty feed', async () => {
    expect(await show({ firstFullname: undefined })).not.toContain(END)
    expect(await show({ firstFullname: undefined, query: later })).not.toContain(END)
  })

  it('leaves the end to the island while there is a next page', async () => {
    expect(await show({ after: 't3_next' })).not.toContain(END)
    expect(await show({ after: 't3_next', query: later })).not.toContain(END)
  })
})
