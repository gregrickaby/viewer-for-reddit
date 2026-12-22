// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { Breadcrumb } from '@/components/design/shell/breadcrumb'

afterEach(cleanup)

describe('breadcrumb', () => {
  it('is a navigation landmark with an arrow and the name of the page it goes back to', () => {
    render(<Breadcrumb href="/home">Home</Breadcrumb>)
    const link = screen.getByRole('link', { name: '← Home' })
    expect(link.getAttribute('href')).toBe('/home')
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' }).contains(link)).toBe(true)
  })
})
