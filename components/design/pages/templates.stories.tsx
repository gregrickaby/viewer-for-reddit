import preview from '@/.storybook/preview'
import feedPage from '@/app/(app)/feed-page.module.css'
import search from '@/app/(app)/search/search-page.module.css'
import { CommentSkeleton } from '@/components/design/comments/comment-skeleton'
import { CommunityHeaderSkeleton } from '@/components/design/community/community-header'
import { FeedSkeleton } from '@/components/design/feed/feed-skeleton'
import { LiveSkeleton } from '@/components/design/live/live-skeleton'
import { ProfileHeaderSkeleton } from '@/components/design/people/profile-header'
import { SettingsSkeleton } from '@/components/design/settings/settings-skeleton'
import { AppFrame, expectPage } from '@/components/design/story/page-frame'
import { ListRowSkeleton } from '@/components/design/ui/list-row-skeleton'
import listing from '@/components/feed/listing-feed.module.css'
import profile from '@/components/profile/profile-page.module.css'

type Layout = 'feed' | 'community' | 'post' | 'search' | 'profile' | 'list' | 'settings' | 'live'

function Body({ layout }: { layout: Layout }) {
  if (layout === 'post') {
    return (
      <div className={feedPage.page}>
        <FeedSkeleton />
        <CommentSkeleton />
      </div>
    )
  }
  if (layout === 'search') {
    return (
      <div className={search.page}>
        <div className={search.layout}>
          <div className={search.results}>
            <FeedSkeleton view="compact" />
          </div>
          <div className={search.side}>
            <ListRowSkeleton count={3} />
          </div>
        </div>
      </div>
    )
  }
  if (layout === 'profile') {
    return (
      <div className={profile.page}>
        <div className={profile.top}>
          <ProfileHeaderSkeleton />
        </div>
        <div className={profile.about}>
          <div className={profile.aboutSkeleton} />
        </div>
        <div className={profile.body}>
          <FeedSkeleton />
        </div>
      </div>
    )
  }
  return (
    <div className={listing.page}>
      {layout === 'community' ? <CommunityHeaderSkeleton /> : null}
      {layout === 'feed' || layout === 'community' ? <FeedSkeleton /> : null}
      {layout === 'list' ? <ListRowSkeleton /> : null}
      {layout === 'settings' ? <SettingsSkeleton /> : null}
      {layout === 'live' ? <LiveSkeleton /> : null}
    </div>
  )
}

function Template({ layout }: { layout: Layout }) {
  return (
    <AppFrame current={null}>
      <h1 className="visually-hidden">Loading</h1>
      <Body layout={layout} />
    </AppFrame>
  )
}

const HIDDEN = ['!dev', '!autodocs', '!manifest']
const meta = preview.meta({
  title: 'Templates/Signed in',
  component: Template,
  parameters: { layout: 'fullscreen' },
})

export const Feed = meta.story({
  name: 'Feed column',
  tags: HIDDEN,
  args: { layout: 'feed' },
  play: ({ canvasElement }) => expectPage(canvasElement),
})

export const Community = meta.story({
  name: 'Community',
  args: { layout: 'community' },
  play: ({ canvasElement }) => expectPage(canvasElement),
})

export const Post = meta.story({
  name: 'Post and comments',
  tags: HIDDEN,
  args: { layout: 'post' },
  play: ({ canvasElement }) => expectPage(canvasElement),
})

export const Search = meta.story({
  name: 'Results with a side panel',
  tags: HIDDEN,
  args: { layout: 'search' },
  play: ({ canvasElement }) => expectPage(canvasElement),
})

export const Profile = meta.story({
  name: 'Profile',
  tags: HIDDEN,
  args: { layout: 'profile' },
  play: ({ canvasElement }) => expectPage(canvasElement),
})

export const List = meta.story({
  name: 'List page',
  args: { layout: 'list' },
  play: ({ canvasElement }) => expectPage(canvasElement),
})

export const Settings = meta.story({
  name: 'Settings',
  tags: HIDDEN,
  args: { layout: 'settings' },
  play: ({ canvasElement }) => expectPage(canvasElement),
})

export const Live = meta.story({
  name: 'Live thread',
  tags: HIDDEN,
  args: { layout: 'live' },
  play: ({ canvasElement }) => expectPage(canvasElement),
})
