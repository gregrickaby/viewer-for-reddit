// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { HoverCardBox } from '@/components/design/ui/hover-card'

afterEach(cleanup)

describe('the hover card box', () => {
  it('is a hint popover with the tooltip role', () => {
    const { container } = render(<HoverCardBox id="card">r/pics</HoverCardBox>)
    const box = container.querySelector('#card')!
    expect(box.getAttribute('popover')).toBe('hint')
    expect(box.getAttribute('role')).toBe('tooltip')
  })
})
