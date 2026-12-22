/**
 * The sidebar's levels, in order, as atomic design names them. Every story and docs page is
 * titled `<Level>/<Name>`.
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
