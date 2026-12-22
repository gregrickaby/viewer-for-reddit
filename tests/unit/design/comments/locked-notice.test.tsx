// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { LockedNotice } from '@/components/design/comments/locked-notice'

afterEach(cleanup)

describe('locked notice', () => {
  it('says new comments cannot be posted, with a lock that has no name of its own', () => {
    const { container } = render(<LockedNotice />)
    expect(screen.getByText('Locked post. New comments cannot be posted.')).toBeTruthy()
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
  })
})
