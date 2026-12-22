// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { AddToFeedMenu } from '@/components/design/feed/add-to-feed-menu'

afterEach(cleanup)

describe('AddToFeedMenu', () => {
  it('is a client component, so ids are unique on the page and not numbered per server request', () => {
    // A Server Action renders each appended page in its own request, and a server `useId()`
    // restarts at the same value in every one, so two rows would share a panel id.
    const source = readFileSync(
      path.join(process.cwd(), 'components/design/feed/add-to-feed-menu.tsx'),
      'utf8',
    )
    expect(source.trimStart().startsWith("'use client'")).toBe(true)
  })

  it('points each button at its own panel when rows are rendered at different times', () => {
    const first = render(<AddToFeedMenu empty label="r/one" manageHref="/multis" />).container
    const second = render(<AddToFeedMenu empty label="r/two" manageHref="/multis" />).container
    const buttons = [first, second].map((host) => host.querySelector('button')!)
    const panels = [first, second].map((host) => host.querySelector('[popover]')!)
    expect(panels[0]!.id).not.toBe(panels[1]!.id)
    buttons.forEach((button, index) => {
      expect(button.getAttribute('popovertarget')).toBe(panels[index]!.id)
    })
  })
})
