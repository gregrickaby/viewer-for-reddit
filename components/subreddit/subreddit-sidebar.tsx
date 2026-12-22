import { Suspense } from 'react'

import { CommunitySidebar } from '@/components/design/community/community-sidebar'
import { SubscribeButton } from '@/components/islands/subscribe-button'
import { addressName } from '@/lib/community-address'
import { isPseudoSubreddit } from '@/lib/feed/feed-source'
import { getCommunityPanel, getJoinedNames } from '@/lib/reddit/community-panel'
import { isSubredditName } from '@/lib/reddit/names'
import { optionalRead } from '@/lib/reddit/optional-read'
import { getSettings } from '@/lib/settings'
import type { SubredditView } from '@/lib/view-models'

/**
 * A community's sidebar, behind its own boundary so it never holds up what is beside it. It is
 * empty for Popular, All, several communities at once, and a community that can't be read.
 */
export function SubredditSidebar(props: SidebarProps) {
  return (
    <Suspense fallback={null}>
      <Sidebar {...props} />
    </Suspense>
  )
}

interface SidebarProps {
  params: Promise<{ subreddit: string }>
  /** The community read of a page that already makes one. */
  details?: Promise<SubredditView>
}

async function Sidebar({ details, params }: SidebarProps) {
  const name = addressName((await params).subreddit)
  if (isPseudoSubreddit(name) || !isSubredditName(name)) return null
  const panel = await optionalRead(
    'community-panel',
    () => getCommunityPanel(name, undefined, details),
    null,
  )
  if (!panel) return null

  const related = panel.widgets.flatMap((widget) =>
    widget.kind === 'communities' ? widget.communities : [],
  )
  // Without the reader's own list, a Join button could say the wrong thing, so there is none.
  const joined = related.length > 0 ? await getJoinedNames() : null
  const blurNsfw =
    (panel.nsfw || related.some((community) => community.nsfw)) && (await getSettings()).blurNsfw

  return (
    <CommunitySidebar
      blurNsfw={blurNsfw}
      communityJoin={
        joined
          ? (community, kind) => (
              <SubscribeButton
                kind={kind}
                name={community}
                // A followed person is listed by name without `u_`.
                subscribed={joined.has(community.toLowerCase())}
              />
            )
          : undefined
      }
      join={<SubscribeButton kind={panel.kind} name={panel.name} subscribed={panel.subscribed} />}
      panel={panel}
    />
  )
}
