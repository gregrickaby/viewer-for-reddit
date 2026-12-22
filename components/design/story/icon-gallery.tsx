import { Icon, ICON_NAMES, type IconName } from '@/components/design/ui/icon'

import styles from './icon-gallery.module.css'

const USES: Record<IconName, string> = {
  'add-circle': 'Unfold a comment, on the plus circle of a folded comment',
  alert: 'A failed message or confirmation, and a quarantined community',
  'subtract-circle': 'Fold a comment, on the minus circle beside its vote row',
  'admin-filled': 'Post distinguished by an admin',
  'archive-filled': 'An archived post',
  best: 'Best, in the comment sort menu',
  top: 'Top, in the comment sort menu',
  new: 'New, in the comment sort menu',
  controversial: 'Controversial, in the comment sort menu',
  archive: 'Old, in the comment sort menu',
  author: 'Q&A, in the comment sort menu',
  card: 'Card view, not selected',
  'card-filled': 'Card view, selected',
  compact: 'Compact view',
  lock: 'The locked post notice',
  'lock-filled': 'A locked post',
  logout: 'Sign out, in the account menu',
  menu: 'Open the sidebar, in the site header',
  all: 'All posts, in the sidebar',
  popular: 'Popular posts, in the sidebar',
  'mod-filled': 'Post distinguished by a moderator',
  pin: 'The Community highlights heading',
  'pin-filled': 'A pinned (stickied) post',
  spoiler: 'The spoiler mark on a post',
  trash: 'The removed and deleted post notice',
  back: 'Go back to the previous screen',
  'caret-left': 'Previous picture, on the gallery arrow',
  'caret-right': 'Next picture, on the gallery arrow',
  check: 'The selected option in a menu',
  'chevron-down': 'Open a menu or expand a section',
  'chevron-left': 'Back to the main menu, in the video player settings',
  'chevron-right': 'Open a submenu, in the video player settings',
  close: 'Close a sheet, dialog or search',
  comment: 'Comments on a post',
  communities: 'Communities tab, not selected',
  'community-fill': 'The picture when a community has none, in its color',
  'communities-filled': 'Communities tab, selected',
  downvote: 'Downvote, not cast',
  'downvote-filled': 'Downvote, cast',
  edit: 'The pencil, for Edit comment in the comment menu',
  external: 'A link that leaves the app, such as the badge on a link post thumbnail',
  'gallery-filled': 'The picture count on a compact gallery post thumbnail',
  'text-post': 'The placeholder on a compact post with no picture',
  home: 'Home tab, not selected',
  'home-filled': 'Home tab, selected',
  hide: 'Hide a post, in the post menu',
  more: 'Open more actions',
  notifications: 'Follow a post, in the post menu',
  report: 'Report a post, in the post menu',
  nsfw: 'The NSFW mark on a post',
  saved: 'Save a post, or the Saved tab when not selected',
  'saved-filled': 'A saved post, or the Saved tab when selected',
  search: 'Search, not selected',
  'search-filled': 'Search tab, selected',
  settings: 'Open quick settings, on the gear button',
  'settings-filled': 'Open the settings menu, in the video player',
  share: 'Share a post',
  up: 'Scroll to the top of the page, on the scroll to top button',
  upvote: 'Upvote, not cast',
  'upvote-filled': 'Upvote, cast',
  you: 'You tab, not selected',
  captions: 'Turn captions on, in the video player (captions off)',
  'captions-filled': 'Turn captions off, in the video player (captions on)',
  collapse: 'Leave fullscreen, in the video player',
  expand: 'Enter fullscreen, in the video player',
  'pause-filled': 'Pause, in the video player',
  'play-filled': 'Play, in the video player and the big button over a poster',
  replay: 'Replay a video that has ended',
  'volume-filled': 'Mute, in the video player',
  'volume-off-filled': 'Unmute, in the video player (muted)',
  'you-filled': 'You tab, selected, and the picture when someone has none',
}

/** Every icon at 48, 24 and 16 pixels, with its name and what it is for. */
export function IconGallery() {
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th scope="col">Name</th>
          <th className={styles.size} scope="col">
            48
          </th>
          <th className={styles.size} scope="col">
            24
          </th>
          <th className={styles.size} scope="col">
            16
          </th>
          <th scope="col">Use</th>
        </tr>
      </thead>
      <tbody>
        {ICON_NAMES.map((name) => (
          <tr key={name}>
            <th className={styles.name} scope="row">
              {name}
            </th>
            {[48, 24, 16].map((size) => (
              <td key={size}>
                <Icon name={name} size={size} />
              </td>
            ))}
            <td>{USES[name]}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
