import type { ReactNode } from 'react'

import { Notice } from '@/components/design/ui/notice'

const MESSAGES = {
  gallery: 'Reddit is processing the pictures.',
  video: 'Reddit is processing the video.',
}

interface MediaProcessingProps {
  /** What Reddit is working on. */
  kind: 'gallery' | 'video'
  /** The media, once it is ready. It takes the message's place. */
  children?: ReactNode
}

/**
 * Stands in a link post's card while Reddit processes an upload, then holds the media. While it is
 * on the card, a reader with script doesn't see the post's bare address.
 *
 * @summary the notice for media Reddit is still processing
 */
export function MediaProcessing({ children, kind }: MediaProcessingProps) {
  return <div data-replaces-link="">{children ?? <Notice>{MESSAGES[kind]}</Notice>}</div>
}
