'use client'

import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'

import { PageColumns } from '@/components/design/shell/page-columns'
import { isPseudoSubreddit } from '@/lib/feed/feed-source'

/** `/r/<name>` for one community: a `+`, written or escaped, joins several. */
const COMMUNITY_PATH = /^\/r\/([^/+%]+)\/?$/

/**
 * Reserves a community page's sidebar column while the page loads. The server's placeholder
 * can't know the address, which may be Popular, All or several communities with no sidebar.
 */
export function CommunityColumns({ children }: { children: ReactNode }) {
  const name = COMMUNITY_PATH.exec(usePathname() ?? '')?.[1]
  if (!name || isPseudoSubreddit(name)) return children
  return <PageColumns sidebar={<></>}>{children}</PageColumns>
}
