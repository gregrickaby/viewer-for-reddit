'use client'

import { useEffect } from 'react'

import { setCommunityIcons } from '@/lib/browser/community-icons'
import type { ScopeCommunity } from '@/lib/community-scope'

/** Hands the sidebar's community pictures to the search box. Draws nothing. */
export function CommunityIcons({ communities }: { communities: ScopeCommunity[] }) {
  useEffect(() => setCommunityIcons(communities), [communities])
  return null
}
