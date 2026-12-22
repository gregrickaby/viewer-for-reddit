import type { CSSProperties, ReactNode } from 'react'
import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import {
  byTheme,
  expectApprovedLook,
  hoverWithMouse,
  pressKey,
  withMoves,
} from '@/components/design/story/play'
import { Action } from '@/components/design/ui/action'
import { Button } from '@/components/design/ui/button'
import { Tooltip } from '@/components/design/ui/tooltip'

const HIDDEN = ['!dev', '!autodocs', '!manifest']

const meta = preview.meta({
  title: 'Atoms/Tooltip',
  component: Tooltip,
  parameters: { layout: 'fullscreen' },
})

const FILL = ['rgb(14, 17, 19)', 'rgb(255, 255, 255)'] as const
const TEXT = ['rgb(238, 241, 243)', 'rgb(24, 28, 31)'] as const

const SHARE = 'Copy a link to this post'
/** Short enough to sit beside the button on a 390px phone in any font. */
const SIDE = 'Copy link'
const LONG =
  'Posts in this community are reviewed by the moderators before they show up in the feed, so a new post can take up to a day to appear, and a post that breaks a rule is removed with a note saying which one.'

function stage(style: CSSProperties = {}): CSSProperties {
  return { boxSizing: 'border-box', display: 'flex', gap: 16, padding: '24px 16px 96px', ...style }
}

function Stage({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <div style={stage(style)}>{children}</div>
}

function ShareAction({
  placement,
  text = SHARE,
}: {
  placement?: 'bottom' | 'right'
  text?: string
}) {
  return (
    <Tooltip placement={placement} text={text}>
      <Action aria-label="Share" icon="share" place="post" />
    </Tooltip>
  )
}

/** The pieces of the first tooltip in the canvas. */
function parts(root: HTMLElement, index = 0) {
  const tip = root.querySelectorAll<HTMLElement>('[data-tooltip]')[index]!
  const anchor = tip.previousElementSibling as HTMLElement
  const box = tip.firstElementChild as HTMLElement
  const arrow = box.lastElementChild as HTMLElement
  return { anchor, arrow, box, tip }
}

function isShown(tip: HTMLElement) {
  return tip.matches(':popover-open')
}

/** Opens the tooltip the way a keyboard user does, and waits for it to show. */
async function openByKeyboard(
  root: HTMLElement,
  userEvent: { tab: () => Promise<void> },
  index = 0,
) {
  const { tip } = parts(root, index)
  for (let i = 0; i <= index; i++) await userEvent.tab()
  await waitFor(() => expect(isShown(tip)).toBe(true))
}

type Side = 'top' | 'bottom' | 'left' | 'right'

function near(value: number, wanted: number, tolerance = 0.75) {
  return expect(Math.abs(value - wanted)).toBeLessThanOrEqual(tolerance)
}

/**
 * What a tooltip must look like whenever it is open, on the side of the button it is meant to
 * be on: 8px off the button, the arrow on the facing edge and on the middle of the button, the
 * approved colors and type, 25rem at most, and wholly on the screen. Nothing here depends on how
 * wide the font is.
 */
async function expectOpen(root: HTMLElement, side: Side, { index = 0 } = {}) {
  const { anchor, arrow, box, tip } = parts(root, index)
  await expect(isShown(tip)).toBe(true)
  const b = box.getBoundingClientRect()
  const a = anchor.getBoundingClientRect()
  const r = arrow.getBoundingClientRect()
  const away: Record<Side, number> = {
    bottom: b.top - a.bottom,
    top: a.top - b.bottom,
    right: b.left - a.right,
    left: a.left - b.right,
  }
  near(away[side], 8)
  if (side === 'bottom' || side === 'top') {
    near((r.left + r.right) / 2, (a.left + a.right) / 2, 1)
    near(r.width, 8)
    near(r.height, 4)
    near(side === 'bottom' ? r.bottom : r.top, side === 'bottom' ? b.top : b.bottom)
  } else {
    near((r.top + r.bottom) / 2, (a.top + a.bottom) / 2, 1)
    near(r.width, 4)
    near(r.height, 8)
    near(side === 'right' ? r.left + r.width : r.left, side === 'right' ? b.left : b.right)
  }
  const style = getComputedStyle(box)
  await expect(style.backgroundColor).toBe(byTheme(...FILL))
  await expect(style.color).toBe(byTheme(...TEXT))
  await expect(getComputedStyle(arrow).backgroundColor).toBe(byTheme(...FILL))
  await expect(style.fontWeight).toBe('600')
  await expect(style.fontSize).toBe('12px')
  await expect(style.lineHeight).toBe('16px')
  await expect(style.padding).toBe('8px')
  await expect(style.borderRadius).toBe('4px')
  await expect(style.boxShadow).toContain('0px 4px 8px')
  await expect(style.boxShadow).toContain('0px 6px 12px')
  const alphas = [...style.boxShadow.matchAll(/rgba?\(([^)]+)\)/g)].map((match) =>
    Number(match[1]!.split(',')[3] ?? 1),
  )
  const [near1, far1] = byTheme([0.1, 0.25], [0.2, 0.5])
  near(alphas[0]!, near1, 0.01)
  near(alphas[1]!, far1, 0.01)
  await expect(b.width).toBeLessThanOrEqual(400 + 0.5)
  const screenWidth = document.documentElement.clientWidth
  await expect(b.left).toBeGreaterThanOrEqual(8 - 0.5)
  await expect(b.right).toBeLessThanOrEqual(screenWidth - 8 + 0.5)
  await expect(b.top).toBeGreaterThanOrEqual(-0.5)
  await expect(b.bottom).toBeLessThanOrEqual(innerHeight + 0.5)
  await expect(getComputedStyle(tip).transitionDuration).toBe('0s')
  await expect(getComputedStyle(tip).animationName).toBe('none')
}

/** The text is the button's description: the button points at the tooltip, which has the role. */
async function expectDescribes(root: HTMLElement, text: string, index = 0) {
  const { anchor, tip } = parts(root, index)
  await expect(tip).toHaveAttribute('role', 'tooltip')
  await expect(tip).not.toHaveAttribute('aria-hidden')
  await expect(anchor.getAttribute('aria-describedby')!.split(' ')).toContain(tip.id)
  await expect(anchor).toHaveAccessibleDescription(text)
}

/** Waits for something that has to hold for as long as a tooltip would take to open or close. */
function settle(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Below the button, the default: 8px away, centered, with the arrow on the top edge on the middle
 * of the button. Opened with the keyboard, so it shows at once. The text isn't the button's name,
 * so it is its description, read after "Share".
 *
 * @summary a tooltip below its button
 */
export const Bottom = meta.story({
  render: () => (
    <Stage style={{ justifyContent: 'center' }}>
      <ShareAction />
    </Stage>
  ),
  play: async ({ canvasElement, userEvent }) => {
    await openByKeyboard(canvasElement, userEvent)
    await expectOpen(canvasElement, 'bottom')
    await expectDescribes(canvasElement, SHARE)
    await expect(parts(canvasElement).tip.textContent).toBe(SHARE)
    await expectApprovedLook(canvasElement, 'tooltip-bottom', { forcedStates: false })
  },
})

/**
 * Beside the button: 8px off its end edge, centered on it, with the arrow on the facing edge.
 *
 * @summary a tooltip to the right of its button
 */
export const Right = meta.story({
  render: () => (
    <Stage style={{ justifyContent: 'center', padding: '48px 16px' }}>
      <ShareAction placement="right" text={SIDE} />
    </Stage>
  ),
  play: async ({ canvasElement, userEvent }) => {
    await openByKeyboard(canvasElement, userEvent)
    await expectOpen(canvasElement, 'right')
    await expectApprovedLook(canvasElement, 'tooltip-right', { forcedStates: false })
  },
})

/**
 * Text longer than 25rem wraps inside the box and never leaves the screen, so on a phone it is as
 * wide as the screen less 8px each side.
 *
 * @summary a tooltip with long text
 */
export const LongText = meta.story({
  name: 'Long text',
  render: () => (
    <Stage style={{ justifyContent: 'center' }}>
      <Tooltip text={LONG}>
        <Button variant="secondary">Submit post</Button>
      </Tooltip>
    </Stage>
  ),
  play: async ({ canvasElement, userEvent }) => {
    await openByKeyboard(canvasElement, userEvent)
    await expectOpen(canvasElement, 'bottom')
    const { box } = parts(canvasElement)
    await expect(box.getBoundingClientRect().height).toBeGreaterThan(16 * 3 + 16)
    await expectDescribes(canvasElement, LONG)
    await expectApprovedLook(canvasElement, 'tooltip-long', { forcedStates: false })
  },
})

/**
 * A button at the bottom of the screen: there is no room below, so the tooltip flips above it,
 * and the arrow moves to the bottom edge, pointing down.
 *
 * @summary a tooltip that flipped above its button
 */
export const Flipped = meta.story({
  render: () => (
    <Stage
      style={{ alignItems: 'flex-end', blockSize: '100vh', justifyContent: 'center', padding: 16 }}
    >
      <ShareAction />
    </Stage>
  ),
  play: async ({ canvasElement, userEvent }) => {
    await openByKeyboard(canvasElement, userEvent)
    await expectOpen(canvasElement, 'top')
    await expectApprovedLook(canvasElement, 'tooltip-flipped', { forcedStates: false })
  },
})

/**
 * A button at the end of the screen: the tooltip slides along its edge to stay 8px inside, and the
 * arrow still points at the middle of the button.
 *
 * @summary a tooltip that shifted to stay on the screen
 */
export const Shifted = meta.story({
  render: () => (
    <Stage style={{ justifyContent: 'flex-end', paddingInline: 16 }}>
      <Tooltip text="Copy a link to this post and send it to a friend">
        <Action aria-label="Share" icon="share" place="post" />
      </Tooltip>
    </Stage>
  ),
  play: async ({ canvasElement, userEvent }) => {
    await openByKeyboard(canvasElement, userEvent)
    await expectOpen(canvasElement, 'bottom')
    const { box } = parts(canvasElement)
    near(box.getBoundingClientRect().right, document.documentElement.clientWidth - 8, 1)
    await expectApprovedLook(canvasElement, 'tooltip-shifted', { forcedStates: false })
  },
})

/**
 * On a page that reads right to left, "right" puts the tooltip at the button's end, which is its
 * left, with the arrow on the facing edge.
 *
 * @summary a tooltip beside its button in a right-to-left page
 */
export const RightToLeft = meta.story({
  name: 'Right to left',
  render: () => (
    <div dir="rtl">
      <Stage style={{ justifyContent: 'center', padding: '48px 16px' }}>
        <ShareAction placement="right" text={SIDE} />
      </Stage>
    </div>
  ),
  play: async ({ canvasElement, userEvent }) => {
    await openByKeyboard(canvasElement, userEvent)
    await expectOpen(canvasElement, 'left')
    await expectApprovedLook(canvasElement, 'tooltip-rtl', { forcedStates: false })
  },
})

/**
 * Text that repeats the button's name adds nothing for a screen reader, so the tooltip is hidden
 * from it and the button gets no description.
 *
 * @summary a tooltip that repeats the button's name
 */
export const RepeatsName = meta.story({
  name: 'Repeats the name',
  render: () => (
    <Stage style={{ justifyContent: 'center' }}>
      <Tooltip text="More">
        <Action aria-label="More" icon="more" place="post" />
      </Tooltip>
    </Stage>
  ),
  play: async ({ canvasElement, userEvent }) => {
    await openByKeyboard(canvasElement, userEvent)
    await expectOpen(canvasElement, 'bottom')
    const { anchor, tip } = parts(canvasElement)
    await expect(tip).toHaveAttribute('aria-hidden', 'true')
    await expect(tip).not.toHaveAttribute('role')
    await expect(anchor).not.toHaveAttribute('aria-describedby')
    await expect(anchor).toHaveAccessibleName('More')
    await expect(anchor).toHaveAccessibleDescription('')
  },
})

/**
 * It works on a link too, and keeps the description the link already had, after its own.
 *
 * @summary a tooltip on a link that has a description
 */
export const OnLink = meta.story({
  name: 'On a link',
  render: () => (
    <Stage style={{ justifyContent: 'center' }}>
      <p hidden id="link-note">
        Opens the comments.
      </p>
      <Tooltip text="Read what people said about this post">
        <a aria-describedby="link-note" href="https://www.reddit.com/r/PugLife/comments/abc123/">
          1.2K comments
        </a>
      </Tooltip>
    </Stage>
  ),
  play: async ({ canvasElement, userEvent }) => {
    await openByKeyboard(canvasElement, userEvent)
    await expectOpen(canvasElement, 'bottom')
    const { anchor, tip } = parts(canvasElement)
    await expect(anchor.getAttribute('aria-describedby')).toBe(`link-note ${tip.id}`)
    await expect(anchor).toHaveAccessibleDescription(
      'Opens the comments. Read what people said about this post',
    )
    await expect(anchor).toHaveAccessibleName('1.2K comments')
  },
})

/** Resting the mouse on the button opens the tooltip after 750ms, and not before. */
export const Hover = meta.story({
  tags: HIDDEN,
  render: () => (
    <Stage style={{ justifyContent: 'center' }}>
      <ShareAction />
    </Stage>
  ),
  play: withMoves(async ({ canvasElement }) => {
    const { anchor, tip } = parts(canvasElement)
    const start = performance.now()
    if (!(await hoverWithMouse(anchor))) return
    await expect(isShown(tip)).toBe(false)
    await waitFor(() => expect(isShown(tip)).toBe(true), { timeout: 3000 })
    await expect(performance.now() - start).toBeGreaterThanOrEqual(740)
    await expectOpen(canvasElement, 'bottom')
  }),
})

/** The pointer can leave the button and cross the gap onto the tooltip, which stays open until the pointer leaves it. */
export const Crossing = meta.story({
  tags: HIDDEN,
  render: () => (
    <Stage style={{ justifyContent: 'center' }}>
      <ShareAction />
      <span data-elsewhere>Elsewhere</span>
    </Stage>
  ),
  play: withMoves(async ({ canvasElement }) => {
    const { anchor, tip } = parts(canvasElement)
    if (!(await hoverWithMouse(anchor))) return
    await waitFor(() => expect(isShown(tip)).toBe(true), { timeout: 3000 })
    await hoverWithMouse(tip)
    await settle(400)
    await expect(isShown(tip)).toBe(true)
    await hoverWithMouse(canvasElement.querySelector('[data-elsewhere]')!)
    await waitFor(() => expect(isShown(tip)).toBe(false))
  }),
})

/** Keyboard focus opens it at once, and moving focus away closes it. */
export const Focus = meta.story({
  tags: HIDDEN,
  render: () => (
    <Stage style={{ justifyContent: 'center' }}>
      <ShareAction />
      <Button variant="secondary">Next</Button>
    </Stage>
  ),
  play: withMoves(async ({ canvasElement, userEvent }) => {
    const { tip } = parts(canvasElement)
    await userEvent.tab()
    await expect(isShown(tip)).toBe(true)
    await userEvent.tab()
    await waitFor(() => expect(isShown(tip)).toBe(false))
  }),
})

/** Escape closes it and leaves the focus where it was. */
export const Escape = meta.story({
  tags: HIDDEN,
  render: () => (
    <Stage style={{ justifyContent: 'center' }}>
      <ShareAction />
    </Stage>
  ),
  play: withMoves(async ({ canvasElement, userEvent }) => {
    const { anchor, tip } = parts(canvasElement)
    await openByKeyboard(canvasElement, userEvent)
    if (!(await pressKey('Escape'))) await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(isShown(tip)).toBe(false))
    await expect(anchor).toHaveFocus()
  }),
})

/**
 * Inside a panel that closes on Escape: the first Escape closes only the tooltip, and the panel
 * stays open until the second.
 */
export const EscapeInPanel = meta.story({
  name: 'Escape in a panel',
  tags: HIDDEN,
  render: () => (
    <Stage style={{ justifyContent: 'center' }}>
      <button popoverTarget="tooltip-story-panel" type="button">
        Open panel
      </button>
      <div
        aria-label="Share options"
        id="tooltip-story-panel"
        popover="auto"
        role="dialog"
        style={{ padding: 24 }}
      >
        <ShareAction />
      </div>
    </Stage>
  ),
  play: withMoves(async ({ canvasElement, userEvent }) => {
    const panel = canvasElement.querySelector<HTMLElement>('#tooltip-story-panel')!
    const { tip } = parts(canvasElement)
    panel.showPopover()
    await waitFor(() => expect(panel.matches(':popover-open')).toBe(true))
    const share = canvasElement.querySelector<HTMLElement>('button[aria-label="Share"]')!
    // Keyboard focus, as a person arrives in the panel with Tab.
    await userEvent.tab()
    if (document.activeElement !== share) await userEvent.tab()
    await expect(share).toHaveFocus()
    await waitFor(() => expect(isShown(tip)).toBe(true))
    if (!(await pressKey('Escape'))) await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(isShown(tip)).toBe(false))
    await expect(panel.matches(':popover-open')).toBe(true)
    if (!(await pressKey('Escape'))) await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(panel.matches(':popover-open')).toBe(false))
  }),
})

/** Pressing the button closes it, and it stays closed until the pointer leaves and comes back. */
export const Press = meta.story({
  tags: HIDDEN,
  render: () => (
    <Stage style={{ justifyContent: 'center' }}>
      <ShareAction />
    </Stage>
  ),
  play: withMoves(async ({ canvasElement, userEvent }) => {
    const { anchor, tip } = parts(canvasElement)
    if (!(await hoverWithMouse(anchor))) return
    await waitFor(() => expect(isShown(tip)).toBe(true), { timeout: 3000 })
    await userEvent.click(anchor)
    await waitFor(() => expect(isShown(tip)).toBe(false))
    await settle(900)
    await expect(isShown(tip)).toBe(false)
  }),
})

/** A tap never opens it, however long the finger rests, and a tap that focuses the button doesn't either. */
export const Touch = meta.story({
  tags: HIDDEN,
  render: () => (
    <Stage style={{ justifyContent: 'center' }}>
      <ShareAction />
    </Stage>
  ),
  play: withMoves(async ({ canvasElement, userEvent }) => {
    const { anchor, tip } = parts(canvasElement)
    await userEvent.pointer({ keys: '[TouchA>]', target: anchor })
    await settle(900)
    await expect(isShown(tip)).toBe(false)
    await userEvent.pointer({ keys: '[/TouchA]', target: anchor })
    await settle(900)
    await expect(isShown(tip)).toBe(false)
  }),
})

/** Moving from one button to the next closes the first tooltip as the second opens. */
export const NextButton = meta.story({
  name: 'Next button',
  tags: HIDDEN,
  render: () => (
    <Stage style={{ justifyContent: 'center' }}>
      <ShareAction />
      <Tooltip text="Add this post to your saved posts">
        <Action aria-label="Save" icon="comment" place="post" />
      </Tooltip>
    </Stage>
  ),
  play: withMoves(async ({ canvasElement, userEvent }) => {
    const first = parts(canvasElement, 0).tip
    const second = parts(canvasElement, 1).tip
    await userEvent.tab()
    await waitFor(() => expect(isShown(first)).toBe(true))
    await userEvent.tab()
    await waitFor(() => expect(isShown(second)).toBe(true))
    await expect(isShown(first)).toBe(false)
    await expect(canvasElement.querySelectorAll('[data-tooltip]:popover-open')).toHaveLength(1)
  }),
})

/**
 * Where the browser can't tether a popover to its button in CSS, a script measures and places it.
 * The check stands in for that browser by answering no to the CSS support questions, then runs the
 * same checks as the others.
 */
function withoutAnchorPositioning() {
  const supports = CSS.supports.bind(CSS)
  CSS.supports = ((...query: string[]) =>
    /position-area|container-type/.test(query.join(' '))
      ? false
      : supports(...(query as [string]))) as typeof CSS.supports
  return () => {
    CSS.supports = supports
  }
}

/** Measured: below the button. */
export const MeasuredBottom = meta.story({
  name: 'Measured, below',
  tags: HIDDEN,
  beforeEach: withoutAnchorPositioning,
  render: Bottom.input.render,
  play: withMoves(async ({ canvasElement, userEvent }) => {
    await openByKeyboard(canvasElement, userEvent)
    await expect(parts(canvasElement).tip).toHaveAttribute('data-place', 'measured')
    await expectOpen(canvasElement, 'bottom')
  }),
})

/** Measured: beside the button. */
export const MeasuredRight = meta.story({
  name: 'Measured, right',
  tags: HIDDEN,
  beforeEach: withoutAnchorPositioning,
  render: Right.input.render,
  play: withMoves(async ({ canvasElement, userEvent }) => {
    await openByKeyboard(canvasElement, userEvent)
    await expectOpen(canvasElement, 'right')
  }),
})

/** Measured: flipped above the button. */
export const MeasuredFlipped = meta.story({
  name: 'Measured, flipped',
  tags: HIDDEN,
  beforeEach: withoutAnchorPositioning,
  render: Flipped.input.render,
  play: withMoves(async ({ canvasElement, userEvent }) => {
    await openByKeyboard(canvasElement, userEvent)
    await expectOpen(canvasElement, 'top')
  }),
})

/** Measured: shifted along the screen's edge. */
export const MeasuredShifted = meta.story({
  name: 'Measured, shifted',
  tags: HIDDEN,
  beforeEach: withoutAnchorPositioning,
  render: Shifted.input.render,
  play: withMoves(async ({ canvasElement, userEvent }) => {
    await openByKeyboard(canvasElement, userEvent)
    await expectOpen(canvasElement, 'bottom')
    near(
      parts(canvasElement).box.getBoundingClientRect().right,
      document.documentElement.clientWidth - 8,
      1,
    )
  }),
})

/** Measured: beside the button in a right-to-left page. */
export const MeasuredRightToLeft = meta.story({
  name: 'Measured, right to left',
  tags: HIDDEN,
  beforeEach: withoutAnchorPositioning,
  render: RightToLeft.input.render,
  play: withMoves(async ({ canvasElement, userEvent }) => {
    await openByKeyboard(canvasElement, userEvent)
    await expectOpen(canvasElement, 'left')
  }),
})

/** Measured: the tooltip follows the button when the page scrolls. */
export const MeasuredScrolling = meta.story({
  name: 'Measured, scrolling',
  tags: HIDDEN,
  beforeEach: withoutAnchorPositioning,
  render: () => (
    <Stage style={{ blockSize: '300vh', justifyContent: 'center', paddingBlockStart: 120 }}>
      <ShareAction />
    </Stage>
  ),
  play: withMoves(async ({ canvasElement, userEvent }) => {
    await openByKeyboard(canvasElement, userEvent)
    const { box } = parts(canvasElement)
    const before = box.getBoundingClientRect().top
    scrollTo(0, 60)
    await waitFor(() => near(box.getBoundingClientRect().top, before - 60))
    await expectOpen(canvasElement, 'bottom')
    scrollTo(0, 0)
  }),
})
