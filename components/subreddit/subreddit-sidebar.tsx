import { Suspense } from 'react'

import { CommunitySidebar } from '@/components/design/community/community-sidebar'
import { SubscribeButton } from '@/components/islands/subscribe-button'
import { UserFlairControl } from '@/components/islands/user-flair'
import { getMyAvatar } from '@/components/shell/my-avatar'
import { requireAuth } from '@/lib/auth/session'
import { addressName } from '@/lib/community-address'
import { isPseudoSubreddit } from '@/lib/feed/feed-source'
import { isOwnProfile } from '@/lib/profile'
import { getCommunityPanel, getJoinedNames } from '@/lib/reddit/community-panel'
import { isSubredditName } from '@/lib/reddit/names'
import { optionalRead } from '@/lib/reddit/optional-read'
import { getSettings } from '@/lib/settings'
import { parseFlair } from '@/lib/url-state'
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
  /** The community page's address, whose flair filter is marked among the flairs. */
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}

async function Sidebar({ details, params, searchParams }: SidebarProps) {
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

  // Nobody can follow themselves, so your own profile has no Follow button.
  // The panel was read with this session, so this asks Reddit nothing.
  const { username: viewer } = await requireAuth()
  const { userFlair } = panel
  const own = (kind: 'community' | 'user', username: string) =>
    kind === 'user' && isOwnProfile(viewer, username)

  return (
    <CommunitySidebar
      activeFlair={parseFlair((await searchParams)?.f)}
      blurNsfw={blurNsfw}
      communityJoin={
        joined
          ? (community, kind) =>
              own(kind, community) ? null : (
                <SubscribeButton
                  kind={kind}
                  name={community}
                  // A followed person is listed by name without `u_`.
                  subscribed={joined.has(community.toLowerCase())}
                />
              )
          : undefined
      }
      join={
        own(panel.kind, panel.name) ? undefined : (
          <SubscribeButton kind={panel.kind} name={panel.name} subscribed={panel.subscribed} />
        )
      }
      panel={panel}
      userFlair={
        userFlair ? (
          <UserFlairControl
            avatar={await getMyAvatar()}
            editable={userFlair.assignable}
            flair={userFlair.flair}
            name={panel.name}
            templateId={userFlair.templateId}
            text={userFlair.flair?.text}
            username={viewer}
          />
        ) : undefined
      }
    />
  )
}
