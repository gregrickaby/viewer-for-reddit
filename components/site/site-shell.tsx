import '@/app/styles/design-tokens.css'
import '@/app/styles/public-tokens.css'

import Link from 'next/link'
import type { ReactNode } from 'react'

import { Logo } from '@/components/brand/logo'
import { PublicFooter } from '@/components/design/shell/public-footer'
import { PublicHeader } from '@/components/design/shell/public-header'
import { Icon } from '@/components/design/ui/icon'
import { DISCLAIMER, SITE } from '@/lib/site'

import { publicFont } from './public-font'
import { SiteLinks } from './site-links'
import styles from './site.module.css'

/**
 * The frame for every page a signed-out reader can open (landing, the viewer
 * pages, About, Donate, 404): the site name and page links on top, the site
 * links and Reddit disclaimer below. Nothing here reads the session, so these
 * pages prerender.
 */
export function SiteShell({
  children,
  current,
}: {
  children: ReactNode
  /** The header link for this page. */
  current?: '/about' | '/donate'
}) {
  return (
    <div className={`${publicFont.variable} ${styles.page}`}>
      <PublicHeader
        brand={
          <Link aria-label={`${SITE.name} home`} href="/">
            <Logo size={32} />
            {SITE.name}
          </Link>
        }
        links={
          <>
            <Link aria-current={current === '/about' ? 'page' : undefined} href="/about">
              About
            </Link>
            <Link aria-current={current === '/donate' ? 'page' : undefined} href="/donate">
              Donate
            </Link>
          </>
        }
        wideLinks={
          <a href={SITE.links.github} rel="noopener noreferrer" target="_blank">
            GitHub <Icon name="external" size={12} />
          </a>
        }
      />

      <main className={styles.main}>{children}</main>

      <PublicFooter links={<SiteLinks />} note={DISCLAIMER} />
    </div>
  )
}
