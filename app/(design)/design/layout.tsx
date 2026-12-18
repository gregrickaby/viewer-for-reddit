import '@/app/styles/redesign-tokens.css'

import type { Metadata } from 'next'
import { Suspense } from 'react'

import { FullPageLinks } from '@/components/islands/full-page-links'
import { PopoverDismiss } from '@/components/islands/popover-dismiss'
import { Toaster } from '@/components/islands/toaster'

import { requireDevelopment } from './dev-only'

export const metadata: Metadata = {
  title: 'Design',
  robots: { index: false, follow: false },
}

/**
 * The redesign's tokens share names with the app's (`--accent`, `--border`, `--text-1`), and a
 * stylesheet a client navigation loads stays loaded. Links that leave this page therefore load the
 * next page in full.
 */
export default function DesignLayout({ children }: LayoutProps<'/design'>) {
  requireDevelopment()
  return (
    <>
      <FullPageLinks stay="/design" />
      {children}
      <Toaster />
      <Suspense fallback={null}>
        <PopoverDismiss queryLinks />
      </Suspense>
    </>
  )
}
