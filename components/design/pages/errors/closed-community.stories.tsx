import type { ComponentProps } from 'react'
import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { CommunityHeader } from '@/components/design/community/community-header'
import { expectScreen } from '@/components/design/story/screen-checks'
import { ForbiddenMessage } from '@/components/errors/forbidden-message'
import { REFUSALS } from '@/components/errors/refusals'
import listing from '@/components/feed/listing-feed.module.css'
import { ListingBackLink } from '@/components/feed/listing-heading'
import header from '@/components/subreddit/subreddit-header.module.css'

/** A community page Reddit refuses: the way back, the name, and why there are no posts. */
function ClosedCommunity({
  name,
  reason,
  url,
}: {
  name: string
  reason: ComponentProps<typeof ForbiddenMessage>['reason']
  url?: string
}) {
  return (
    <div className={listing.page}>
      <ListingBackLink href="/home">Home</ListingBackLink>
      <div className={header.top}>
        <CommunityHeader
          banner={null}
          icon={null}
          members={null}
          name={name}
          status={REFUSALS[reason]}
        />
      </div>
      <ForbiddenMessage reason={reason} url={url} />
    </div>
  )
}

const meta = preview.meta({
  title: 'Pages/Closed community',
  component: ClosedCommunity,
  parameters: { layout: 'fullscreen' },
})

async function play({ canvasElement }: { canvasElement: HTMLElement }) {
  await expect(canvasElement.querySelector('h1')).toBeVisible()
  await expectScreen(canvasElement)
}

/** @summary a private community's page */
export const Private = meta.story({ args: { name: 'examplequiet', reason: 'private' }, play })

/** @summary a banned community's page */
export const Banned = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { name: 'examplegone', reason: 'banned' },
  play,
})

/** @summary a quarantined community's page */
export const Quarantined = meta.story({
  args: {
    name: 'examplecaution',
    reason: 'quarantined',
    url: 'https://www.reddit.com/r/examplecaution',
  },
  play,
})

/** @summary a Premium-only community's page */
export const PremiumOnly = meta.story({
  name: 'Premium only',
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { name: 'examplelounge', reason: 'gold_only' },
  play,
})
