import Image from 'next/image'
import type { ReactNode } from 'react'
import { expect, fn, userEvent } from 'storybook/test'

import preview from '@/.storybook/preview'
import { BottomTabs, type BottomTab, type BottomTabIcon } from '@/components/design/bottom-tabs'
import { boxOf, byTheme, interact, withMoves } from '@/components/design/story/play'
import { sampleAvatar, sampleImage } from '@/components/design/story/sample-media'

const HIDDEN = ['!dev', '!autodocs', '!manifest']

const meta = preview.meta({
  title: 'Organisms/Bottom tabs',
  component: BottomTabs,
  parameters: { layout: 'fullscreen' },
  args: { onCurrent: fn((event) => event.preventDefault()), onShow: fn(), tabs: [] },
})

const TEXT = ['rgb(24, 28, 31)', 'rgb(238, 241, 243)'] as const
const PILL = [0.086, 0.14] as const
const HAIRLINE = [0.08, 0.16] as const

/** Browsers round a color's alpha to two or three decimals, so alphas are matched within 0.01. */
async function expectAlpha(color: string, alphas: readonly [number, number]) {
  const [first = ''] = color.match(/rgba?\([^)]*\)/) ?? []
  const [red = 0, , , alpha = 1] = first.match(/[\d.]+/g)?.map(Number) ?? []
  await expect(red).toBe(byTheme(0, 255))
  await expect(Math.abs(alpha - byTheme(...alphas))).toBeLessThanOrEqual(0.01)
}

/**
 * The glass is the page color at 80% with a blur. With reduced transparency or more contrast
 * asked for, it is solid with no blur.
 */
async function expectSurface(element: Element) {
  const style = getComputedStyle(element)
  const solid =
    matchMedia('(prefers-reduced-transparency: reduce)').matches ||
    matchMedia('(prefers-contrast: more)').matches
  const alpha = Number(style.backgroundColor.match(/[\d.]+/g)?.[3] ?? 1)
  if (solid) {
    await expect(alpha).toBe(1)
    await expect(style.backdropFilter).toBe('none')
  } else {
    await expect(Math.abs(alpha - 0.8)).toBeLessThanOrEqual(0.01)
    await expect(style.backdropFilter).toContain('blur(20px)')
    await expect(style.backdropFilter).toContain('saturate(1.8)')
  }
}

function expectHairline(element: Element) {
  return expectAlpha(getComputedStyle(element).boxShadow, HAIRLINE)
}

const PARAGRAPHS = [
  'The mechanical keyboard community has strong opinions about switches. Linear switches press straight down with no bump, tactile ones give a small bump at the point where the key registers, and clicky ones add a sound on top of it.',
  'Most people who build their first board pick a hot-swap kit, so they can try a few sets of switches without a soldering iron. A pack of thirty costs about the same as a decent lunch, and the difference between them is easy to feel.',
  'Keycaps change the sound more than the switches do. Thick PBT caps give a low, dull note, while thin ABS caps sound sharper. A layer of foam inside the case takes out the hollow ring that cheap plastic cases add.',
  'Layout is the other big choice. A full-size board has a number pad, a tenkeyless board drops it, and a 60 percent board drops the arrow keys and function row too, moving them to a second layer you reach by holding a key.',
]

const PHOTOS = [sampleImage('4-3'), sampleImage('3-2'), sampleImage('16-9')] as const

function Photo({ index }: { index: number }) {
  const photo = PHOTOS[index % PHOTOS.length]!
  return (
    <Image
      alt={photo.alt}
      height={photo.height * 100}
      src={photo.src}
      style={{ display: 'block', inlineSize: '100%', blockSize: 'auto', borderRadius: 16 }}
      unoptimized
      width={photo.width * 100}
    />
  )
}

/** Text and photos behind the bar, tall enough to scroll. */
function Page({ children, photoFirst = false }: { children: ReactNode; photoFirst?: boolean }) {
  return (
    <>
      <main
        style={{
          display: 'grid',
          gap: 16,
          padding: photoFirst ? '0 0 16px' : 16,
          font: 'var(--type-body)',
          color: 'var(--text-body)',
        }}
      >
        {Array.from({ length: 12 }, (_, index) => (
          <div key={index} style={{ display: 'grid', gap: 16 }}>
            {photoFirst && index === 0 ? (
              <div style={{ blockSize: '100vh', overflow: 'hidden' }}>
                <Image
                  alt={PHOTOS[0].alt}
                  height={900}
                  src={PHOTOS[0].src}
                  style={{
                    display: 'block',
                    inlineSize: '100%',
                    blockSize: '100%',
                    objectFit: 'cover',
                  }}
                  unoptimized
                  width={1200}
                />
              </div>
            ) : null}
            <p style={{ margin: 0, paddingInline: photoFirst ? 16 : 0 }}>
              {PARAGRAPHS[index % PARAGRAPHS.length]}
            </p>
            {index % 3 === 1 ? (
              <div style={{ paddingInline: photoFirst ? 16 : 0 }}>
                <Photo index={index} />
              </div>
            ) : null}
          </div>
        ))}
      </main>
      {children}
    </>
  )
}

function tabsFor(
  current: BottomTabIcon | null,
  avatar: string | null = sampleAvatar(1),
): BottomTab[] {
  return [
    { href: '/home', label: 'Home', icon: 'home' },
    { href: '/subreddits', label: 'Communities', icon: 'communities' },
    { href: '/search', label: 'Search', icon: 'search' },
    { href: '/saved', label: 'Saved', icon: 'saved' },
    { href: '/user/greg', label: 'You', icon: 'you', avatar },
  ].map((tab) => ({ ...tab, current: tab.icon === current }) as BottomTab)
}

function visible(element: Element) {
  return getComputedStyle(element).visibility !== 'hidden'
}

/** Whether the window is a phone, where the bar shows. */
function onPhone() {
  return window.innerWidth < 768
}

/**
 * Checks the bar at the width the story runs at. From 768px the nav isn't drawn. On a phone it
 * checks the bar's size and gaps, the pill, the icon, the label and every tab's box.
 */
async function expectBar(canvasElement: HTMLElement, { current }: { current: string | null }) {
  const nav = canvasElement.querySelector('nav')!
  if (!onPhone()) {
    await expect(nav).not.toBeVisible()
    return
  }
  const width = window.innerWidth
  const bar = nav.querySelector('ul')!
  const box = bar.getBoundingClientRect()
  const side = width < 360 ? 8 : 21
  const links = [...bar.querySelectorAll('a')]

  await expect(getComputedStyle(nav).position).toBe('fixed')
  await expect(getComputedStyle(nav).pointerEvents).toBe('none')
  await expect(getComputedStyle(nav).zIndex).toBe('10')
  await expect(getComputedStyle(bar).pointerEvents).toBe('auto')
  await expect(visible(bar)).toBe(true)
  await expect(Math.abs(box.height - 62)).toBeLessThanOrEqual(1)
  await expect(getComputedStyle(bar).borderRadius).toBe('999px')
  const expectedWidth = Math.min(440, width - 2 * side)
  await expect(Math.abs(box.width - expectedWidth)).toBeLessThanOrEqual(1)
  await expect(Math.abs(box.left - (width - box.right))).toBeLessThanOrEqual(1)
  if (width - 2 * side <= 440) await expect(Math.abs(box.left - side)).toBeLessThanOrEqual(1)
  await expect(Math.abs(window.innerHeight - box.bottom - 12)).toBeLessThanOrEqual(1)
  await expectHairline(bar)
  await expectSurface(bar)
  await expect(getComputedStyle(bar).paddingTop).toBe('4px')

  await expect(links).toHaveLength(5)
  await expect(nav.querySelectorAll('[aria-current]')).toHaveLength(1)
  await expect(nav.querySelectorAll('a[aria-current="page"]')).toHaveLength(1)

  let previousRight = box.left
  for (const link of links) {
    const tab = link.getBoundingClientRect()
    const label = link.querySelector('span:last-child')!
    const text = label.getBoundingClientRect()
    const image = link.querySelector('svg, img')!.closest('span, svg')!
    const picture = image.getBoundingClientRect()
    const isCurrent = link.textContent === current

    await expect(tab.width).toBeGreaterThanOrEqual(44)
    await expect(tab.height).toBeGreaterThanOrEqual(44)
    await expect(Math.abs(tab.height - 54)).toBeLessThanOrEqual(1)
    await expect(Math.abs(tab.top - box.top - 4)).toBeLessThanOrEqual(1)
    await expect(tab.left).toBeGreaterThanOrEqual(box.left + 4 - 1)
    await expect(tab.right).toBeLessThanOrEqual(box.right - 4 + 1)
    await expect(tab.left).toBeGreaterThanOrEqual(previousRight - 1)
    previousRight = tab.right
    await expect(getComputedStyle(link).borderRadius).toBe('999px')
    await expect(getComputedStyle(link).textDecorationLine).toBe('none')
    await expect(getComputedStyle(link).color).toBe(byTheme(...TEXT))

    // The icon: 24px, centered across the tab, its center 24px below the bar's top.
    await expect(Math.abs(picture.width - 24)).toBeLessThanOrEqual(1)
    await expect(Math.abs(picture.height - 24)).toBeLessThanOrEqual(1)
    await expect(
      Math.abs(picture.left + picture.width / 2 - (tab.left + tab.width / 2)),
    ).toBeLessThanOrEqual(1)
    await expect(Math.abs(picture.top + picture.height / 2 - box.top - 24)).toBeLessThanOrEqual(1)

    // The label: one line, 10px text on a 12px line, centered 46px below the bar's top, whole.
    const style = getComputedStyle(label)
    await expect(style.fontSize).toBe('10px')
    await expect(style.lineHeight).toBe('12px')
    await expect(style.fontWeight).toBe(isCurrent ? '700' : '500')
    await expect(style.color).toBe(byTheme(...TEXT))
    await expect(Math.abs(text.height - 12)).toBeLessThanOrEqual(1)
    await expect(Math.abs(text.top + text.height / 2 - box.top - 46)).toBeLessThanOrEqual(1)
    await expect(text.left).toBeGreaterThanOrEqual(tab.left - 1)
    await expect(text.right).toBeLessThanOrEqual(tab.right + 1)
    await expect(label.scrollWidth).toBeLessThanOrEqual(Math.ceil(text.width))

    // The pill is only behind the current tab.
    const fill = getComputedStyle(link).backgroundColor
    if (isCurrent) await expectAlpha(fill, PILL)
    else await expect(fill).toBe('rgba(0, 0, 0, 0)')
  }
}

/**
 * Home is open: its filled icon sits in the gray pill, and the other four tabs are outlined.
 *
 * @summary the bar with Home open
 */
export const Home = meta.story({
  args: { tabs: tabsFor('home') },
  render: (args) => (
    <Page>
      <BottomTabs {...args} />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    await expectBar(canvasElement, { current: 'Home' })
  },
})

/**
 * Communities is open. It is the longest label, so its tab takes the room it needs and the others
 * share the rest.
 *
 * @summary the bar with Communities open
 */
export const Communities = meta.story({
  args: { tabs: tabsFor('communities') },
  render: (args) => (
    <Page>
      <BottomTabs {...args} />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    await expectBar(canvasElement, { current: 'Communities' })
  },
})

/**
 * Search is open.
 *
 * @summary the bar with Search open
 */
export const Search = meta.story({
  args: { tabs: tabsFor('search') },
  render: (args) => (
    <Page>
      <BottomTabs {...args} />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    await expectBar(canvasElement, { current: 'Search' })
  },
})

/**
 * Saved is open.
 *
 * @summary the bar with Saved open
 */
export const Saved = meta.story({
  args: { tabs: tabsFor('saved') },
  render: (args) => (
    <Page>
      <BottomTabs {...args} />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    await expectBar(canvasElement, { current: 'Saved' })
  },
})

/**
 * Your profile is open. The tab shows the profile picture in place of the icon, and the picture
 * stays when the tab is quiet.
 *
 * @summary the bar with You open, showing the profile picture
 */
export const You = meta.story({
  args: { tabs: tabsFor('you') },
  render: (args) => (
    <Page>
      <BottomTabs {...args} />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    await expectBar(canvasElement, { current: 'You' })
    if (!onPhone()) return
    const link = canvasElement.querySelector('a[aria-current="page"]')!
    await expect(link.querySelector('img')).not.toBeNull()
  },
})

/**
 * A person with no profile picture: the You tab draws its person icon.
 *
 * @summary the bar for an account with no profile picture
 */
export const NoProfilePicture = meta.story({
  name: 'No profile picture',
  args: { tabs: tabsFor('you', null) },
  render: (args) => (
    <Page>
      <BottomTabs {...args} />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    await expectBar(canvasElement, { current: 'You' })
    if (!onPhone()) return
    const you = canvasElement.querySelector('a[aria-current="page"]')!
    await expect(you.querySelector('img')).toBeNull()
    await expect(you.querySelector('svg')).not.toBeNull()
  },
})

/**
 * Shrunk: the bar is gone and a 48px round button with the open tab's filled icon sits at the
 * left. The links can't be focused.
 *
 * @summary the round button that replaces the bar after scrolling
 */
export const Shrunk = meta.story({
  args: { shrunk: true, tabs: tabsFor('saved') },
  render: (args) => (
    <Page>
      <BottomTabs {...args} />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    const nav = canvasElement.querySelector('nav')!
    if (!onPhone()) {
      await expect(nav).not.toBeVisible()
      return
    }
    const button = nav.querySelector('button')!
    const box = button.getBoundingClientRect()
    // The shrunk bar is scaled down, so the nav's own box stands for where the bar was.
    const bar = nav.getBoundingClientRect()
    await expect(visible(button)).toBe(true)
    await expect(visible(nav.querySelector('ul')!)).toBe(false)
    await expect(boxOf(button)).toEqual({ width: 48, height: 48 })
    await expect(Math.abs(box.left - 28)).toBeLessThanOrEqual(1)
    await expect(
      Math.abs(box.top + box.height / 2 - (bar.top + bar.height / 2)),
    ).toBeLessThanOrEqual(1)
    await expect(Math.abs(bar.bottom - box.bottom - 7)).toBeLessThanOrEqual(1)
    await expect(getComputedStyle(button).borderRadius).toBe('999px')
    await expect(getComputedStyle(button).color).toBe(byTheme(...TEXT))
    await expectHairline(button)
    await expectSurface(button)
    const icon = button.querySelector('svg')!.getBoundingClientRect()
    await expect(Math.abs(icon.width - 24)).toBeLessThanOrEqual(1)
    await expect(Math.abs(icon.left + 12 - (box.left + 24))).toBeLessThanOrEqual(1)
    await expect(Math.abs(icon.top + 12 - (box.top + 24))).toBeLessThanOrEqual(1)

    for (const link of nav.querySelectorAll('a')) {
      link.focus()
      await expect(document.activeElement).not.toBe(link)
    }
  },
})

/**
 * A photo fills the window right under the bar, so the glass surface blurs it.
 *
 * @summary the bar over a photo
 */
export const OverPhotos = meta.story({
  name: 'Over photos',
  args: { tabs: tabsFor('home') },
  render: (args) => (
    <Page photoFirst>
      <BottomTabs {...args} />
    </Page>
  ),
  play: async ({ canvasElement }) => {
    await expectBar(canvasElement, { current: 'Home' })
  },
})

/**
 * Presses the open tab. It calls `onCurrent` with the link's click, and the story's handler
 * keeps the page where it is.
 */
export const PressOpenTab = meta.story({
  name: 'Press the open tab',
  tags: HIDDEN,
  args: { tabs: tabsFor('you') },
  render: (args) => (
    <Page>
      <BottomTabs {...args} />
    </Page>
  ),
  play: withMoves(async ({ args, canvasElement }) => {
    await expectBar(canvasElement, { current: 'You' })
    if (!onPhone()) return
    const path = window.location.href
    await interact(async () => {
      await userEvent.click(canvasElement.querySelector('a[aria-current="page"]')!)
      await expect(args.onCurrent).toHaveBeenCalledTimes(1)
      await expect(window.location.href).toBe(path)
    })
  }),
})

/** Presses the round button. It calls `onShow`. */
export const PressRoundButton = meta.story({
  name: 'Press the round button',
  tags: HIDDEN,
  args: { shrunk: true, tabs: tabsFor('saved') },
  render: (args) => (
    <Page>
      <BottomTabs {...args} />
    </Page>
  ),
  play: withMoves(async ({ args, canvasElement }) => {
    if (!onPhone()) return
    await interact(async () => {
      await userEvent.click(canvasElement.querySelector('button')!)
      await expect(args.onShow).toHaveBeenCalledTimes(1)
    })
  }),
})
