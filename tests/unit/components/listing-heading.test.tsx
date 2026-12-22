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
})

describe('ListingTitle', () => {
  const classes = async (compact?: boolean) =>
    (await renderServer(<ListingTitle compact={compact} title="Saved" />)).match(
      /<h1 class="([^"]+)"/,
    )?.[1]

  it('draws a page title large, and a community or custom feed name smaller', async () => {
    expect(await classes()).toBe('title')
    expect(await classes(true)).toBe('title compact')
  })
})
