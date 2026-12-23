import type { Metadata } from 'next'

import { ImageViewerScreen } from '@/components/site/image-viewer-screen'
import { OPEN_GRAPH, TWITTER } from '@/lib/site'

const title = 'Reddit Image Viewer: Pictures, Galleries, and Video'
const description =
  'View Reddit pictures full screen, step through galleries, and play GIFs and videos, all without ads. Free with a Reddit account.'

export const metadata: Metadata = {
  title: 'Reddit Image Viewer',
  description,
  alternates: { canonical: '/reddit-image-viewer' },
  openGraph: { ...OPEN_GRAPH, title, description, url: '/reddit-image-viewer' },
  twitter: { ...TWITTER, title, description },
}

export default function ImageViewerPage() {
  return <ImageViewerScreen />
}
