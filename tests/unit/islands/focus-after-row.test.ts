// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'

import { focusAfterRow } from '@/components/islands/focus-after-row'

afterEach(() => {
  document.body.innerHTML = ''
})

describe('focusAfterRow', () => {
  it.each([
    ["the next row's link", '<li id="row"></li><li><a href="#next">next</a></li>', 'a'],
    ['the section, when the row is the only one', '<li id="row"></li>', 'section'],
  ])('moves to %s without scrolling the page', (_, rows, target) => {
    document.body.innerHTML = `<section><ul>${rows}</ul></section>`
    const element = document.querySelector<HTMLElement>(target)!
    const focus = vi.spyOn(element, 'focus')
    focusAfterRow(document.getElementById('row'))
    expect(focus).toHaveBeenCalledWith({ preventScroll: true })
  })
})
