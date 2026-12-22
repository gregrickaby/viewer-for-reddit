// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const linkProps: Record<string, unknown>[] = []

vi.mock('next/link', () => ({
  default: ({ children, prefetch, ...props }: Record<string, unknown>) => {
    linkProps.push({ ...props, prefetch })
    return <a {...props}>{children as never}</a>
  },
}))

import { FEED_SORTS as TEXT_ONLY } from '@/components/design/story/feed-sorts'
import { SortMenu, ViewMenu } from '@/components/design/ui/dropdown-menu'
import { Menu, MenuItem } from '@/components/design/ui/menu'

afterEach(() => {
  cleanup()
  linkProps.length = 0
})

const OPTIONS = [
  { value: 'best', label: 'Best', href: '/r/a/comments/1?sort=best', icon: 'best' },
  { value: 'top', label: 'Top', href: '/r/a/comments/1?sort=top', icon: 'top' },
  { value: 'new', label: 'New', href: '/r/a/comments/1?sort=new', icon: 'new' },
] as const

function sort(current: 'best' | 'top' | 'new' = 'top') {
  return <SortMenu current={current} id="sort-a" options={[...OPTIONS]} />
}

function view(current: 'card' | 'compact' = 'card') {
  return (
    <ViewMenu cardHref="/?view=card" compactHref="/?view=compact" current={current} id="view-a" />
  )
}

describe('sort menu', () => {
  it('shows the Sort by label and a button named for the current choice', () => {
    const { container } = render(sort())
    expect(container.textContent).toContain('Sort by:')
    const trigger = screen.getByRole('button', { name: 'Sort by Top', hidden: true })
    expect(trigger.textContent).toBe('Top')
    expect(trigger.getAttribute('popovertarget')).toBe('sort-a')
    expect(trigger.querySelector('svg')).toBeTruthy()
    expect(trigger.className).not.toContain('fillOpen')
  })

  it('leaves the page where it is when a comment sort is chosen', () => {
    render(sort())
    expect(linkProps.map((props) => props.scroll)).toEqual([false, false, false])
  })

  it('lets a feed sort start the new list from the top', () => {
    render(<SortMenu current="top" id="sort-a" options={[...OPTIONS]} variant="feed" />)
    expect(linkProps.map((props) => props.scroll)).toEqual([undefined, undefined, undefined])
  })

  it('names its click Sort for Datadog, whatever the choice', () => {
    render(sort('new'))
    const trigger = screen.getByRole('button', { name: 'Sort by New', hidden: true })
    expect(trigger.getAttribute('data-dd-action-name')).toBe('Sort')
  })

  it('opens a popover named Sort by with no visible title of its own', () => {
    const { container } = render(sort())
    const panel = container.querySelector<HTMLElement>('[popover]')!
    expect(panel.id).toBe('sort-a')
    expect(panel.getAttribute('popover')).toBe('auto')
    expect(panel.getAttribute('data-sheet')).toBe('dropdown')
    expect(panel.getAttribute('aria-label')).toBe('Sort by')
    expect(panel.hasAttribute('aria-labelledby')).toBe(false)
  })

  it('is a list of links, not an ARIA menu', () => {
    const { container } = render(sort())
    expect(container.querySelector('[role="menu"], [role="menuitem"], [aria-haspopup]')).toBeNull()
    const links = container.querySelectorAll('[popover] li a')
    expect([...links].map((link) => link.textContent)).toEqual(['Best', 'Top', 'New'])
    expect(links[1]!.getAttribute('href')).toBe('/r/a/comments/1?sort=top')
  })

  it('marks only the current row', () => {
    const { container } = render(sort('new'))
    const current = container.querySelectorAll('[popover] a[aria-current="true"]')
    expect([...current].map((link) => link.textContent)).toEqual(['New'])
  })

  it('never preloads a row, since a sort link points at the page it is on', () => {
    render(sort())
    expect(linkProps).toHaveLength(3)
    expect(linkProps.every((props) => props.prefetch === false)).toBe(true)
  })
})

describe('sort menu without icons', () => {
  it('renders text-only comment-variant rows in a panel named Sort by', () => {
    const { container } = render(<SortMenu current="best" id="sort-feed" options={TEXT_ONLY} />)
    const panel = container.querySelector<HTMLElement>('[popover]')!
    expect(panel.getAttribute('aria-label')).toBe('Sort by')
    const links = panel.querySelectorAll('li a')
    expect([...links].map((link) => link.textContent)).toEqual([
      'Best',
      'Hot',
      'New',
      'Top',
      'Rising',
    ])
    expect([...links].map((link) => link.getAttribute('href'))).toEqual([
      '/?sort=best',
      '/?sort=hot',
      '/?sort=new',
      '/?sort=top',
      '/?sort=rising',
    ])
    expect(panel.querySelector('li svg')).toBeNull()
    expect(panel.querySelectorAll('a[aria-current="true"]')).toHaveLength(1)
  })

  it('feed variant: no label, a trigger named Sort by: Best that fills while open, a visible title', () => {
    const { container } = render(
      <SortMenu current="best" id="sort-feed-v" options={TEXT_ONLY} variant="feed" />,
    )
    expect(container.textContent).not.toContain('Sort by:')
    const trigger = screen.getByRole('button', { name: 'Sort by: Best', hidden: true })
    expect(trigger.textContent).toBe('Best')
    expect(trigger.className).toContain('fillOpen')
    const panel = container.querySelector<HTMLElement>('[popover]')!
    expect(panel.hasAttribute('aria-label')).toBe(false)
    expect(container.querySelector('[id$="-title"]')!.textContent).toBe('Sort by')
    expect(panel.getAttribute('aria-labelledby')).toBe('sort-feed-v-title')
    expect([...panel.querySelectorAll('li a')].map((link) => link.getAttribute('href'))).toEqual(
      TEXT_ONLY.map((sort) => sort.href),
    )
  })

  it('keeps the icons of the comment sort', () => {
    const { container } = render(sort())
    expect(container.querySelectorAll('[popover] li svg')).toHaveLength(3)
  })
})

describe('sort menu types', () => {
  it('takes only one of its options as the current value', () => {
    // @ts-expect-error 'oldest' is not one of the options
    const wrong = <SortMenu current="oldest" id="x" options={[...OPTIONS]} />
    expect(wrong).toBeTruthy()
  })
})

describe('view menu', () => {
  it('shows only an icon and the caret, named for the current view', () => {
    render(view())
    const trigger = screen.getByRole('button', { name: 'View: Card', hidden: true })
    expect(trigger.textContent).toBe('')
    expect(trigger.querySelectorAll('svg')).toHaveLength(2)
    expect(trigger.getAttribute('popovertarget')).toBe('view-a')
    expect(trigger.className).not.toContain('fillOpen')
  })

  it('names the compact view when it is current', () => {
    render(view('compact'))
    expect(screen.getByRole('button', { name: 'View: Compact', hidden: true })).toBeTruthy()
  })

  it('titles its panel View and lists Card and Compact', () => {
    const { container } = render(view())
    const panel = container.querySelector<HTMLElement>('[popover]')!
    expect(panel.getAttribute('data-sheet')).toBe('dropdown')
    expect(panel.getAttribute('aria-labelledby')).toBe('view-a-title')
    expect(container.querySelector('#view-a-title')?.textContent).toBe('View')
    const links = [...panel.querySelectorAll('li a')]
    expect(links.map((link) => link.textContent)).toEqual(['Card', 'Compact'])
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/?view=card',
      '/?view=compact',
    ])
  })

  it('marks the current view and no other', () => {
    for (const current of ['card', 'compact'] as const) {
      const { container, unmount } = render(view(current))
      const marked = container.querySelectorAll('[popover] a[aria-current="true"]')
      expect([...marked].map((link) => link.textContent)).toEqual([
        current === 'card' ? 'Card' : 'Compact',
      ])
      unmount()
    }
  })

  it('draws the filled card icon only while Card is current', () => {
    const icons = (current: 'card' | 'compact') => {
      const { container, unmount } = render(view(current))
      const html = container.querySelector('[popover] li a svg')!.innerHTML
      unmount()
      return html
    }
    expect(icons('card')).not.toBe(icons('compact'))
  })

  it('posts the chosen view to its action, one form per row, when given an action', () => {
    const { container } = render(<ViewMenu action="/set-view" current="compact" id="view-form" />)
    const forms = [...container.querySelectorAll<HTMLFormElement>('[popover] form')]
    expect(forms).toHaveLength(2)
    expect(forms.map((form) => form.getAttribute('action'))).toEqual(['/set-view', '/set-view'])
    expect(
      forms.map((form) => form.querySelector<HTMLInputElement>('input[name="view"]')?.value),
    ).toEqual(['card', 'compact'])
    const rows = forms.map((form) => form.querySelector('button')!)
    expect(rows.map((row) => row.textContent)).toEqual(['Card', 'Compact'])
    expect(rows.map((row) => row.getAttribute('type'))).toEqual(['submit', 'submit'])
    expect(rows.map((row) => row.getAttribute('aria-pressed'))).toEqual([null, 'true'])
  })

  it('is not an ARIA menu and never preloads', () => {
    const { container } = render(view())
    expect(container.querySelector('[role="menu"], [role="menuitem"], [aria-haspopup]')).toBeNull()
    expect(linkProps).toHaveLength(2)
    expect(linkProps.every((props) => props.prefetch === false)).toBe(true)
  })
})

describe('menu item preloading', () => {
  it('passes prefetch through, and leaves Next its default when none is given', () => {
    render(
      <Menu id="m" title="Options" triggerLabel="More">
        <MenuItem href="/r/a" icon="external">
          Default
        </MenuItem>
        <MenuItem href="/r/b" icon="external" prefetch={false}>
          Off
        </MenuItem>
      </Menu>,
    )
    expect(linkProps.map((props) => props.prefetch)).toEqual([undefined, false])
  })
})
