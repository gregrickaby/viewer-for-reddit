// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/app/actions/comments', () => ({ postComment: vi.fn() }))
vi.mock('@/lib/toasts', () => ({ toast: vi.fn() }))

const { DesignReplyDetails } = await import('@/components/islands/design-reply-details')

afterEach(cleanup)

describe('DesignReplyDetails', () => {
  it('holds the server form until it opens, then the comment box island', () => {
    const { container } = render(
      <DesignReplyDetails fallback={<i data-fallback="" />} me="spez" parent="t1_c1" />,
    )
    expect(container.querySelector('[data-fallback]')).toBeTruthy()
    const details = container.querySelector('details')!
    details.open = true
    fireEvent(details, new Event('toggle'))
    expect(container.querySelector('[data-fallback]')).toBeNull()
    expect(screen.getByLabelText('Reply')).toBeTruthy()
  })
})
