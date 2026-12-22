// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Menu, MenuDivider, MenuItem, MenuList } from '@/components/design/ui/menu'
import { MenuPanel } from '@/components/design/ui/menu-panel'
import { renderServer } from '@/tests/helpers/render-server'

afterEach(cleanup)

const noop = () => {}

function panelOf(container: HTMLElement) {
  return container.querySelector<HTMLElement>('[popover]')!
}

function menu(id = 'menu-a') {
  return (
    <Menu id={id} title="Options" triggerLabel="More">
      <MenuItem icon="hide" onClick={noop}>
        Hide
      </MenuItem>
    </Menu>
  )
}

describe('menu', () => {
  it('points its trigger at a labelled popover that the browser opens without script', () => {
    const { container } = render(menu())
    const trigger = screen.getByRole('button', { name: 'More', hidden: true })
    const panel = panelOf(container)
    expect(panel.getAttribute('popover')).toBe('auto')
    expect(panel.id).toBe('menu-a')
    expect(trigger.getAttribute('popovertarget')).toBe('menu-a')
    expect(panel.tagName).toBe('DIALOG')
    expect(panel.getAttribute('aria-labelledby')).toBe('menu-a-title')
    expect(container.querySelector('#menu-a-title')?.textContent).toBe('Options')
  })

  it('does not claim a menu role or a popup type it has no arrow keys for', () => {
    const { container } = render(menu())
    expect(container.querySelector('[role="menu"], [role="menuitem"]')).toBeNull()
    expect(container.querySelector('[aria-haspopup]')).toBeNull()
  })

  it('closes from a close button and from a scrim that is hidden from screen readers, both aimed at the panel', () => {
    const { container } = render(menu())
    const close = container.querySelector('button[aria-label="Close"]')!
    expect(close.getAttribute('popovertarget')).toBe('menu-a')
    expect(close.getAttribute('popovertargetaction')).toBe('hide')
    const scrim = container.querySelector('button[aria-hidden="true"]')!
    expect(scrim.getAttribute('popovertarget')).toBe('menu-a')
    expect(scrim.getAttribute('popovertargetaction')).toBe('hide')
    expect(scrim.getAttribute('tabindex')).toBe('-1')
  })

  it('keeps two separately rendered pages of one feed apart, because each id comes from its own post', async () => {
    const page = (id: string) => renderServer(menu(id))
    const first = await page('post-menu-a1')
    const second = await page('post-menu-b2')
    expect(first).toContain('id="post-menu-a1"')
    expect(second).toContain('id="post-menu-b2"')
    expect(second).not.toContain('post-menu-a1')
  })

  it('is a dialog popover, so the browser moves focus into it on any render', async () => {
    const html = await renderServer(menu())
    expect(html).toMatch(/<dialog[^>]*popover="auto"/)
    expect(html).not.toContain('autofocus')
  })
})

describe('menu item', () => {
  it('is a link for an address on the site and a new-tab link for an outside one', () => {
    render(
      <Menu id="m" title="Options" triggerLabel="More">
        <MenuItem href="/r/PugLife" icon="external">
          Inside
        </MenuItem>
        <MenuItem href="https://www.reddit.com/r/PugLife/" icon="external">
          Outside
        </MenuItem>
      </Menu>,
    )
    const inside = screen.getByRole('link', { name: 'Inside', hidden: true })
    const outside = screen.getByRole('link', { name: 'Outside', hidden: true })
    expect(inside.getAttribute('target')).toBeNull()
    expect(outside.getAttribute('target')).toBe('_blank')
    expect(outside.getAttribute('rel')).toBe('noopener noreferrer')
  })

  it('is a submit button in its own form when it has an action', () => {
    render(
      <Menu id="m" title="Options" triggerLabel="More">
        <MenuItem
          action="/hide"
          fields={<input name="id" type="hidden" value="t3_abc" />}
          icon="hide"
        >
          Hide
        </MenuItem>
      </Menu>,
    )
    const hide = screen.getByRole('button', { name: 'Hide', hidden: true })
    expect(hide.getAttribute('type')).toBe('submit')
    const form = hide.closest('form')!
    expect(form.getAttribute('action')).toBe('/hide')
    expect(form.getAttribute('method')).toBe('post')
    expect(form.querySelector('input[name="id"]')).toBeTruthy()
  })

  it('sets no method on a form whose action is a function, which React would warn about', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    render(
      <Menu id="m" title="Options" triggerLabel="More">
        <MenuItem action={async () => {}} icon="hide">
          Hide
        </MenuItem>
      </Menu>,
    )
    expect(
      screen
        .getByRole('button', { name: 'Hide', hidden: true })
        .closest('form')
        ?.hasAttribute('method'),
    ).toBe(false)
    expect(error).not.toHaveBeenCalled()
    error.mockRestore()
  })

  it('is a plain button with a handler, in no form', () => {
    const onClick = vi.fn()
    render(
      <Menu id="m" title="Options" triggerLabel="More">
        <MenuItem icon="report" onClick={onClick}>
          Report
        </MenuItem>
      </Menu>,
    )
    const report = screen.getByRole('button', { name: 'Report', hidden: true })
    expect(report.getAttribute('type')).toBe('button')
    expect(report.closest('form')).toBeNull()
    report.click()
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('stays in the tab order while pending but cannot submit or fire, and leaves the tab order when disabled', () => {
    const onClick = vi.fn()
    render(
      <Menu id="m" title="Options" triggerLabel="More">
        <MenuItem action="/hide" icon="hide" pending>
          Hide
        </MenuItem>
        <MenuItem icon="share" onClick={onClick} pending>
          Copy
        </MenuItem>
        <MenuItem disabled icon="report" onClick={noop}>
          Report
        </MenuItem>
      </Menu>,
    )
    const hide = screen.getByRole('button', { name: 'Hide', hidden: true })
    expect(hide.getAttribute('aria-busy')).toBe('true')
    expect(hide.getAttribute('aria-disabled')).toBe('true')
    expect(hide.getAttribute('type')).toBe('button')
    expect((hide as HTMLButtonElement).disabled).toBe(false)
    screen.getByRole('button', { name: 'Copy', hidden: true }).click()
    expect(onClick).not.toHaveBeenCalled()
    expect(
      (screen.getByRole('button', { name: 'Report', hidden: true }) as HTMLButtonElement).disabled,
    ).toBe(true)
  })

  it('marks the current row as pressed on a button and current on a link', () => {
    render(
      <Menu id="m" title="Options" triggerLabel="More">
        <MenuItem icon="notifications" on onClick={noop}>
          Following
        </MenuItem>
        <MenuItem href="/r/PugLife" icon="external" on>
          Community
        </MenuItem>
      </Menu>,
    )
    expect(
      screen.getByRole('button', { name: 'Following', hidden: true }).getAttribute('aria-pressed'),
    ).toBe('true')
    expect(
      screen.getByRole('link', { name: 'Community', hidden: true }).getAttribute('aria-current'),
    ).toBe('true')
  })
})

describe('menu panel placements', () => {
  it('needs a title or a label to be named', () => {
    const unnamed = (
      // @ts-expect-error a panel with neither title nor label has no name
      <MenuPanel id="p" placement="dropdown">
        <ul />
      </MenuPanel>
    )
    expect(unnamed).toBeTruthy()
  })

  it('carries the dropdown placement on the panel and its sheet marker', () => {
    const { container } = render(
      <MenuPanel id="p" label="Sort by" placement="dropdown">
        <ul />
      </MenuPanel>,
    )
    const panel = container.querySelector<HTMLElement>('[popover]')!
    expect(panel.getAttribute('data-sheet')).toBe('dropdown')
  })

  it('is named by its title when it has one, and by its label when it has none', () => {
    const titled = render(
      <MenuPanel id="p1" placement="dropdown" title="View">
        <ul />
      </MenuPanel>,
    )
    const panel = titled.container.querySelector<HTMLElement>('[popover]')!
    expect(panel.getAttribute('aria-labelledby')).toBe('p1-title')
    expect(panel.hasAttribute('aria-label')).toBe(false)
    titled.unmount()
    const untitled = render(
      <MenuPanel id="p2" label="Sort by" placement="dropdown">
        <ul />
      </MenuPanel>,
    )
    const bare = untitled.container.querySelector<HTMLElement>('[popover]')!
    expect(bare.getAttribute('aria-label')).toBe('Sort by')
    expect(bare.hasAttribute('aria-labelledby')).toBe(false)
  })

  it('still has a close button for the sheet a browser without anchoring shows', () => {
    const { container } = render(
      <MenuPanel id="p" label="Sort by" placement="dropdown">
        <ul />
      </MenuPanel>,
    )
    expect(container.querySelector('button[aria-label="Close"]')).toBeTruthy()
    expect(container.querySelector('#p-title')?.textContent).toBe('Sort by')
  })
})

describe('menu divider', () => {
  it('is a list item holding a horizontal rule', () => {
    const { container } = render(
      <MenuList>
        <MenuItem href="/a">A</MenuItem>
        <MenuDivider />
        <MenuItem href="/b">B</MenuItem>
      </MenuList>,
    )
    const items = container.querySelectorAll('ul > li')
    expect(items).toHaveLength(3)
    expect(items[1]?.querySelector('hr')).not.toBeNull()
    expect(items[1]?.getAttribute('role')).toBeNull()
  })
})

describe('menu item media and description', () => {
  it('shows media in place of the icon and a description under the label', () => {
    const { container } = render(
      <MenuList>
        <MenuItem description="u/fern" href="/u/fern" icon="hide" media={<b data-testid="pic" />}>
          View profile
        </MenuItem>
      </MenuList>,
    )
    const link = container.querySelector('a')!
    expect(screen.getByTestId('pic')).toBeTruthy()
    expect(link.querySelector('svg')).toBeNull()
    expect(link.textContent).toBe('View profileu/fern')
  })

  it('renders a plain row with neither', () => {
    const { container } = render(
      <MenuList>
        <MenuItem href="/a" icon="hide">
          A
        </MenuItem>
      </MenuList>,
    )
    expect(container.querySelector('a')?.textContent).toBe('A')
    expect(container.querySelector('a svg')).not.toBeNull()
  })
})

describe('menu panel handle', () => {
  it('has no title, an aria-hidden grab handle and a hidden Close button that hides the panel', () => {
    const { container } = render(
      <MenuPanel handle id="h-a" label="Account" placement="anchored">
        <p>Body</p>
      </MenuPanel>,
    )
    const panel = panelOf(container)
    expect(panel.getAttribute('aria-label')).toBe('Account')
    expect(panel.getAttribute('aria-labelledby')).toBeNull()
    expect(panel.querySelector('[id$="-title"]')).toBeNull()
    const grab = panel.querySelector('[aria-hidden="true"]:not(button)')!
    expect(grab.querySelector('span')).not.toBeNull()
    const close = within(panel).getByRole('button', { name: 'Close', hidden: true })
    expect(close.className).toContain('visually-hidden')
    expect(close.getAttribute('popovertarget')).toBe('h-a')
    expect(close.getAttribute('popovertargetaction')).toBe('hide')
  })

  it('type check only: a handle with a title does not compile', () => {
    render(
      // @ts-expect-error a handle replaces the title, so the two can't be combined
      <MenuPanel handle id="h-b" placement="anchored" title="Options">
        <p>Body</p>
      </MenuPanel>,
    )
  })
})

describe('menu current row focus', () => {
  const rows = (current: 'a' | 'b') => (
    <Menu id="menu-focus" title="Options" triggerLabel="More">
      <MenuItem choice href="/a" on={current === 'a'}>
        A
      </MenuItem>
      <MenuItem choice href="/b" on={current === 'b'}>
        B
      </MenuItem>
      <MenuItem icon="hide" onClick={noop}>
        Hide
      </MenuItem>
    </Menu>
  )

  it('marks only the current row for the popover to focus, and follows it when it moves', () => {
    const { container, rerender } = render(rows('b'))
    const marked = () =>
      [...container.querySelectorAll('[autofocus]')].map((element) => element.textContent)
    expect(marked()).toEqual(['B'])
    rerender(rows('a'))
    expect(marked()).toEqual(['A'])
  })

  it('marks nothing when no row is current', () => {
    const { container } = render(
      <Menu id="menu-none" title="Options" triggerLabel="More">
        <MenuItem icon="hide" onClick={noop}>
          Hide
        </MenuItem>
      </Menu>,
    )
    expect(container.querySelector('[autofocus]')).toBeNull()
  })

  it('marks the button of a current action row', () => {
    const { container } = render(
      <Menu id="menu-action" title="Options" triggerLabel="More">
        <MenuItem action="/follow" choice icon="hide" on>
          Following
        </MenuItem>
      </Menu>,
    )
    expect(container.querySelector('[autofocus]')?.tagName).toBe('BUTTON')
  })

  it('leaves a toggle row, which is on but not a choice, to the browser', () => {
    const { container } = render(
      <Menu id="menu-toggle" title="Options" triggerLabel="More">
        <MenuItem icon="hide" onClick={noop}>
          Hide
        </MenuItem>
        <MenuItem action="/follow" icon="hide" on>
          Following
        </MenuItem>
      </Menu>,
    )
    expect(container.querySelector('[autofocus]')).toBeNull()
  })
})

describe('menu pointer mark', () => {
  function open(panel: HTMLElement, trigger: HTMLElement, detail: number) {
    trigger.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }))
    const toggle = new Event('beforetoggle') as Event & { newState: string }
    toggle.newState = 'open'
    panel.dispatchEvent(toggle)
  }

  function setup() {
    const view = render(
      <Menu id="menu-pointer" title="Options" triggerLabel="More">
        <MenuItem choice href="/a" on>
          A
        </MenuItem>
      </Menu>,
    )
    const panel = panelOf(view.container)
    const trigger = view.container.querySelector<HTMLElement>('[popovertarget]')!
    return { ...view, panel, trigger }
  }

  it('marks the panel after a press and clears it on a key press', () => {
    const { panel, trigger } = setup()
    open(panel, trigger, 1)
    expect(panel.hasAttribute('data-pointer')).toBe(true)
    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
    expect(panel.hasAttribute('data-pointer')).toBe(false)
  })

  it('does not mark the panel when the keyboard or a screen reader opened it', () => {
    const { panel, trigger } = setup()
    open(panel, trigger, 0)
    expect(panel.hasAttribute('data-pointer')).toBe(false)
  })

  it('clears the mark when the panel closes', () => {
    const { panel, trigger } = setup()
    open(panel, trigger, 1)
    const toggle = new Event('beforetoggle') as Event & { newState: string }
    toggle.newState = 'closed'
    panel.dispatchEvent(toggle)
    expect(panel.hasAttribute('data-pointer')).toBe(false)
  })

  it('removes its listeners and marks on unmount', () => {
    const add = vi.spyOn(document, 'addEventListener')
    const remove = vi.spyOn(document, 'removeEventListener')
    const { panel, trigger, unmount } = setup()
    open(panel, trigger, 1)
    const handler = add.mock.calls.find(([type]) => type === 'click')![1]
    unmount()
    expect(remove).toHaveBeenCalledWith('click', handler, true)
    add.mockRestore()
    remove.mockRestore()
  })
})
