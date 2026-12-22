import { GLOBALS_UPDATED } from 'storybook/internal/core-events'
import { addons } from 'storybook/preview-api'
import { expect, waitFor } from 'storybook/test'

/** The theme this story really rendered in, read from the page, not from the run's settings. */
export function currentTheme(): 'light' | 'dark' {
  const theme = document.documentElement.dataset.theme
  // The theme decorator sets `data-theme` in an effect, so a play function that starts first
  // sees none, and the page follows the device like "system".
  if (theme === undefined || theme === 'system') {
    return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }
  return theme === 'dark' ? 'dark' : 'light'
}

/** Picks the expected value for the theme being tested, so color checks hold in light and dark. */
export function byTheme<T>(light: T, dark: T): T {
  return currentTheme() === 'dark' ? dark : light
}

/** True on a touch screen, where the 44px tap areas apply. */
export function isCoarsePointer(): boolean {
  return matchMedia('(pointer: coarse)').matches
}

/**
 * On a touch screen, a tap 22px above and below the element's center must still reach the
 * element, which is a 44px tall target. It asks the browser what is at each point, so it
 * fails if the tap area is missing or smaller. It does nothing when the pointer is fine.
 */
export async function expectTapArea(element: HTMLElement) {
  if (!isCoarsePointer()) return
  // Under the test runner the story sits at the page's corner; the margin keeps the tap area on screen.
  const body = element.ownerDocument.body
  const padding = body.style.padding
  body.style.padding = '48px'
  try {
    const { left, top, width, height } = element.getBoundingClientRect()
    const x = left + width / 2
    for (const y of [top + height / 2 - 21.5, top + height / 2 + 21.5]) {
      const hit = element.ownerDocument.elementFromPoint(x, y)
      await expect(hit === element || element.contains(hit)).toBe(true)
    }
  } finally {
    body.style.padding = padding
  }
}

/** The element's box in pixels, rounded to whole pixels. */
export function boxOf(element: Element) {
  const { width, height } = element.getBoundingClientRect()
  return { width: Math.round(width), height: Math.round(height) }
}

/**
 * Waits until nothing on the element or inside it is sliding, scaling or fading, so a size,
 * position or color is read at rest. A busy machine can stretch a short ease past what `waitFor`
 * allows. It skips looping animations, which never end, and the very long transition that hides
 * autofill's fill. A story that reads a looping element reads its laid-out size instead, because
 * a turned box measures wider.
 */
export async function atRest(element: Element = document.documentElement) {
  const moving = () =>
    element
      .getAnimations({ subtree: true })
      .filter(
        (animation) =>
          animation.playState === 'running' &&
          Number(animation.effect?.getComputedTiming().endTime) < 60_000,
      )
  for (let left = moving(); left.length > 0; left = moving()) {
    await Promise.allSettled(left.map((animation) => animation.finished))
  }
}

function hasForcedRules() {
  return [...document.styleSheets].some((sheet) =>
    [...sheet.cssRules].some((rule) => rule.cssText.includes('.pseudo-')),
  )
}

/**
 * Waits until the pseudo states addon has forced the pressed and focused looks, and fails if it
 * never does. Under Vitest the addon adds its classes after the first render and rewrites the
 * stylesheets only once the story has finished, which is after `play`, so the rewrite is
 * triggered here.
 */
async function settleForcedStates(canvasElement: HTMLElement) {
  await waitFor(() => expect(canvasElement.querySelector('[class*="pseudo-"]')).not.toBeNull())
  addons.getChannel().emit(GLOBALS_UPDATED)
  await waitFor(() => expect(hasForcedRules()).toBe(true))
}

/** The computed value of one property on a cell and everything inside it. */
function styleOf(cell: Element, property: 'backgroundColor' | 'outlineStyle') {
  return [cell, ...cell.querySelectorAll('*')]
    .map((element) => getComputedStyle(element)[property])
    .join('|')
}

/**
 * In a state table, a Pressed cell must differ from the Normal cell in its fill, and a Focused
 * cell in its outline. It fails when the addon did nothing, so a screenshot cannot pass with
 * the forced states missing. Pass `pressed: false` for a part that has no pressed change.
 */
function expectForcedStatesShow(canvasElement: HTMLElement, pressed: boolean) {
  const rows = [...canvasElement.querySelectorAll('tbody tr')]
  const differs = (state: string, property: 'backgroundColor' | 'outlineStyle') =>
    rows.some((row) => {
      const normal = row.querySelector('[data-state="normal"] :is(button, a)')?.closest('td')
      const forced = row.querySelector(`[data-state="${state}"] :is(button, a)`)?.closest('td')
      return !!normal && !!forced && styleOf(normal, property) !== styleOf(forced, property)
    })
  if (pressed) expect(differs('pressed', 'backgroundColor')).toBe(true)
  expect(differs('focused', 'outlineStyle')).toBe(true)
}

/**
 * True where `expectApprovedLook` compares a picture: the Vitest run that checks screenshots,
 * in Chromium on a desktop screen. A story that prepares for the picture does so only then.
 */
export function comparesLooks(): boolean {
  return (
    !!import.meta.env.SB_SCREENSHOTS &&
    !isCoarsePointer() &&
    navigator.userAgent.includes('Chrome/')
  )
}

/**
 * Compares what the story drew with the screenshot the owner approved, for the theme being
 * tested. It runs only in the Vitest run that compares screenshots, in Chromium on a desktop
 * screen, and does nothing in the Storybook UI. Baselines live in `__screenshots__` next to
 * the stories; `npm run test:storybook:update` rewrites them. A story that isn't a table of
 * forced states passes `forcedStates: false`, and one that opens over the page passes `element`
 * to photograph that instead of the canvas's first child. `allowedPixels` is how many pixels may
 * differ, for a story whose photos Chromium shrinks slightly differently from run to run.
 */
export async function expectApprovedLook(
  canvasElement: HTMLElement,
  name: string,
  {
    forcedStates = true,
    pressed = true,
    element,
    allowedPixels = 0,
  }: { forcedStates?: boolean; pressed?: boolean; element?: Element; allowedPixels?: number } = {},
) {
  if (!comparesLooks()) return
  const [{ expect: browserExpect }, { page }] = await Promise.all([
    import('vitest'),
    import('vitest/browser'),
  ])
  await document.fonts.ready
  if (forcedStates) {
    await settleForcedStates(canvasElement)
    expectForcedStatesShow(canvasElement, pressed)
  }
  // The width of the scrollbar gutter follows the Mac's scrollbar setting, which would move a
  // centered panel by half a pixel.
  const { scrollbarGutter } = document.documentElement.style
  document.documentElement.style.scrollbarGutter = 'auto'
  const target = element ?? canvasElement.firstElementChild!
  const windowSize = { width: innerWidth, height: innerHeight }
  try {
    // A picture of an element taller than the window is blank below the window, so the window
    // grows to hold the element first.
    if (target.getBoundingClientRect().bottom > innerHeight) {
      const needed = Math.ceil(target.getBoundingClientRect().bottom + scrollY)
      await page.viewport(windowSize.width, needed)
      await document.fonts.ready
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      if (target.getBoundingClientRect().bottom > innerHeight) {
        throw new Error(
          `${name}: the element ends at ${Math.ceil(target.getBoundingClientRect().bottom)}px, below the ${innerHeight}px window, so its picture would be cut.`,
        )
      }
    }
    await browserExpect
      .element(page.elementLocator(target))
      .toMatchScreenshot(`${name}-${currentTheme()}`, {
        comparatorOptions: { allowedMismatchedPixels: allowedPixels },
      })
  } finally {
    document.documentElement.style.scrollbarGutter = scrollbarGutter
    if (innerHeight !== windowSize.height) {
      await page.viewport(windowSize.width, windowSize.height)
    }
  }
}

/**
 * Moves the real mouse over the element, so `:hover` applies. Storybook's `userEvent.hover` only
 * sends events, which never set `:hover`. It needs the Vitest browser, so it returns false in the
 * Storybook UI and on a touch screen, where nothing hovers. `position` is where in the element the
 * mouse goes, from its top left corner; the middle without it.
 */
export async function hoverWithMouse(
  element: Element,
  position?: { x: number; y: number },
): Promise<boolean> {
  if (!('__vitest_browser__' in globalThis) || !matchMedia('(hover: hover)').matches) return false
  const { userEvent } = await import('vitest/browser')
  await userEvent.hover(element, position && { position })
  return true
}

/**
 * Presses a key on the focused element for real, so the browser's own behavior applies, such as
 * an arrow key moving a range slider. Storybook's `userEvent.keyboard` only sends events. It
 * needs the Vitest browser, so it returns false in the Storybook UI.
 */
export async function pressKey(key: string): Promise<boolean> {
  return pressKeys(`{${key}}`)
}

/** Presses keys for real as `userEvent.keyboard` reads them, such as `{Shift>}{Tab}{/Shift}`. */
export async function pressKeys(keys: string): Promise<boolean> {
  if (!('__vitest_browser__' in globalThis)) return false
  const { userEvent } = await import('vitest/browser')
  await userEvent.keyboard(keys)
  return true
}

/**
 * Clicks the point with the real mouse, so the browser's own pointer handling applies, such as
 * a tap outside a popover closing it. It needs the Vitest browser, so it returns false in the
 * Storybook UI.
 */
export async function clickAt(x: number, y: number): Promise<boolean> {
  if (!('__vitest_browser__' in globalThis)) return false
  const { page } = await import('vitest/browser')
  await page.elementLocator(document.documentElement).click({ position: { x, y } })
  return true
}

let interactive = false

/** Turns the interactive mode of `interact` on for a hidden test story, and off again after it. */
export function setInteractive(on: boolean) {
  interactive = on
}

/**
 * Runs the steps of a check that change what the screen shows: opening or closing a cover,
 * pressing play, turning a page. A story a person opens never leaves its named state while it
 * loads, so these run only in the hidden test stories, which also compare the pictures taken
 * after the steps. The steps before the call run everywhere.
 */
export async function interact(run: () => Promise<void>) {
  if (interactive) await run()
}

/** Runs a play function in a hidden test story: its `interact` steps run. */
export function withMoves<Context>(play: (context: Context) => Promise<void>) {
  return async (context: Context) => {
    setInteractive(true)
    try {
      await play(context)
    } finally {
      setInteractive(false)
    }
  }
}

/**
 * Holds every CSS animation at its first frame and nothing focused or hovered, so a looping
 * story's picture is the same every run, then compares the approved look and lets the animations
 * run again.
 */
export async function expectSteadyLook(canvasElement: HTMLElement, name: string) {
  ;(document.activeElement as HTMLElement | null)?.blur()
  const turns = document.getAnimations().filter((animation) => animation instanceof CSSAnimation)
  for (const animation of turns) {
    animation.pause()
    animation.currentTime = 0
  }
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  try {
    await expectApprovedLook(canvasElement, name, { forcedStates: false })
  } finally {
    for (const animation of turns) animation.play()
  }
}

/**
 * Asserts that every element starts at the same left edge, to the pixel. Pass the thing a
 * reader's eye follows: a heading's text, a radio, a switch label. Each edge is the content box's,
 * so a heading's own padding counts as the space before its text.
 */
export async function expectSameLeftEdge(elements: ReadonlyArray<Element>, edge?: number) {
  const lefts = elements.map((element) => {
    const style = getComputedStyle(element)
    const inset = parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth)
    return Math.round((element.getBoundingClientRect().left + inset) * 10) / 10
  })
  await expect(new Set(lefts).size, `left edges: ${lefts.join(', ')}`).toBe(1)
  if (edge !== undefined) await expect(lefts[0]).toBe(edge)
}
