/**
 * The sidebar's levels, in order, as atomic design names them. Every story and docs page is
 * titled `<Level>/<Name>`, and a component with several folders of stories adds one more level.
 * Tests are hidden from the sidebar's main flow and come last.
 */
export const STORY_CATEGORIES = [
  'Foundations',
  'Atoms',
  'Molecules',
  'Organisms',
  'Templates',
  'Pages',
  'Tests',
] as const

/**
 * The order inside each level, by name, with the Post card folders in the order a reader meets
 * them in. Anything not listed follows.
 */
type Order = (string | Order)[]

export const LEVEL_ORDER: Record<string, Order> = {
  Atoms: [
    'Action',
    'Avatar',
    'Back link',
    'Button',
    'Checkbox',
    'Choice',
    'Scroll to top',
    'Switch',
    'Text field',
    'Tooltip',
    'Vote arrow',
    '*',
  ],
  Molecules: [
    'Vote on a comment',
    'Vote on a post',
    'Community',
    'Notice',
    'Hidden post',
    'Feed skeleton',
    'Comment skeleton',
    'Loading more',
    'Empty state',
    'Search box',
    'Menu',
    'Post menu',
    'Comment menu',
    'Comment sort row',
    'Comment box',
    'Sort menu',
    'View menu',
    'Quick settings menu',
    'Account menu',
    'Tabs',
    'Report panel',
    'Sign in again panel',
    'Locked notice',
    'Formatted text',
    'Embed',
    'GIF',
    'Video preview',
    'Video controls',
    'Search post',
    'Community row',
    'Person row',
    'List row',
    'Filter box',
    'Add to feed menu',
    'Confirm panel',
    'Live status',
    'Live update',
    'Live skeleton',
    'Offline notice',
    '*',
  ],
  Organisms: [
    'Post card',
    ['Types', 'Covers', 'Crossposts', 'Labels', 'Author', 'Removed', 'Layout', 'Post page', '*'],
    'Compact post card',
    'Community highlights',
    'Comment',
    'Activity comment',
    'Gallery',
    'Picture dialog',
    'Video player',
    'Community header',
    'Site header',
    'Sidebar',
    'Bottom tabs',
    'Profile header',
    'Profile about',
    'Search section',
    'Search panel',
    '*',
  ],
}
