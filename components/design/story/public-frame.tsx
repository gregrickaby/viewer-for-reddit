import type { ReactNode } from 'react'

import { publicFont } from '@/components/site/public-font'

/** The typeface the signed-out pages set around their components, for a story of one of them. */
export function inPublicFont(Story: () => ReactNode) {
  return (
    <div
      className={publicFont.variable}
      style={{ fontFamily: 'var(--font-reddit-sans), system-ui' }}
    >
      <Story />
    </div>
  )
}
