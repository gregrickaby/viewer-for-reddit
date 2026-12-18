import { Suspense } from 'react'

import { Avatar } from '@/components/design/avatar'
import type { BottomTab } from '@/components/design/bottom-tabs'
import { Icon } from '@/components/design/icon'
import { BottomBar } from '@/components/islands/bottom-bar'
import { getUsername } from '@/lib/auth/session'

import { getDesignAvatar } from './design-me'

/** The You tab's picture: the profile picture, or the person icon when there is none. */
async function YouPicture() {
  const avatar = await getDesignAvatar()
  return avatar ? <Avatar size={24} src={avatar} /> : <Icon name="you" />
}

/**
 * The redesign's bottom tabs for phones. The session cookie says who is signed in, with no Reddit
 * call, and with nobody signed in there is no bar. The bar is one instance from the start: only
 * the You tab's picture waits for Reddit, behind the same-size person icon.
 */
export function DesignBottomBar() {
  return (
    <Suspense fallback={null}>
      <DesignTabs />
    </Suspense>
  )
}

async function DesignTabs() {
  const username = await getUsername()
  if (!username) return null
  const tabs: BottomTab[] = [
    { href: '/home', label: 'Home', icon: 'home', current: true },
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
  return <BottomBar tabs={tabs} />
}
