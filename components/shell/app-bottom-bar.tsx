import { Suspense } from 'react'

import { Avatar } from '@/components/design/people/avatar'
import type { BottomTab } from '@/components/design/shell/bottom-tabs'
import { Icon } from '@/components/design/ui/icon'
import { BottomBar } from '@/components/islands/bottom-bar'
import { getUsername } from '@/lib/auth/session'

import { getMyAvatar } from './my-avatar'

/** The You tab's picture: the profile picture, or the person icon when there is none. */
async function YouPicture() {
  const avatar = await getMyAvatar()
  return avatar ? <Avatar size={24} src={avatar} /> : <Icon name="you" />
}

/**
 * The bottom tabs for phones. The session cookie says who is signed in, with no Reddit call, and
 * with nobody signed in there is no bar. The bar is one instance from the start: only the You
 * tab's picture waits for Reddit, behind the same-size person icon. The current tab follows the
 * page's address, in the browser.
 */
export function AppBottomBar({ path }: { /** Stands in for the page's address. */ path?: string }) {
  return (
    <Suspense fallback={null}>
      <Tabs path={path} />
    </Suspense>
  )
}

async function Tabs({ path }: { path?: string }) {
  const username = await getUsername()
  if (!username) return null
  const tabs: BottomTab[] = [
    { href: '/home', label: 'Home', icon: 'home', current: false },
    { href: '/subreddits', label: 'Communities', icon: 'communities', current: false },
    { href: '/search', label: 'Search', icon: 'search', current: false },
    { href: '/saved', label: 'Saved', icon: 'saved', current: false },
    {
      href: `/user/${username}`,
      label: 'You',
      icon: 'you',
      current: false,
      picture: (
        <Suspense fallback={<Icon name="you" />}>
          <YouPicture />
        </Suspense>
      ),
    },
  ]
  return <BottomBar path={path} tabs={tabs} />
}
