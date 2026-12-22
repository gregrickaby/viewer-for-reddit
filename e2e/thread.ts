import type { Locator, Page } from '@playwright/test'

/**
 * Opens the "..." menu of a post card or a comment. A comment with replies holds their
 * menus too, and its own comes first.
 */
export async function openOptions(scope: Locator) {
  await scope
    .getByRole('button', { name: /^More\b/ })
    .first()
    .click()
}

/** Opens the Sort by menu on a post page and follows the link for `next`. */
export async function chooseCommentSort(page: Page, current: string, next: string) {
  await page.getByRole('button', { name: `Sort by ${current}`, exact: true }).click()
  await page
    .getByRole('dialog', { name: 'Sort by' })
    .getByRole('link', { name: next, exact: true })
    .click()
}
