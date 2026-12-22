import type { MetadataRoute } from 'next'

import { PAGE_COLORS } from '@/lib/launch-screens'
import { SITE } from '@/lib/site'

/** The web app manifest, so the site installs to a home screen with its icon. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE.name,
    short_name: SITE.name,
    description: SITE.tagline,
    id: '/',
    scope: '/',
    start_url: '/home',
    display: 'standalone',
    // One color for both themes: Android builds its launch screen from it.
    background_color: PAGE_COLORS.dark,
    theme_color: PAGE_COLORS.dark,
    // Opaque squares from tools/generate-brand-images.ts, and a cut-out for themed icons. The transparent tab
    // icon (/icon.png) stays out, or a launcher could pick it and show black corners.
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      {
        src: '/icons/icon-512-maskable.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icons/icon-512-monochrome.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'monochrome',
      },
    ],
  }
}
