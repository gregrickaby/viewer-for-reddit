// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { ThemeChoice } from '@/components/design/settings/theme-choice'
import { QuickSettingsMenu } from '@/components/design/shell/quick-settings-menu'
import { ICON_NAMES, Icon } from '@/components/design/ui/icon'
import { Switch } from '@/components/design/ui/switch'
import { renderServer } from '@/tests/helpers/render-server'

afterEach(cleanup)

function menu(id = 'quick-settings-a') {
  return (
    <QuickSettingsMenu id={id}>
      <form action="/settings" method="post">
        <ThemeChoice name="theme" value="dark" />
      </form>
      <form action="/settings" method="post">
        <Switch label="Blur NSFW media" on />
      </form>
    </QuickSettingsMenu>
  )
}

describe('quick settings menu', () => {
  it('has a gear button named Settings that points at a popover the browser opens without script', () => {
    const { container } = render(menu())
    const trigger = screen.getByRole('button', { name: 'Settings', hidden: true })
    const panel = container.querySelector<HTMLElement>('[popover]')!
    expect(trigger.getAttribute('popovertarget')).toBe('quick-settings-a')
    expect(panel.id).toBe('quick-settings-a')
    expect(panel.getAttribute('popover')).toBe('auto')
    expect(panel.tagName).toBe('DIALOG')
  })

  it('draws the outline settings icon in an icon-only trigger that does not submit a form', () => {
    expect(ICON_NAMES).toContain('settings')
    render(menu())
    const trigger = screen.getByRole('button', { name: 'Settings', hidden: true })
    expect(trigger.getAttribute('type')).toBe('button')
    expect(trigger.textContent).toBe('')
    const drawn = trigger.querySelector('svg')!.innerHTML
    const settings = render(<Icon name="settings" />).container.querySelector('svg')!.innerHTML
    const filled = render(<Icon name="settings-filled" />).container.querySelector('svg')!.innerHTML
    expect(drawn).toBe(settings)
    expect(drawn).not.toBe(filled)
  })

  it('titles the panel Settings and holds the display mode choices and switches it is given', () => {
    const { container } = render(menu())
    const panel = container.querySelector<HTMLElement>('[popover]')!
    expect(panel.getAttribute('aria-labelledby')).toBe('quick-settings-a-title')
    expect(container.querySelector('#quick-settings-a-title')?.textContent).toBe('Settings')
    const inside = within(panel)
    const switches = inside.getAllByRole('switch', { hidden: true })
    expect(switches.map((item) => item.getAttribute('aria-checked'))).toEqual(['true'])
    const radios = inside.getAllByRole('radio', { hidden: true }) as HTMLInputElement[]
    expect(radios.map((radio) => radio.closest('label')?.textContent)).toEqual([
      'Match my device',
      'Light',
      'Dark',
    ])
    expect(radios.map((radio) => radio.checked)).toEqual([false, false, true])
    expect(inside.queryByRole('switch', { name: 'Dark mode', hidden: true })).toBeNull()
    expect(inside.getByRole('switch', { name: 'Blur NSFW media', hidden: true })).toBeTruthy()
  })

  it('is not an ARIA menu', () => {
    const { container } = render(menu())
    expect(container.querySelector('[role="menu"], [role="menuitem"], [aria-haspopup]')).toBeNull()
  })

  it('renders on the server with the popover markup in the HTML', async () => {
    const html = await renderServer(menu('quick-settings-b'))
    expect(html).toMatch(/<dialog[^>]*popover="auto"/)
    expect(html).toMatch(/popovertarget="quick-settings-b"/i)
  })
})
