import type { Route } from 'next'
import Link from 'next/link'
import type { MouseEvent, ReactNode } from 'react'

import { Avatar } from '@/components/design/people/avatar'
import { Icon, type IconName } from '@/components/design/ui/icon'

import styles from './bottom-tabs.module.css'

/** The pages the bar links to, which also name the icon each one draws. */
export type BottomTabIcon = 'home' | 'communities' | 'search' | 'saved' | 'you'

/** One link in the bottom bar. */
export interface BottomTab {
  /** Where the tab goes. */
  href: string
  /** The tab's visible text. */
  label: string
  /** The icon the tab draws. The current tab draws its filled form. */
  icon: BottomTabIcon
  /** Whether the tab is the page being shown. */
  current: boolean
  /** A picture drawn in place of the icon. Without one, the icon shows. */
  avatar?: string | null
  /**
   * Drawn in place of the icon and the avatar, for an image the caller loads and may still be
   * waiting for. It should fill the 24px box the icon would.
   */
  picture?: ReactNode
}

interface BottomTabsProps {
  /** The tabs to show, in order. */
  tabs: BottomTab[]
  /** Replaces the bar with a small round button. The caller decides when, such as after scrolling. */
  shrunk?: boolean
  /** Called when the round button is pressed, so the caller can open the bar again. */
  onShow?: () => void
  /**
   * Called when the tab that is already open is pressed, with the link's click, so the caller can
   * prevent the navigation. It isn't called for the other tabs.
   */
  onCurrent?: (event: MouseEvent<HTMLAnchorElement>) => void
}

function TabImage({
  avatar,
  icon,
  picture,
}: {
  avatar?: string | null
  icon: IconName
  picture?: ReactNode
}) {
  if (picture) return picture
  return avatar ? <Avatar size={24} src={avatar} /> : <Icon name={icon} />
}

/**
 * The floating bar of five page tabs at the bottom of a phone screen, and the small round button
 * it turns into once the caller shrinks it. It is plain markup with no script: both parts are
 * always in the HTML, and the one not in use is hidden from sight, focus and screen readers. With
 * no script the bar shows and every tab is a link. From 768px the whole thing is hidden.
 *
 * @summary the floating bar of page tabs for phones, and its round button
 */
export function BottomTabs({ onCurrent, onShow, shrunk = false, tabs }: BottomTabsProps) {
  const current = tabs.find((tab) => tab.current)
  const buttonIcon: IconName = current ? `${current.icon}-filled` : 'home-filled'

  return (
    <nav aria-label="Main" className={shrunk ? `${styles.nav} ${styles.shrunk}` : styles.nav}>
      <ul className={styles.bar}>
        {tabs.map((tab) => (
          <li className={styles.item} key={tab.href}>
            <Link
              aria-current={tab.current ? 'page' : undefined}
              className={tab.current ? `${styles.tab} ${styles.current}` : styles.tab}
              href={tab.href as Route}
              onClick={tab.current ? onCurrent : undefined}
              prefetch={tab.current ? false : undefined}
            >
              <TabImage
                avatar={tab.avatar}
                icon={tab.current ? `${tab.icon}-filled` : tab.icon}
                picture={tab.picture}
              />
              <span className={styles.label}>{tab.label}</span>
            </Link>
          </li>
        ))}
      </ul>
      <button aria-label="Show tabs" className={styles.show} onClick={onShow} type="button">
        <TabImage avatar={current?.avatar} icon={buttonIcon} picture={current?.picture} />
      </button>
    </nav>
  )
}
