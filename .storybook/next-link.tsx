import type { ComponentProps } from 'react'
import { Link as MockLink } from '@storybook/nextjs-vite/link.mock'

/*
 * Storybook's stand-in for next/link spreads unknown props onto the <a>, so React warns about
 * `transitionTypes`. The real Link drops it; this wrapper does the same and keeps the mock's
 * click handling.
 */
export default function Link({
  transitionTypes: _transitionTypes,
  ...props
}: ComponentProps<typeof MockLink> & { transitionTypes?: string[] }) {
  return <MockLink {...props} />
}

export { useLinkStatus } from '@storybook/nextjs-vite/link.mock'
