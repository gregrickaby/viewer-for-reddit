import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { CommentSkeleton } from '@/components/design/comments/comment-skeleton'
import { boxOf } from '@/components/design/story/play'

const meta = preview.meta({
  title: 'Molecules/Comment skeleton',
  component: CommentSkeleton,
  render: (args) => (
    <div style={{ maxWidth: 620 }}>
      <CommentSkeleton {...args} />
    </div>
  ),
})

/**
 * Three placeholders shaped like top-level comments, 16px apart, and one reply under the second.
 * Each has a round avatar the size of a comment's, a 120x12 byline, two 14px text bars and three
 * 24px action pills, with the text and pills one avatar width in. A screen reader hears only
 * "Loading comments…".
 *
 * @summary the comments while they load
 */
export const Default = meta.story({
  play: async ({ canvas, canvasElement }) => {
    const wide = matchMedia('(width >= 768px)').matches
    const avatar = wide ? 32 : 24
    const label = canvas.getByText('Loading comments…')
    await expect(label.className).toContain('visually-hidden')
    const root = canvasElement.querySelector<HTMLElement>('[aria-busy="true"]')!
    await expect(root).not.toBeNull()
    await expect(root.textContent).toBe('Loading comments…')
    const placeholders = [...root.children].filter(
      (child): child is HTMLElement => child.getAttribute('aria-hidden') === 'true',
    )
    await expect(placeholders).toHaveLength(3)

    const left = (element: Element, from: Element) =>
      Math.round(element.getBoundingClientRect().left - from.getBoundingClientRect().left)

    for (const [index, placeholder] of placeholders.entries()) {
      const shapes = [...placeholder.querySelectorAll<HTMLElement>('[class*="shape"]')]
      const [picture, byline, first, second, ...pills] = shapes as [
        HTMLElement,
        HTMLElement,
        HTMLElement,
        HTMLElement,
        ...HTMLElement[],
      ]
      await expect(boxOf(picture)).toEqual({ width: avatar, height: avatar })
      await expect(boxOf(byline)).toEqual({ width: 120, height: 12 })
      await expect(left(picture, placeholder)).toBe(0)
      await expect(left(byline, placeholder)).toBe(avatar + 8)
      await expect(left(first, placeholder)).toBe(avatar)
      await expect(boxOf(first).height).toBe(14)
      await expect(boxOf(second).height).toBe(14)
      await expect(boxOf(second).width).toBe(Math.round(boxOf(first).width * 0.7))
      await expect(
        Math.round(second.getBoundingClientRect().top - first.getBoundingClientRect().bottom),
      ).toBe(4)
      await expect(pills.slice(0, 3).map((pill) => boxOf(pill))).toEqual([
        { width: 56, height: 24 },
        { width: 40, height: 24 },
        { width: 32, height: 24 },
      ])
      await expect(left(pills[0]!, placeholder)).toBe(avatar)
      await expect(
        Math.round(pills[0]!.getBoundingClientRect().top - second.getBoundingClientRect().bottom),
      ).toBe(8)
      await expect(
        Math.round(
          pills[1]!.getBoundingClientRect().left - pills[0]!.getBoundingClientRect().right,
        ),
      ).toBe(8)
      await expect(
        Math.round(
          pills[2]!.getBoundingClientRect().left - pills[1]!.getBoundingClientRect().right,
        ),
      ).toBe(8)
      if (index > 0) {
        await expect(
          Math.round(
            placeholder.getBoundingClientRect().top -
              placeholders[index - 1]!.getBoundingClientRect().bottom,
          ),
        ).toBe(16)
      }

      const shapeStyle = getComputedStyle(shapes[0]!)
      await expect(shapeStyle.backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
      await expect(shapeStyle.backgroundImage).toContain('linear-gradient')
      await expect(shapeStyle.borderRadius).toBe('999px')
      const sweeping = matchMedia('(prefers-reduced-motion: no-preference)').matches
      await expect(shapeStyle.animationName === 'none').toBe(!sweeping)
    }

    const reply = placeholders[1]!.querySelector<HTMLElement>('[class*="reply"]')!
    await expect(reply).not.toBeNull()
    await expect(left(reply, placeholders[1]!)).toBe(avatar)
    const replyShapes = [...reply.querySelectorAll<HTMLElement>('[class*="shape"]')]
    await expect(replyShapes).toHaveLength(7)
    await expect(left(replyShapes[0]!, reply)).toBe(0)
  },
})
