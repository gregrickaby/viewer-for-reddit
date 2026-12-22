// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PressAndHold } from '@/components/islands/press-and-hold'

const opened = vi.fn()

beforeEach(() => {
  vi.useFakeTimers()
  opened.mockReset()
  document.body.innerHTML = `
    <ol><li><article data-holdable>
      <a data-who href="/r/pics">r/pics</a>
      <h2><a data-card-link href="/r/pics/comments/abc/t">Title</a></h2>
      <a data-gallery href="/r/pics/comments/abc/t">Picture</a>
      <p id="text">Text</p>
      <button type="button" data-vote>Upvote</button>
      <button type="button" popovertarget="post-menu-abc">More</button>
      <div popover="auto" id="post-menu-abc"><p id="row">Hide</p></div>
    </article></li></ol>`
  document.querySelector('button[popovertarget]')!.addEventListener('click', opened)
  render(<PressAndHold />, { container: document.body.appendChild(document.createElement('div')) })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const q = <T extends Element = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!
const card = () => q('article')

function touch(target: Element, type: string, ...points: [number, number][]) {
  const event = new Event(type, { bubbles: true, cancelable: true })
  const touches = points.map(([clientX, clientY]) => ({ clientX, clientY, target }))
  Object.defineProperty(event, 'touches', { value: type === 'touchend' ? [] : touches })
  target.dispatchEvent(event)
  return event
}

describe('press and hold on a feed post', () => {
  it('turns gray after 0.12s and opens the post menu at 0.5s', () => {
    touch(q('#text'), 'touchstart', [10, 10])
    vi.advanceTimersByTime(119)
    expect(card().hasAttribute('data-pressing')).toBe(false)
    vi.advanceTimersByTime(1)
    expect(card().hasAttribute('data-pressing')).toBe(true)
    vi.advanceTimersByTime(379)
    expect(opened).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(opened).toHaveBeenCalledTimes(1)
    expect(card().hasAttribute('data-held')).toBe(true)
  })

  it('does not open the post when the finger lifts after the menu opened', () => {
    const link = q('[data-card-link]')
    const followed = vi.fn()
    link.addEventListener('click', followed)
    touch(link, 'touchstart', [10, 10])
    vi.advanceTimersByTime(500)
    expect(touch(link, 'touchend').defaultPrevented).toBe(true)
    link.click()
    expect(followed).not.toHaveBeenCalled()
    // Only that one click is swallowed.
    vi.advanceTimersByTime(1000)
    link.addEventListener('click', (event) => event.preventDefault())
    link.click()
    expect(followed).toHaveBeenCalledTimes(1)
  })

  it('lets a quick tap on the sheet through right after the lift', () => {
    const chosen = vi.fn()
    q('#row').addEventListener('click', chosen)
    touch(q('#text'), 'touchstart', [10, 10])
    vi.advanceTimersByTime(500)
    touch(q('#text'), 'touchend')
    vi.advanceTimersByTime(100)
    touch(q('#row'), 'touchstart', [10, 10])
    touch(q('#row'), 'touchend')
    q('#row').click()
    expect(chosen).toHaveBeenCalledTimes(1)
  })

  it('leaves a quick tap alone', () => {
    touch(q('[data-card-link]'), 'touchstart', [10, 10])
    vi.advanceTimersByTime(80)
    expect(touch(q('[data-card-link]'), 'touchend').defaultPrevented).toBe(false)
    vi.advanceTimersByTime(1000)
    expect(opened).not.toHaveBeenCalled()
  })

  it.each([
    ['the finger moves 10px', () => touch(q('#text'), 'touchmove', [10, 21])],
    ['the page scrolls', () => document.dispatchEvent(new Event('scroll'))],
    ['a second finger lands', () => touch(q('#text'), 'touchstart', [10, 10], [50, 50])],
    ['the browser takes the touch', () => touch(q('#text'), 'touchcancel')],
  ])('is cancelled when %s', (_, act) => {
    touch(q('#text'), 'touchstart', [10, 10])
    vi.advanceTimersByTime(200)
    act()
    expect(card().hasAttribute('data-pressing')).toBe(false)
    vi.advanceTimersByTime(1000)
    expect(opened).not.toHaveBeenCalled()
  })

  it('allows a finger that drifts less than 10px', () => {
    touch(q('#text'), 'touchstart', [10, 10])
    touch(q('#text'), 'touchmove', [14, 16])
    vi.advanceTimersByTime(500)
    expect(opened).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['a link to somewhere else', '[data-who]'],
    ['a button', '[data-vote]'],
    ['a row of the open sheet', '#row'],
  ])('keeps the phone behavior on %s', (_, selector) => {
    touch(q(selector), 'touchstart', [10, 10])
    vi.advanceTimersByTime(1000)
    expect(opened).not.toHaveBeenCalled()
    const menu = new Event('contextmenu', { bubbles: true, cancelable: true })
    q(selector).dispatchEvent(menu)
    expect(menu.defaultPrevented).toBe(false)
  })

  it('treats another link to the same post, such as a picture, as the card', () => {
    touch(q('[data-gallery]'), 'touchstart', [10, 10])
    vi.advanceTimersByTime(500)
    expect(opened).toHaveBeenCalledTimes(1)
  })

  it('holds back the callout of the phone while the card is held', () => {
    touch(q('#text'), 'touchstart', [10, 10])
    const menu = new Event('contextmenu', { bubbles: true, cancelable: true })
    q('#text').dispatchEvent(menu)
    expect(menu.defaultPrevented).toBe(true)
  })

  it('stays marked until the sheet closes', () => {
    touch(q('#text'), 'touchstart', [10, 10])
    vi.advanceTimersByTime(500)
    touch(q('#text'), 'touchend')
    expect(card().hasAttribute('data-held')).toBe(true)
    const closed = Object.assign(new Event('toggle'), { newState: 'closed' })
    q('#post-menu-abc').dispatchEvent(closed)
    expect(card().hasAttribute('data-held')).toBe(false)
  })

  it('works on a post appended later', () => {
    const list = q('ol')
    list.insertAdjacentHTML(
      'beforeend',
      '<li><article data-holdable><p id="later">Later</p><button type="button" popovertarget="post-menu-z">More</button><div popover="auto" id="post-menu-z"></div></article></li>',
    )
    const later = vi.fn()
    q('[popovertarget="post-menu-z"]').addEventListener('click', later)
    touch(q('#later'), 'touchstart', [10, 10])
    vi.advanceTimersByTime(500)
    expect(later).toHaveBeenCalledTimes(1)
  })
})
