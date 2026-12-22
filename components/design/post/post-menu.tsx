import { Menu, MenuItem } from '@/components/design/ui/menu'
import { MenuRow, type MenuRowAction } from '@/components/design/ui/menu-row'

interface PostMenuProps {
  /** The post's id. The panel's id is built from it, so no two posts of a feed share one. */
  postId: string
  /**
   * Follow post, or Following when `following` is set. Leave it out for a reader who is signed
   * out.
   */
  follow?: MenuRowAction & { following: boolean }
  /** Hide the post. Leave it out for a reader who is signed out. */
  hide?: MenuRowAction
  /** Report the post. Leave it out for a reader who is signed out or a post that is gone. */
  report?: MenuRowAction
  /** The id of text that names this menu's button after "More", such as the post's title. */
  about?: string
  /** Copy the post as Markdown. Leave it out for a deleted post. */
  copyMarkdown?: MenuRowAction
  /** The post's address on reddit.com, which opens in a new tab. Leave it out when there is none. */
  openOnReddit?: string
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
  about,
  copyMarkdown,
  follow,
  hide,
  openOnReddit,
  postId,
  report,
}: PostMenuProps) {
  if (!follow && !hide && !report && !copyMarkdown && !openOnReddit) return null
  return (
    <Menu id={`post-menu-${postId}`} title="Options" triggerAbout={about} triggerLabel="More">
      {follow ? (
        <MenuRow icon="notifications" on={follow.following} row={follow}>
          {follow.following ? 'Following' : 'Follow post'}
        </MenuRow>
      ) : null}
      {hide ? (
        <MenuRow icon="hide" row={hide}>
          Hide
        </MenuRow>
      ) : null}
      {report ? (
        <MenuRow icon="report" row={report}>
          Report
        </MenuRow>
      ) : null}
      {copyMarkdown ? (
        <MenuRow icon="share" row={copyMarkdown}>
          Copy as Markdown
        </MenuRow>
      ) : null}
      {openOnReddit ? (
        <MenuItem href={openOnReddit} icon="external">
          Open on Reddit
        </MenuItem>
      ) : null}
    </Menu>
  )
}
