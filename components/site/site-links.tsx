import Link from 'next/link'

import { Icon } from '@/components/design/ui/icon'
import { SITE } from '@/lib/site'

/** About, Donate, and the source on GitHub, for the footer of the signed-out pages. */
export function SiteLinks() {
  return (
    <nav aria-label="About this site">
      <Link href="/about">About</Link>
      <Link href="/donate">Donate</Link>
      <a href={SITE.links.github} rel="noopener noreferrer" target="_blank">
        GitHub <Icon name="external" size={12} />
      </a>
    </nav>
  )
}
