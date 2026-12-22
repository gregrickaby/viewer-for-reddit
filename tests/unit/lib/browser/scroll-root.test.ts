// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'

import { scrollRoot } from '@/lib/browser/scroll-root'

afterEach(() => document.body.replaceChildren())

function inside(overflowY: string) {
  document.body.innerHTML = `<div data-scroll-root style="overflow-y: ${overflowY}"><p><span id="x"></span></p></div>`
  return document.querySelector('#x')
}

describe('scrollRoot', () => {
  it('finds the post that scrolls on its own', () => {
    expect(scrollRoot(inside('auto'))).toBe(document.querySelector('[data-scroll-root]'))
    expect(scrollRoot(inside('scroll'))).toBe(document.querySelector('[data-scroll-root]'))
  })

  it('still finds it while a menu locks its scrolling', () => {
    expect(scrollRoot(inside('hidden'))).toBe(document.querySelector('[data-scroll-root]'))
  })

  it('is the window when that post scrolls with the page, as with a mouse', () => {
    expect(scrollRoot(inside('visible'))).toBeNull()
  })

  it('is the window everywhere else', () => {
    document.body.innerHTML = '<p id="x"></p>'
    expect(scrollRoot(document.querySelector('#x'))).toBeNull()
    expect(scrollRoot(null)).toBeNull()
  })
})
