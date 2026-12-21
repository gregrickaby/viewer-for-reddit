import { describe, expect, it } from 'vitest'

import { ListingBackLink, ListingTitle } from '@/components/feed/listing-heading'
import { renderServer } from '@/tests/helpers/render-server'

/** The class of the outermost element, which is what sets a line's side padding. */
const wrapper = (out: string) => out.match(/^<div class="([^"]+)"/)?.[1]

describe('ListingBackLink', () => {
  it('takes the same inset as the page title, so their left edges line up', async () => {
    const title = wrapper(await renderServer(<ListingTitle title="Settings" />))
    const back = wrapper(await renderServer(<ListingBackLink href="/home">Home</ListingBackLink>))
    expect(title).toBeTruthy()
    expect(back).toBe(title)
  })

  it("keeps the column's edge over a banner", async () => {
    const title = wrapper(await renderServer(<ListingTitle title="Settings" />))
    const back = wrapper(
      await renderServer(
        <ListingBackLink banner href="/home">
          Home
        </ListingBackLink>,
      ),
    )
    expect(back).toBeTruthy()
    expect(back).not.toBe(title)
  })
})
