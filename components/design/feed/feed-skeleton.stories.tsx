import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { FeedSkeleton } from '@/components/design/feed/feed-skeleton'
import { PostCard } from '@/components/design/post/post-card'
import { boxOf, byTheme, expectSteadyLook } from '@/components/design/story/play'
import { base } from '@/components/design/story/post-card-kit'
import { sampleImage } from '@/components/design/story/sample-media'

const meta = preview.meta({
  title: 'Molecules/Feed skeleton',
  parameters: { layout: 'fullscreen' },
  component: FeedSkeleton,
  render: (args) => (
    <div style={{ maxWidth: 620 }}>
      <FeedSkeleton {...args} />
    </div>
  ),
})

/** The fill is black (white in dark) at 8/255 opacity, which browsers print with different rounding. */
async function expectFill(shape: HTMLElement) {
  const match = /^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/.exec(
    getComputedStyle(shape).backgroundColor,
  )
  await expect(match).not.toBeNull()
  const [, red, green, blue, alpha] = match!
  const channel = byTheme('0', '255')
  await expect([red, green, blue]).toEqual([channel, channel, channel])
  await expect(Math.abs(Number(alpha) - 8 / 255)).toBeLessThan(0.005)
}

/** Where the band's first layer starts, in pixels from the window's left edge. */
function bandLeft(shape: HTMLElement) {
  return parseFloat(getComputedStyle(shape).backgroundPositionX.split(',')[0]!)
}

/**
 * Every shape runs the same 1.5s sweep, with the band as the top picture layer over the fill and
 * the shine, fixed to the window so the shapes catch it in step. The runner has no setting for
 * reduced motion, so the still look is covered by the first frame matching it: the band starts
 * off screen. The check reads layers and positions, so it can't prove the band's color on screen.
 */
async function expectSweep(shapes: HTMLElement[]) {
  await expect(
    matchMedia('(prefers-reduced-motion: no-preference)').matches,
    'Turn off Reduce Motion to run this story',
  ).toBe(true)
  for (const shape of shapes) {
    const style = getComputedStyle(shape)
    await expect(style.animationName).not.toBe('none')
    await expect(style.animationDuration).toBe('1.5s')
    await expect(style.animationIterationCount).toBe('infinite')
    await expect(style.animationTimingFunction).toBe('linear')
    await expect(style.backgroundAttachment).toBe('fixed, scroll')
    // The first layer is painted on top: the band, a gradient that has its stops at 35% and 65%.
    const layers = style.backgroundImage.split(/\), (?=linear-gradient)/)
    await expect(layers).toHaveLength(2)
    await expect(layers[0]).toContain('35%')
    await expect(layers[0]).toContain('65%')
    await expect(layers[1]).not.toContain('35%')
    await expect(style.backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
  }
  const animations = shapes.flatMap((shape) => shape.getAnimations())
  await expect(
    animations.every((animation) => animation.startTime === animations[0]!.startTime),
  ).toBe(true)

  // Halfway through the sweep the band's middle is at the window's middle, over a shape that
  // crosses it. At the start it is off screen, so no shape shows any of it.
  const shown = shapes.filter((shape) => shape.getBoundingClientRect().width > 0)
  const resume = animations.map((animation) => animation.currentTime)
  for (const animation of animations) animation.pause()
  try {
    for (const animation of animations) animation.currentTime = 0
    const lit = (shape: HTMLElement) => {
      const start = bandLeft(shape)
      return { from: start + innerWidth * 0.35, to: start + innerWidth * 0.65 }
    }
    const hit = (shape: HTMLElement) => {
      const box = shape.getBoundingClientRect()
      const { from, to } = lit(shape)
      return box.right > from && box.left < to
    }
    await expect(shown.some(hit)).toBe(false)
    for (const animation of animations) animation.currentTime = 750
    await expect(shown.filter(hit).length).toBeGreaterThan(0)
    await expect(Math.abs(bandLeft(shown[0]!))).toBeLessThan(1)
  } finally {
    animations.forEach((animation, index) => {
      animation.currentTime = resume[index] ?? 0
      animation.play()
    })
  }
}

/**
 * Three card placeholders the size of a post with a picture, from the posts on our Best and Hot
 * feeds: a header row, a title of one line (two under 768px), a picture three quarters as high as
 * wide up to 540px, and three pills. A 620px column's placeholder is 652px tall. Each has a 1px
 * hairline under it except the last.
 *
 * @summary the card view while posts load
 */
export const Card = meta.story({
  play: async ({ canvas, canvasElement }) => {
    const wide = matchMedia('(width >= 768px)').matches
    const label = canvas.getByText('Loading posts…')
    await expect(label.className).toContain('visually-hidden')
    const root = canvasElement.querySelector<HTMLElement>('[aria-busy="true"]')!
    await expect(root).not.toBeNull()
    const placeholders = [...root.querySelectorAll<HTMLElement>('[aria-hidden="true"]')]
    await expect(placeholders).toHaveLength(3)

    for (const [index, placeholder] of placeholders.entries()) {
      const shapes = [...placeholder.querySelectorAll<HTMLElement>('[class*="shape"]')]
      await expect(shapes).toHaveLength(8)
      const shapeStyle = getComputedStyle(shapes[0]!)
      await expectFill(shapes[0]!)
      await expect(shapeStyle.backgroundImage).toContain('linear-gradient')
      await expect(shapeStyle.backgroundSize).toMatch(/200% 100%$/)
      await expectSweep(shapes)
      await expect(shapeStyle.borderRadius).toBe('999px')

      const [avatar, byline, first, second, media, ...pills] = shapes as [
        HTMLElement,
        HTMLElement,
        HTMLElement,
        HTMLElement,
        HTMLElement,
        ...HTMLElement[],
      ]
      const card = placeholder.getBoundingClientRect()
      const left = (element: HTMLElement) =>
        Math.round(element.getBoundingClientRect().left - card.left)
      await expect(boxOf(avatar)).toEqual({ width: 24, height: 24 })
      await expect(left(avatar)).toBe(16)
      await expect(boxOf(byline)).toEqual({ width: 150, height: 16 })
      await expect(left(byline)).toBe(46)
      await expect(boxOf(first).height).toBe(16)
      // Two title lines under 768px, the second shorter, and one from there.
      await expect(getComputedStyle(second).display).toBe(wide ? 'none' : 'block')
      if (!wide) await expect(boxOf(second).width).toBeLessThan(boxOf(first).width)
      // The picture is as wide as the content, three quarters as high up to 540px.
      await expect(boxOf(media).width).toBe(Math.round(card.width) - 32)
      await expect(boxOf(media).height).toBe(
        Math.min(540, Math.round((boxOf(media).width * 4) / 3)),
      )
      await expect(getComputedStyle(media).borderRadius).toBe('16px')
      await expect(pills.map((pill) => boxOf(pill))).toEqual([
        { width: 70, height: 32 },
        { width: 65, height: 32 },
        { width: 72, height: 32 },
      ])
      await expect(left(pills[0]!)).toBe(16)
      await expect(left(pills[1]!) - left(pills[0]!) - 70).toBe(12)
      await expect(left(pills[2]!) - left(pills[1]!) - 65).toBe(12)
      // Wide: 652px in a 620px column. Narrow: a two-line title and a picture three quarters as high as wide, 124px more than the picture.
      await expect(Math.round(card.height)).toBe(wide ? 652 : 124 + boxOf(media).height)

      const hairline = getComputedStyle(placeholder, '::after')
      if (index === placeholders.length - 1) await expect(hairline.content).toBe('none')
      else await expect(hairline.height).toBe('1px')
    }
    await expectSteadyLook(canvasElement, 'feed-skeleton-card')
  },
})

/**
 * Three compact placeholders: the community line, a title, a small picture and two action bars,
 * laid out like a compact post with a one-line title. The picture is 84x63 on a phone and 104x78 from 768px wide.
 *
 * @summary the compact view while posts load
 */
export const Compact = meta.story({
  args: { view: 'compact' },
  play: async ({ canvasElement }) => {
    const root = canvasElement.querySelector<HTMLElement>('[aria-busy="true"]')!
    const placeholders = [...root.querySelectorAll<HTMLElement>('[aria-hidden="true"]')]
    await expect(placeholders).toHaveLength(3)
    const wide = matchMedia('(width >= 768px)').matches

    for (const placeholder of placeholders) {
      const shapes = [...placeholder.querySelectorAll<HTMLElement>('[class*="shape"]')]
      await expect(shapes).toHaveLength(6)
      await expectFill(shapes[0]!)
      await expectSweep(shapes)
      const row = placeholder.getBoundingClientRect()
      const [avatar, byline, picture, title, ...actions] = shapes as [
        HTMLElement,
        HTMLElement,
        HTMLElement,
        HTMLElement,
        ...HTMLElement[],
      ]
      await expect(boxOf(avatar)).toEqual({ width: 16, height: 16 })
      await expect(boxOf(byline)).toEqual({ width: 96, height: 12 })
      await expect(boxOf(picture)).toEqual(
        wide ? { width: 104, height: 78 } : { width: 84, height: 63 },
      )
      await expect(getComputedStyle(picture).borderRadius).toBe('8px')
      // The picture sits where a compact post's does: 32px down at the end of the row on a
      // phone, 4px down at the start from 768px.
      const pictureRect = picture.getBoundingClientRect()
      await expect(Math.round(pictureRect.top - row.top)).toBe(wide ? 4 : 32)
      await expect(
        Math.round(wide ? pictureRect.left - row.left : row.right - pictureRect.right),
      ).toBe(wide ? 4 : 16)
      await expect(boxOf(title).height).toBe(16)
      await expect(Math.round(title.getBoundingClientRect().left - row.left)).toBe(wide ? 124 : 16)
      await expect(Math.round(title.getBoundingClientRect().top - row.top)).toBe(wide ? 26 : 34)
      await expect(boxOf(actions[0]!)).toEqual({ width: 64, height: 24 })
      await expect(boxOf(actions[1]!)).toEqual({ width: 48, height: 24 })
      // The action row starts 46px in from the text's edge, as a post's does.
      await expect(
        Math.round(actions[0]!.getBoundingClientRect().left - title.getBoundingClientRect().left),
      ).toBe(46)
    }
    await expectSteadyLook(canvasElement, 'feed-skeleton-compact')
  },
})

function offsetsIn(card: Element, element: Element | null) {
  const origin = card.getBoundingClientRect()
  const box = element!.getBoundingClientRect()
  return { left: box.left - origin.left, top: box.top - origin.top, height: box.height }
}

/**
 * A placeholder above a real post with a three-quarters picture and a title that takes one line
 * from 768px and two below. The avatar, title, picture and pills sit within 1px of the real
 * post's, so the page doesn't jump when the posts arrive.
 *
 * @summary a card placeholder next to a real post with a picture
 */
export const NextToAPost = meta.story({
  name: 'Next to a post',
  tags: ['!dev', '!autodocs', '!manifest'],
  render: () => (
    <div style={{ maxWidth: 620 }}>
      <FeedSkeleton />
      <PostCard
        {...base}
        image={sampleImage('3-4')}
        kind="image"
        title="Our pug finally learned to open the back door alone"
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const wide = matchMedia('(width >= 768px)').matches
    const placeholder = canvasElement.querySelector<HTMLElement>(
      '[aria-busy="true"] > [aria-hidden]',
    )!
    const post = canvasElement.querySelector<HTMLElement>('article')!
    const pictureOf = (card: Element) =>
      card.querySelector('[class*="_media_"], [class*="_slotBox_"]')
    const rows = [
      [
        placeholder.querySelector('[class*="_avatar_"]'),
        post.querySelector('header a > :first-child'),
      ],
      [placeholder.querySelector('[class*="_title_"]'), post.querySelector('h2')],
      [pictureOf(placeholder), pictureOf(post)],
      [
        placeholder.querySelector('[class*="_pill_"]'),
        post.querySelector('[class*="_actions_"]')!.firstElementChild,
      ],
    ] as const
    for (const [drawn, real] of rows) {
      const mine = offsetsIn(placeholder, drawn)
      const theirs = offsetsIn(post, real)
      await expect(Math.abs(mine.left - theirs.left)).toBeLessThanOrEqual(1)
      await expect(Math.abs(mine.top - theirs.top)).toBeLessThanOrEqual(1)
      await expect(Math.abs(mine.height - theirs.height)).toBeLessThanOrEqual(1)
    }
    // 540px at most, so a 620px column's placeholder is 652px tall, and at 375px wide the picture is 457px.
    await expect(
      Math.abs(placeholder.getBoundingClientRect().height - post.getBoundingClientRect().height),
    ).toBeLessThanOrEqual(1)
    if (wide) await expect(Math.round(placeholder.getBoundingClientRect().height)).toBe(652)
  },
})
