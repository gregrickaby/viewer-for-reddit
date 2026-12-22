'use client'

import type { ComponentProps } from 'react'

import { EmbedPreview } from '@/components/design/post/embed-preview'

import { useUnderPost } from './post-open'

/**
 * An embed that unloads when a post opens over its page. A cross-origin player can't be paused,
 * so a new preview replaces it.
 */
export function FeedEmbed(props: ComponentProps<typeof EmbedPreview>) {
  const under = useUnderPost()
  return <EmbedPreview key={under ? 'under' : 'shown'} {...props} />
}
