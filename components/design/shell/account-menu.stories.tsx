import type { ReactNode } from 'react'
import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { AccountMenu } from '@/components/design/shell/account-menu'
import { isAnchored, menuIn, noop, openMenu, sheetOf } from '@/components/design/story/menu-play'
import { MenuStage } from '@/components/design/story/menu-stage'
import {
  boxOf,
  byTheme,
  expectApprovedLook,
  expectTapArea,
  interact,
  pressKey,
  withMoves,
} from '@/components/design/story/play'
import { sampleAvatar } from '@/components/design/story/sample-media'
import { MenuItem } from '@/components/design/ui/menu'

const HIDDEN = ['!dev', '!autodocs', '!manifest']

const meta = preview.meta({
  title: 'Molecules/Account menu',
  component: AccountMenu,
  parameters: { layout: 'fullscreen' },
})

const TEXT_2 = ['rgb(92, 108, 116)', 'rgb(139, 162, 173)'] as const
const DIVIDER = ['rgba(0, 0, 0, 0.2)', 'rgba(255, 255, 255, 0.2)'] as const

function Menu({
  id,
  name = 'fern_fan',
  refresh,
}: {
  id: string
  name?: string
  refresh?: ReactNode
}) {
  return (
    <MenuStage>
      <AccountMenu
        avatarSrc={sampleAvatar(2)}
        id={id}
        name={name}
        profileHref={`/user/${name}`}
        refresh={refresh}
        savedHref="/saved"
        settingsHref="/settings"
        signOut={
          <MenuItem action="/auth/sign-out" icon="logout">
            Sign out
          </MenuItem>
        }
        subscriptionsHref="/subscriptions"
      />
    </MenuStage>
  )
}

function panelIsOpen(panel: HTMLElement, open: boolean) {
  return waitFor(() => expect(panel.matches(':popover-open')).toBe(open))
}

/** The avatar at rest: a button named Open account menu, 32px, with a 44px tap area on touch. */
async function expectTrigger(canvasElement: HTMLElement) {
  const { trigger } = menuIn(canvasElement)
  await expect(trigger).toHaveAccessibleName('Open account menu')
  await expect(trigger).toHaveAttribute('type', 'button')
  await expect(trigger).not.toHaveAttribute('aria-haspopup')
  await expect(trigger).toHaveTextContent('')
  await expect(boxOf(trigger)).toEqual({ width: 32, height: 32 })
  await expect(getComputedStyle(trigger).borderRadius).toBe('999px')
  await expect(trigger.querySelector('img')).not.toBeNull()
  await expectTapArea(trigger)
  return trigger
}

/**
 * The open panel: labelled Account with no title, the rows in order, a line before Settings, and
 * on a phone a grab handle in place of the title row.
 */
async function expectPanel(canvasElement: HTMLElement, name = 'fern_fan') {
  const { panel, trigger } = await openMenu(canvasElement)
  const sheet = sheetOf(panel)
  const rect = sheet.getBoundingClientRect()
  await expect(panel).toBeVisible()
  await expect(panel).toHaveAccessibleName('Account')
  await expect(panel.querySelector('[id$="-title"]')).toBeNull()
  await expect(panel.querySelector('[role="menu"]')).toBeNull()
  await expect(rect.left).toBeGreaterThanOrEqual(0)
  await expect(rect.right).toBeLessThanOrEqual(window.innerWidth)
  await expect(rect.bottom).toBeLessThanOrEqual(window.innerHeight)
  await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
    document.documentElement.clientWidth,
  )

  const rows = [...panel.querySelectorAll<HTMLElement>('li > a, li form button')]
  await expect(rows.map((row) => row.textContent)).toEqual([
    `View profile${`u/${name}`}`,
    'Saved',
    'Subscriptions',
    'Sign out',
    'Settings',
  ])
  const profile = rows[0]!
  await expect(boxOf(profile.querySelector('img, svg')!.closest('span')!)).toEqual({
    width: 32,
    height: 32,
  })
  const second = [...profile.querySelectorAll<HTMLElement>('span')].find(
    (item) => item.textContent === `u/${name}`,
  )!
  await expect(second).toHaveTextContent(`u/${name}`)
  await expect(getComputedStyle(second).fontSize).toBe('12px')
  await expect(getComputedStyle(second).lineHeight).toBe('16px')
  await expect(getComputedStyle(second).color).toBe(byTheme(TEXT_2[0], TEXT_2[1]))
  const saved = rows[1]!.querySelector<HTMLElement>('svg')!.parentElement!.nextElementSibling!
  const profileLabel = second.parentElement!
  await expect(profileLabel.getBoundingClientRect().left).toBe(saved.getBoundingClientRect().left)
  for (const row of rows.slice(1)) {
    const icon = row.querySelector('svg')!
    await expect(boxOf(icon)).toEqual({ width: 20, height: 20 })
    await expect(boxOf(icon.parentElement!)).toEqual({ width: 24, height: 24 })
  }

  const lines = panel.querySelectorAll<HTMLElement>('hr')
  await expect(lines).toHaveLength(1)
  const line = lines[0]!
  await expect(getComputedStyle(line).borderTopWidth).toBe('1px')
  await expect(getComputedStyle(line).borderTopColor).toBe(byTheme(DIVIDER[0], DIVIDER[1]))
  const above = rows[3]!.getBoundingClientRect().bottom
  const below = rows[4]!.getBoundingClientRect().top
  await expect(line.getBoundingClientRect().top).toBeGreaterThan(above)
  await expect(line.getBoundingClientRect().bottom).toBeLessThan(below)

  if (isAnchored()) {
    const button = trigger.getBoundingClientRect()
    await expect(Math.abs(rect.right - button.right)).toBeLessThanOrEqual(1)
    await expect(rect.top >= button.bottom || rect.bottom <= button.top).toBe(true)
    await expect(rect.width).toBeGreaterThanOrEqual(256)
    await expect(getComputedStyle(panel.querySelector('[aria-hidden="true"]')!).display).toBe(
      'none',
    )
    await expect(getComputedStyle(panel.querySelector('button[aria-label="Close"]')!).display).toBe(
      'none',
    )
  } else {
    await expect(rect.left).toBe(0)
    await expect(rect.width).toBe(window.innerWidth)
    await expect(Math.round(rect.bottom)).toBe(window.innerHeight)
    await expect(getComputedStyle(sheet).borderTopLeftRadius).toBe('16px')
    await expect(boxOf(panel.querySelector('button[aria-label="Close"]')!)).toEqual({
      width: 1,
      height: 1,
    })
    const grab = sheet.firstElementChild!
    await expect(grab).toHaveAttribute('aria-hidden', 'true')
    const bar = grab.firstElementChild as HTMLElement
    await expect(boxOf(bar)).toEqual({ width: 32, height: 4 })
    await expect(getComputedStyle(bar).borderRadius).toBe('999px')
    await expect(getComputedStyle(bar).backgroundColor).toBe(byTheme(DIVIDER[0], DIVIDER[1]))
    const barRect = bar.getBoundingClientRect()
    await expect(Math.abs(barRect.left + barRect.width / 2 - window.innerWidth / 2)).toBeLessThan(1)
    for (const row of rows) {
      await expect(row.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
    }
  }
  return { panel, trigger, rows }
}

/**
 * At rest: the user's picture as a 32px round button named Open account menu, with a 44px tap
 * area on touch screens. The panel is closed.
 *
 * @summary the avatar button, closed
 */
export const Closed = meta.story({
  name: 'Closed',
  tags: HIDDEN,
  render: () => <Menu id="account-story-1" />,
  play: async ({ canvasElement }) => {
    await expectTrigger(canvasElement)
    await expect(menuIn(canvasElement).panel.matches(':popover-open')).toBe(false)
    await expectApprovedLook(canvasElement, 'account-menu-closed', { forcedStates: false })
  },
})

/**
 * The panel open: View profile with the user's name under it, Saved, Subscriptions and Sign out,
 * a line, then Settings. A sheet with a grab handle and no title on a phone, a small menu at
 * least 256px wide under the avatar from 768px.
 *
 * @summary the panel open
 */
export const Open = meta.story({
  name: 'Open',
  render: () => <Menu id="account-story-2" />,
  play: async ({ canvasElement }) => {
    await expectTrigger(canvasElement)
    await expectPanel(canvasElement)
    await expectApprovedLook(canvasElement, 'account-menu-open', { forcedStates: false })
  },
})

/**
 * A 20-character username, the longest Reddit allows. It wraps inside the row like any label,
 * and nothing is cut off or pushed past the panel's edge.
 *
 * @summary a long username
 */
export const LongName = meta.story({
  name: 'Long name',
  render: () => <Menu id="account-story-3" name="a_very_long_username_20" />,
  play: async ({ canvasElement }) => {
    const { panel, rows } = await expectPanel(canvasElement, 'a_very_long_username_20')
    const rect = sheetOf(panel).getBoundingClientRect()
    for (const row of rows) {
      await expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth)
      await expect(row.getBoundingClientRect().right).toBeLessThanOrEqual(rect.right)
    }
  },
})

/**
 * On a page with something to read again, a Refresh row under Subscriptions, for people who
 * can't pull to refresh.
 *
 * @summary the menu with Refresh
 */
export const WithRefresh = meta.story({
  name: 'With Refresh',
  render: () => (
    <Menu
      id="account-story-5"
      refresh={
        <MenuItem icon="replay" onClick={noop}>
          Refresh
        </MenuItem>
      }
    />
  ),
  play: async ({ canvasElement }) => {
    const { panel } = await openMenu(canvasElement)
    const rows = [...panel.querySelectorAll<HTMLElement>('li > a, li > button, li form button')]
    await expect(rows.map((row) => row.textContent).slice(1)).toEqual([
      'Saved',
      'Subscriptions',
      'Refresh',
      'Sign out',
      'Settings',
    ])
    await expect(boxOf(rows[3]!.querySelector('svg')!)).toEqual({ width: 20, height: 20 })
  },
})

/**
 * Opened by keyboard: Enter on the avatar opens the panel, and Escape closes it and puts focus
 * back on the avatar.
 */
export const Keyboard = meta.story({
  name: 'Keyboard',
  tags: HIDDEN,
  render: () => <Menu id="account-story-4" />,
  play: withMoves(async ({ canvasElement }) => {
    const { panel, trigger } = menuIn(canvasElement)
    trigger.focus()
    await interact(async () => {
      if (!(await pressKey('Enter'))) trigger.click()
      await panelIsOpen(panel, true)
      if (await pressKey('Escape')) {
        await panelIsOpen(panel, false)
        await expect(document.activeElement).toBe(trigger)
      }
    })
  }),
})
