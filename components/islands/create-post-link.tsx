'use client'

import { usePathname } from 'next/navigation'

import { CreateLink } from '@/components/design/shell/create-link'
import { createHref } from '@/lib/create-href'

/** The header's Create link, aimed at the community on screen. */
export function CreatePostLink() {
  return <CreateLink href={createHref(usePathname())} />
}
