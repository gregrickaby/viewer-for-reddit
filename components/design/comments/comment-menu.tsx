import { Menu, MenuItem } from '@/components/design/ui/menu'
import { MenuRow, type MenuRowAction } from '@/components/design/ui/menu-row'

interface CommentMenuProps {
  /** The comment's id. The panel's id is built from it, so no two comments of a thread share one. */
  commentId: string
  /** Edit the comment. Leave it out for anyone other than the comment's author. */
  edit?: MenuRowAction
  /** Report the comment. Leave it out for the comment's author or a reader who is signed out. */
  report?: MenuRowAction
  /** Save the comment, or Remove from saved when `saved` is set. Leave it out for a reader who is signed out. */
  save?: MenuRowAction & { saved: boolean }
  /** The id of text that names this menu's button after "More", such as the author and time. */
  about?: string
  /** Copy the comment as Markdown. Leave it out for a deleted comment. */
  copyMarkdown?: MenuRowAction
  /** The comment's address on reddit.com, which opens in a new tab. */
  openOnReddit: string
  /** Delete the comment. Leave it out for anyone other than the comment's author. */
  delete?: MenuRowAction
  /** Share the comment. Shows only under 768px. */
  share?: MenuRowAction
}

/**
 * The comment's "..." menu, titled Options: Edit comment, Report, Save (Remove from saved
 * when saved), Copy as Markdown, Open on Reddit, Delete comment and Share, in that order. Open
 * on Reddit is always there; the other rows are optional, so the caller gives the ones that
 * apply. The label says when the comment is saved, so the row keeps no pressed state. Share
 * shows only under 768px. Pass it to `Comment` as `more`.
 *
 * @summary the comment's options menu
 */
export function CommentMenu({
  about,
  commentId,
  copyMarkdown,
  delete: deleteComment,
  edit,
  openOnReddit,
  report,
  save,
  share,
}: CommentMenuProps) {
  return (
    <Menu id={`comment-menu-${commentId}`} title="Options" triggerAbout={about} triggerLabel="More">
      {edit ? (
        <MenuRow icon="edit" row={edit}>
          Edit comment
        </MenuRow>
      ) : null}
      {report ? (
        <MenuRow icon="report" row={report}>
          Report
        </MenuRow>
      ) : null}
      {save ? (
        <MenuRow icon={save.saved ? 'saved-filled' : 'saved'} row={save}>
          {save.saved ? 'Remove from saved' : 'Save'}
        </MenuRow>
      ) : null}
      {copyMarkdown ? (
        <MenuRow icon="share" row={copyMarkdown}>
          Copy as Markdown
        </MenuRow>
      ) : null}
      <MenuItem href={openOnReddit} icon="external">
        Open on Reddit
      </MenuItem>
      {deleteComment ? (
        <MenuRow icon="trash" row={deleteComment}>
          Delete comment
        </MenuRow>
      ) : null}
      {share ? (
        <MenuRow icon="share" phoneOnly row={share}>
          Share
        </MenuRow>
      ) : null}
    </Menu>
  )
}
