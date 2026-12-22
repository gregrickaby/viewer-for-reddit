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
    const aside = screen.getByRole('complementary')
    expect(aside.textContent).toBe('About')
    expect(aside.contains(screen.getByText('Post'))).toBe(false)
    expect(container.querySelector('[data-page-columns]')?.lastElementChild).toBe(aside)
  })
})
