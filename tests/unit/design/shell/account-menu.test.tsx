// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { AccountMenu } from '@/components/design/shell/account-menu'
import { MenuItem } from '@/components/design/ui/menu'
import { renderServer } from '@/tests/helpers/render-server'

afterEach(cleanup)

function menu(id = 'account-a', name = 'fern_fan') {
  return (
    <AccountMenu
      id={id}
      name={name}
      profileHref={`/user/${name}`}
      savedHref="/saved"
      settingsHref="/settings"
      signOut={
        <MenuItem action="/auth/sign-out" icon="logout">
          Sign out
        </MenuItem>
      }
      subscriptionsHref="/subscriptions"
    />
  )
}

function panelOf(container: HTMLElement) {
  return container.querySelector<HTMLElement>('[popover]')!
}

describe('account menu', () => {
  it('has an avatar button named Open account menu that points at a popover the browser opens without script', () => {
    const { container } = render(menu())
    const trigger = screen.getByRole('button', { name: 'Open account menu', hidden: true })
    expect(trigger.getAttribute('popovertarget')).toBe('account-a')
    expect(trigger.getAttribute('type')).toBe('button')
    expect(trigger.querySelector('svg, img')).not.toBeNull()
    expect(trigger.textContent).toBe('')
    const panel = panelOf(container)
    expect(panel.id).toBe('account-a')
    expect(panel.getAttribute('popover')).toBe('auto')
    expect(panel.tagName).toBe('DIALOG')
  })

  it('names the panel Account menu, with no visible title', () => {
    const { container } = render(menu())
    const panel = panelOf(container)
    expect(panel.getAttribute('aria-label')).toBe('Account')
    expect(panel.querySelector('[id$="-title"]')).toBeNull()
  })

  it('lists the profile row, Saved, Subscriptions, Sign out, then Settings, in that order', () => {
    const { container } = render(menu())
    const rows = [...panelOf(container).querySelectorAll('li > a, li form button')]
    expect(rows.map((row) => row.textContent)).toEqual([
      'View profileu/fern_fan',
      'Saved',
      'Subscriptions',
      'Sign out',
      'Settings',
    ])
  })

  it('links each row to the address it is given', () => {
    const { container } = render(menu())
    const inside = within(panelOf(container))
    const href = (name: RegExp) =>
      inside.getByRole('link', { name, hidden: true }).getAttribute('href')
    expect(href(/View profile/)).toBe('/user/fern_fan')
    expect(href(/Saved/)).toBe('/saved')
    expect(href(/Subscriptions/)).toBe('/subscriptions')
    expect(href(/Settings/)).toBe('/settings')
  })

  it('shows the name under View profile with a u/ prefix', () => {
    const { container } = render(menu('account-a', 'a_very_long_username_here'))
    expect(panelOf(container).textContent).toContain('u/a_very_long_username_here')
  })

  it('holds the sign out slot inside the panel', () => {
    const { container } = render(menu())
    const form = panelOf(container).querySelector('form')!
    expect(form.getAttribute('action')).toBe('/auth/sign-out')
    expect(form.getAttribute('method')).toBe('post')
    expect(within(form).getByRole('button', { name: 'Sign out', hidden: true })).toBeTruthy()
  })

  it('draws a 20px icon on Saved, Subscriptions, Sign out and Settings', () => {
    const { container } = render(menu())
    const rows = [...panelOf(container).querySelectorAll('li > a, li form button')]
    expect(rows.slice(1).map((row) => row.querySelector('svg')?.getAttribute('width'))).toEqual([
      '20',
      '20',
      '20',
      '20',
    ])
  })

  it('puts one separator between Sign out and Settings', () => {
    const { container } = render(menu())
    const items = [...panelOf(container).querySelectorAll('ul > li')]
    const separators = items.filter((item) => item.querySelector('hr'))
    expect(separators).toHaveLength(1)
    const at = items.indexOf(separators[0]!)
    expect(items[at - 1]?.textContent).toBe('Sign out')
    expect(items[at + 1]?.textContent).toBe('Settings')
  })

  it('is not an ARIA menu and has no Custom feeds row', () => {
    const { container } = render(menu())
    expect(container.querySelector('[role="menu"], [role="menuitem"], [aria-haspopup]')).toBeNull()
    expect(container.textContent).not.toMatch(/multireddit|custom feed/i)
  })

  it('renders on the server with the popover markup in the HTML', async () => {
    const html = await renderServer(menu('account-b'))
    expect(html).toMatch(/<dialog[^>]*popover="auto"/)
    expect(html).toMatch(/popovertarget="account-b"/i)
    expect(html).toMatch(/href="\/user\/fern_fan"/)
  })
})
