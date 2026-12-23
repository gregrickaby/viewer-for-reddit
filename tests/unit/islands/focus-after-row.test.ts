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

  it.each([
    [
      'on into the later list, past lists nested in the row',
      '<ol><li><a href="#first">first</a></li><li id="row"><ul><li><a href="#nested">nested</a></li></ul></li></ol>' +
        '<ol><li><a href="#next">next</a></li></ol>',
      '#next',
    ],
    [
      'back into the first list',
      '<ol><li><a href="#previous">previous</a></li></ol><ol><li id="row"></li></ol>',
      '#previous',
    ],
  ])('moves %s of one section', (_, lists, href) => {
    document.body.innerHTML = `<section>${lists}</section>`
    focusAfterRow(document.getElementById('row'))
    expect(document.activeElement?.getAttribute('href')).toBe(href)
  })
})
