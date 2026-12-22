import { CommunityPreview, PersonPreview, SuspendedPreview } from '@/components/design/hover-card'
import { designTimeAgo } from '@/lib/design-format'
import { absoluteTime, compactNumber } from '@/lib/format'
import type { HoverCardData } from '@/lib/reddit/cards'

/** The preview the hover card island shows for a subreddit or user link. */
export function HoverCardBody({
  card,
  blurNsfw,
  now,
}: {
  card: HoverCardData
  blurNsfw: boolean
  now: number
}) {
  if (card.kind === 'suspended') return <SuspendedPreview name={card.name} />

  if (card.kind === 'subreddit') {
    const { subreddit } = card
    return (
      <CommunityPreview
        blurred={subreddit.nsfw && blurNsfw}
        description={subreddit.description}
        icon={subreddit.icon}
        members={subreddit.subscribers}
        name={subreddit.name}
        nsfw={subreddit.nsfw}
        title={subreddit.title}
      />
    )
  }

  const { user } = card
  return (
    <PersonPreview
      blurred={user.nsfw && blurNsfw}
      icon={user.icon}
      joined={`Joined ${designTimeAgo(user.createdUtc, now)}`}
      joinedOn={absoluteTime(user.createdUtc)}
      karma={`${compactNumber(user.karma.total)} karma`}
      name={user.name}
      nsfw={user.nsfw}
    />
  )
}
