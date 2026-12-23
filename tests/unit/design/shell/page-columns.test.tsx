// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { PageColumns } from '@/components/design/shell/page-columns'

afterEach(cleanup)

describe('PageColumns', () => {
  it('adds nothing around the page without a sidebar', () => {
    const { container } = render(
      <PageColumns>
        <p>Post</p>
      </PageColumns>,
    )
    expect(container.innerHTML).toBe('<p>Post</p>')
  })

  it('puts the sidebar in its own column after the page', () => {
    const { container } = render(
      <PageColumns sidebar={<h2>About</h2>}>
        <p>Post</p>
      </PageColumns>,
    )
    const slot = container.querySelector('[data-page-columns]')!.lastElementChild!
    expect(slot.textContent).toBe('About')
    expect(slot.contains(screen.getByText('Post'))).toBe(false)
    // A sidebar brings its own landmark, so the slot adds none around it.
    expect(screen.queryByRole('complementary')).toBeNull()
  })

  it('gives a scrolling sidebar the scrollbar of a box that scrolls on its own', () => {
    const { container } = render(
      <PageColumns sidebar={<h2>About</h2>} sidebarScrolls>
        <p>Post</p>
      </PageColumns>,
    )
    const slot = container.querySelector('[data-page-columns]')!.lastElementChild!
    expect(slot.classList.contains('scroller')).toBe(true)
  })
})
