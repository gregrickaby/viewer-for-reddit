// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { EmptyState } from '@/components/design/ui/empty-state'

afterEach(cleanup)

describe('empty state', () => {
  it('renders a level 2 heading, body text, and no action or alert by default', () => {
    render(
      <EmptyState title="Nothing here yet">There are no posts to show for this sort.</EmptyState>,
    )
    const heading = screen.getByRole('heading', { level: 2, name: 'Nothing here yet' })
    expect(heading.tagName).toBe('H2')
    expect(screen.getByText('There are no posts to show for this sort.')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it.each([
    [1, 'H1'],
    [2, 'H2'],
    [3, 'H3'],
  ] as const)('renders a level %i heading', (headingLevel, tag) => {
    render(
      <EmptyState headingLevel={headingLevel} title="Heading">
        Body
      </EmptyState>,
    )
    const heading = screen.getByRole('heading', { level: headingLevel, name: 'Heading' })
    expect(heading.tagName).toBe(tag)
  })

  it('marks the title and text as an alert and keeps the action outside it', () => {
    render(
      <EmptyState action={<button type="button">Try again</button>} alert title="Couldn't load">
        Reddit may be busy or rate-limiting us.
      </EmptyState>,
    )
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain("Couldn't load")
    expect(alert.querySelector('h2')?.textContent).toBe("Couldn't load")
    const button = screen.getByRole('button', { name: 'Try again' })
    expect(alert.contains(button)).toBe(false)
  })
})
