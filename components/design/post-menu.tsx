import type { ReactNode } from 'react'

import { Menu, MenuItem } from '@/components/design/menu'

/** What a row does: a link, a button that submits a form with an action, or a button with a handler. */
type PostMenuRow =
  | { href: string }
  | {
      /** A Server Action or an address for the row's form, so it works without script. */
      action: string | ((formData: FormData) => void | Promise<void>)
      /** Hidden inputs for the form. */
      fields?: ReactNode
      /** Grays the row and stops it from being pressed. */
      disabled?: boolean
      /** The row's work is running: it reads as busy and ignores presses. */
      pending?: boolean
    }
  | {
      /** For a row that needs the browser, such as Copy as Markdown writing to the clipboard. */
      onClick: () => void
      disabled?: boolean
      pending?: boolean
    }

interface PostMenuProps {
  /** The post's id. The panel's id is built from it, so no two posts of a feed share one. */
  postId: string
  /**
   * Follow post, or Following when `following` is set. Leave it out for a reader who is signed
   * out.
   */
  follow?: PostMenuRow & { following: boolean }
  /** Hide the post. Leave it out for a reader who is signed out. */
  hide?: PostMenuRow
  /** Report the post. Leave it out for a reader who is signed out or a post that is gone. */
  report?: PostMenuRow
  /** Copy the post as Markdown. Leave it out for a deleted post. */
  copyMarkdown?: PostMenuRow
  /** The post's address on reddit.com, which opens in a new tab. Leave it out when there is none. */
  openOnReddit?: string
}

/** One row, as the link or the button its `PostMenuRow` describes. */
function Row({
  children,
  icon,
  on = false,
  row,
}: {
  children: string
  icon: 'hide' | 'notifications' | 'report' | 'share'
  on?: boolean
  row: PostMenuRow
}) {
  if ('href' in row) {
    return (
      <MenuItem href={row.href} icon={icon} on={on}>
        {children}
      </MenuItem>
    )
  }
  if ('action' in row) {
    return (
      <MenuItem
        action={row.action}
        disabled={row.disabled}
        fields={row.fields}
        icon={icon}
        on={on}
        pending={row.pending}
      >
        {children}
      </MenuItem>
    )
  }
  return (
    <MenuItem
      disabled={row.disabled}
      icon={icon}
      on={on}
      onClick={row.onClick}
      pending={row.pending}
    >
      {children}
    </MenuItem>
  )
}

/**
 * The post card's "..." menu, titled Options: Follow post (Following when on), Hide, Report,
 * Copy as Markdown and Open on Reddit, in that order. Every row is optional, so a signed-out
 * reader or a deleted post gets fewer, and with none the menu draws nothing at all. Pass it to
 * `PostCard` as `more`.
 *
 * Reddit's set has no filled bell and no copy icon, so Following is the outline bell on a gray
 * row, and Copy as Markdown uses the share arrow.
 *
 * @summary the post card's options menu
 */
export function PostMenu({
  copyMarkdown,
  follow,
  hide,
  openOnReddit,
  postId,
  report,
}: PostMenuProps) {
  if (!follow && !hide && !report && !copyMarkdown && !openOnReddit) return null
  return (
    <Menu id={`post-menu-${postId}`} title="Options" triggerLabel="More">
      {follow ? (
        <Row icon="notifications" on={follow.following} row={follow}>
          {follow.following ? 'Following' : 'Follow post'}
        </Row>
      ) : null}
      {hide ? (
        <Row icon="hide" row={hide}>
          Hide
        </Row>
      ) : null}
      {report ? (
        <Row icon="report" row={report}>
          Report
        </Row>
      ) : null}
      {copyMarkdown ? (
        <Row icon="share" row={copyMarkdown}>
          Copy as Markdown
        </Row>
      ) : null}
      {openOnReddit ? (
        <MenuItem href={openOnReddit} icon="external">
          Open on Reddit
        </MenuItem>
      ) : null}
    </Menu>
  )
}
