import '@/app/styles/redesign-tokens.css'

import type { Metadata } from 'next'
import { Suspense } from 'react'

import { PopoverDismiss } from '@/components/islands/popover-dismiss'
import { Toaster } from '@/components/islands/toaster'

import { requireDevelopment } from './dev-only'

export const metadata: Metadata = {
  title: 'Design',
  robots: { index: false, follow: false },
}

export default function DesignLayout({ children }: LayoutProps<'/design'>) {
  requireDevelopment()
  return (
    <>
      {children}
      <Toaster />
      <Suspense fallback={null}>
        <PopoverDismiss queryLinks />
      </Suspense>
    </>
  )
}
