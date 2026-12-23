'use client'

import type { ReactNode } from 'react'

import { useReloadOnReturn } from '@/components/islands/hooks/use-reload-on-return'

/**
 * Reloads the page when the reader comes back to a drawn child that failed.
 *
 * @summary reloads the page on returning to a failed panel
 */
export function ReloadOnReturn({ children, endsAt }: { children: ReactNode; endsAt?: number }) {
  useReloadOnReturn(typeof children === 'object' && children !== null ? children : null, {
    endsAt,
  })
  return children
}
