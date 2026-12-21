'use client'

import type { ReactNode } from 'react'
import { useFormStatus } from 'react-dom'

import { Button } from '@/components/design/button'

/**
 * The design `Button` as a submit button that shows it's working: disabled and `aria-busy` while
 * its form's action runs.
 */
export function DesignPendingButton({
  children,
  size,
  variant = 'primary',
}: {
  children: ReactNode
  size?: 'default' | 'sm'
  variant?: 'primary' | 'secondary'
}) {
  const { pending } = useFormStatus()
  return (
    <Button aria-busy={pending} disabled={pending} size={size} type="submit" variant={variant}>
      {children}
    </Button>
  )
}
