import preview from '@/.storybook/preview'
import { LiveSkeleton } from '@/components/design/live/live-skeleton'
import { LiveStatus } from '@/components/design/live/live-status'
import { LiveUpdate } from '@/components/design/live/live-update'
import { AppFrame, expectPage } from '@/components/design/story/page-frame'
import { FormattedText } from '@/components/design/ui/formatted-text'
import listing from '@/components/feed/listing-feed.module.css'
import { ListingBackLink } from '@/components/feed/listing-heading'
import page from '@/components/live/live-page.module.css'
import live from '@/components/live/live.module.css'

function Screen({ loading = false }: { loading?: boolean }) {
  return (
    <AppFrame current={null}>
      <div className={listing.page}>
        <ListingBackLink href="/home">Home</ListingBackLink>
        {loading ? (
          <>
            <h1 className="visually-hidden">Live thread</h1>
            <LiveSkeleton />
          </>
        ) : (
          <>
            <header className={page.header}>
              <h1 className={page.title}>Comet watch: live from the observatory</h1>
              <FormattedText>
                <p>Updates through the night as the comet rises.</p>
              </FormattedText>
            </header>
            <div className={live.watch}>
              <LiveStatus state="live" viewers={1204} />
              <ol className={live.updates} role="list">
                {['22:40', '22:10', '21:30'].map((time) => (
                  <LiveUpdate author="fernfan" key={time} time={time}>
                    <FormattedText>
                      <p>The sky has cleared to the east and the tail shows to the eye.</p>
                    </FormattedText>
                  </LiveUpdate>
                ))}
              </ol>
            </div>
          </>
        )}
      </div>
    </AppFrame>
  )
}

const meta = preview.meta({
  title: 'Pages/Live thread',
  component: Screen,
  parameters: { layout: 'fullscreen' },
})

export const Default = meta.story({
  play: ({ canvasElement }) => expectPage(canvasElement),
})

export const Loading = meta.story({
  args: { loading: true },
  play: ({ canvasElement }) => expectPage(canvasElement),
})
