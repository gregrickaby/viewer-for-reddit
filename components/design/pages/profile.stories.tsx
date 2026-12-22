import preview from '@/.storybook/preview'
import { ActivityComment } from '@/components/design/comments/activity-comment'
import { FeedSkeleton } from '@/components/design/feed/feed-skeleton'
import { ProfileAbout } from '@/components/design/people/profile-about'
import { ProfileHeader, ProfileHeaderSkeleton } from '@/components/design/people/profile-header'
import { PostList, AppFrame, expectPage } from '@/components/design/story/page-frame'
import { sampleAvatar } from '@/components/design/story/sample-media'
import { Button } from '@/components/design/ui/button'
import { FormattedText } from '@/components/design/ui/formatted-text'
import { Tabs } from '@/components/design/ui/tabs'
import { ListingBackLink } from '@/components/feed/listing-heading'
import styles from '@/components/profile/profile-page.module.css'

const TABS = ['Overview', 'Posts', 'Comments'].map((label, index) => ({
  current: index === 0,
  href: `/user/fernfan?tab=${label.toLowerCase()}`,
  label,
}))

function Screen({ loading = false }: { loading?: boolean }) {
  return (
    <AppFrame current={null}>
      <div className={styles.page}>
        <div className={styles.top}>
          <ListingBackLink href="/home">Home</ListingBackLink>
          {loading ? (
            <>
              <h1 className="visually-hidden">fernfan</h1>
              <ProfileHeaderSkeleton />
            </>
          ) : (
            <ProfileHeader avatar={sampleAvatar(3)} name="fernfan" />
          )}
        </div>
        <div className={styles.about}>
          {loading ? null : (
            <ProfileAbout
              bio="Ferns, and the odd pug."
              follow={<Button variant="primary">Follow</Button>}
              karma="1.2K"
              name="fernfan"
              redditAge="4 y"
            />
          )}
        </div>
        <div className={styles.body}>
          {loading ? (
            <FeedSkeleton />
          ) : (
            <>
              <div className={styles.tabs}>
                <Tabs label="Profile sections" tabs={TABS} />
              </div>
              <section aria-label="Activity" className={styles.feed}>
                <PostList count={2} />
                <ActivityComment
                  author="fernfan"
                  body={
                    <FormattedText>
                      <p>Cut back the yellow fronds and let the soil dry out.</p>
                    </FormattedText>
                  }
                  community={{ href: '/r/houseplants', name: 'houseplants' }}
                  dateTime="2026-12-13T12:00:00.000Z"
                  permalink="/r/houseplants/comments/abc123/x/k3x9a"
                  postHref="/r/houseplants/comments/abc123/x"
                  postTitle="Why do my fern tips turn brown every winter?"
                  time="3d ago"
                />
              </section>
            </>
          )}
        </div>
      </div>
    </AppFrame>
  )
}

const meta = preview.meta({
  title: 'Pages/Profile',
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
