import type { Page } from '@playwright/test'

import { expect, test } from './fixtures'

/*
 * The browser keeps visited pages (`staleTimes` in next.config.ts). Each test moves by the app's
 * own links, since `page.goto` loads the site again and drops every kept page.
 */

/** The paths of the page-data requests the app makes from here on, leaving out prefetches. */
function pageRequests(page: Page) {
  const paths: string[] = []
  page.on('request', (request) => {
    const headers = request.headers()
    if (!headers.rsc) return
    if (headers['next-router-prefetch'] || headers['next-router-segment-prefetch']) return
    paths.push(new URL(request.url()).pathname)
  })
  return paths
}

/** The paths of the pages that send a Server Action from here on. A page-data count misses these. */
function actionRequests(page: Page) {
  const paths: string[] = []
  page.on('request', (request) => {
    if (request.headers()['next-action']) paths.push(new URL(request.url()).pathname)
  })
  return paths
}

/** Marks this document, so a later check can tell that the site wasn't loaded again. */
async function markDocument(page: Page) {
  await page.evaluate(() => Object.assign(window, { sameDocument: true }))
}

const sameDocument = (page: Page) => page.evaluate(() => 'sameDocument' in window)

const sidebar = (page: Page, name: string | RegExp) =>
  page.locator('#app-sidebar').getByRole('link', { name, exact: true })

// Kept routes stay in the document, hidden, so roles (which skip hidden elements) find the page.
const title = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name })

const card = (page: Page) => page.locator('main article').filter({ visible: true }).first()

const communityRows = (page: Page) =>
  page.getByRole('region', { name: 'Communities' }).getByRole('listitem')

async function openProfile(page: Page) {
  await page.getByRole('button', { name: 'Open account menu' }).click()
  await page.getByRole('link', { name: /View profile/ }).click()
}

test('a page opened a second time asks for nothing', async ({ signedIn: page }) => {
  const requests = pageRequests(page)
  const actions = actionRequests(page)
  await expect(card(page)).toBeVisible()
  await markDocument(page)
  const postTitle = (await card(page).locator('h2').innerText()).trim()

  const visits: Array<[string, () => Promise<void>]> = [
    [
      'community',
      async () => {
        await sidebar(page, 'r/pics').click()
        await expect(title(page, /r\/pics/)).toBeVisible()
        await expect(card(page)).toBeVisible()
      },
    ],
    [
      'Home',
      async () => {
        await sidebar(page, 'Home').click()
        await expect(title(page, 'Home')).toBeVisible()
        await expect(card(page)).toBeVisible()
      },
    ],
    [
      'post',
      async () => {
        await page.getByRole('link', { name: postTitle, exact: true }).first().click()
        await expect(
          page.locator('#comments article').filter({ visible: true }).first(),
        ).toBeVisible()
      },
    ],
    [
      'profile',
      async () => {
        await openProfile(page)
        await expect(page).toHaveURL(/\/user\/fixture_user$/)
        await expect(title(page, /fixture_user/)).toBeVisible()
        await expect(card(page)).toBeVisible()
      },
    ],
    [
      'Saved',
      async () => {
        await sidebar(page, 'Saved').click()
        await expect(title(page, 'Saved')).toBeVisible()
        await expect(card(page)).toBeVisible()
      },
    ],
    [
      'Communities',
      async () => {
        await sidebar(page, 'Manage communities').click()
        await expect(title(page, 'Subscriptions')).toBeVisible()
        await expect(communityRows(page).filter({ hasText: 'r/pics' })).toBeVisible()
      },
    ],
    [
      'Custom feeds',
      async () => {
        await sidebar(page, 'Manage custom feeds').click()
        await expect(title(page, 'Custom feeds')).toBeVisible()
        await expect(page.getByRole('heading', { name: 'New custom feed' })).toBeVisible()
      },
    ],
  ]

  for (const [, visit] of visits) await visit()
  // The count sees the app's requests.
  expect(requests.length).toBeGreaterThan(0)

  const sent = actions.length
  for (const [name, visit] of visits) {
    const before = requests.length
    await visit()
    expect(requests.slice(before), name).toEqual([])
    // With a post opened since Home was drawn, Home reads its recent posts box.
    if (name === 'Home')
      await expect(page.getByRole('complementary', { name: 'Recent posts' })).toBeVisible()
  }
  // Home drawn again shows the box it has.
  for (const [, visit] of visits) await visit()
  expect(actions.slice(sent)).toEqual(['/home'])
  expect(await sameDocument(page)).toBe(true)
})

test('a vote and a save still show after leaving and coming back', async ({
  signedIn: page,
  mock,
}) => {
  const saved = (name: string) => page.getByRole('heading', { level: 2, name, exact: true })
  const post = page.locator('main article').filter({ visible: true }).nth(1)
  await expect(post).toBeVisible()
  const name = (await post.locator('h2').innerText()).trim()
  // Saved is visited first, so a kept copy without the post is there to go stale.
  await sidebar(page, 'Saved').click()
  await expect(title(page, 'Saved')).toBeVisible()
  await expect(card(page)).toBeVisible()
  await expect(saved(name)).toHaveCount(0)

  await sidebar(page, 'Home').click()
  await expect(title(page, 'Home')).toBeVisible()
  const upvote = post.getByRole('button', { name: /^Upvote post/ })
  await upvote.click()
  await post.getByRole('button', { name: /^Save/ }).click()
  await expect.poll(async () => Object.values((await mock.state()).votes)).toContain(1)
  await expect.poll(async () => (await mock.state()).saved.length).toBeGreaterThan(0)
  await expect(page.getByRole('status').getByText('Saved', { exact: true })).toBeVisible()

  await sidebar(page, 'Saved').click()
  // Home's post has the same heading, so wait until Home is gone.
  await expect(title(page, 'Saved')).toBeVisible()
  await expect(saved(name)).toBeVisible()

  await sidebar(page, 'Home').click()
  await expect(title(page, 'Home')).toBeVisible()
  await expect(upvote).toHaveAttribute('aria-pressed', 'true')
  const save = post.getByRole('button', { name: /^Save/ })
  await expect(save).toHaveAccessibleName('Saved')

  await save.click()
  await expect(page.getByRole('status').getByText('Removed from saved')).toBeVisible()
  await sidebar(page, 'Saved').click()
  await expect(title(page, 'Saved')).toBeVisible()
  await expect(saved(name)).toHaveCount(0)
})

test('a post unsaved in the post opened over Saved is gone from the list on return', async ({
  signedIn: page,
  mock,
}) => {
  const post = card(page)
  await expect(post).toBeVisible()
  const name = (await post.locator('h2').innerText()).trim()
  const fullname = (await page
    .locator('main li[data-fullname]')
    .first()
    .getAttribute('data-fullname'))!
  await post.getByRole('button', { name: /^Save/ }).click()
  await expect.poll(async () => (await mock.state()).saved).toContain(fullname)

  const saved = page.getByRole('heading', { level: 2, name, exact: true })
  await sidebar(page, 'Saved').click()
  await expect(title(page, 'Saved')).toBeVisible()
  await expect(saved).toBeVisible()
  await card(page).locator('h2 a').click()
  await expect(page).toHaveURL(/\/comments\//)

  const opened = page.locator('[data-post-stack] article').first()
  await opened.getByRole('button', { name: /^Save/ }).click()
  // The mock lists an unsaved post with a minus before its name.
  await expect.poll(async () => (await mock.state()).saved).toContain(`-${fullname}`)
  await expect(page.getByRole('status').getByText('Removed from saved')).toBeVisible()

  await page.goBack()
  await expect(page).toHaveURL(/\/saved$/)
  await expect(title(page, 'Saved')).toBeVisible()
  await expect(saved).toHaveCount(0)
})

test('a post unsaved on one tab of Saved is gone from a tab visited before', async ({
  signedIn: page,
  mock,
}) => {
  const post = card(page)
  await expect(post).toBeVisible()
  const name = (await post.locator('h2').innerText()).trim()
  const fullname = (await page
    .locator('main li[data-fullname]')
    .first()
    .getAttribute('data-fullname'))!
  await post.getByRole('button', { name: /^Save/ }).click()
  await expect.poll(async () => (await mock.state()).saved).toContain(fullname)

  const saved = page.getByRole('heading', { level: 2, name, exact: true })
  const tab = (label: string) =>
    page.getByRole('navigation', { name: 'Saved item types' }).getByRole('link', { name: label })
  const open = async (label: string) => {
    await tab(label).click()
    await expect(tab(label)).toHaveAttribute('aria-current', 'page')
  }
  await sidebar(page, 'Saved').click()
  await expect(title(page, 'Saved')).toBeVisible()
  await expect(saved).toBeVisible()
  await open('Posts')
  await expect(saved).toBeVisible()
  await open('All')

  const row = page.locator('main article').filter({ has: saved })
  await row.getByRole('button', { name: /^Save/ }).click()
  // The mock lists an unsaved post with a minus before its name.
  await expect.poll(async () => (await mock.state()).saved).toContain(`-${fullname}`)
  await expect(page.getByRole('status').getByText('Removed from saved')).toBeVisible()

  await open('Posts')
  await expect(saved).toHaveCount(0)
})

test('a join shows on the next visit to Communities', async ({ signedIn: page }) => {
  await sidebar(page, 'Manage communities').click()
  await expect(title(page, 'Subscriptions')).toBeVisible()
  await expect(communityRows(page).filter({ hasText: 'r/pics' })).toBeVisible()
  const count = await communityRows(page).count()

  const field = page.getByRole('banner').getByRole('combobox', { name: 'Search Reddit' })
  await field.fill('fern')
  await field.press('Enter')
  const tab = page
    .getByRole('navigation', { name: 'Search types' })
    .getByRole('link', { name: 'Communities' })
  await tab.click()
  // The All tab lists communities twice, so wait until it is gone.
  await expect(page).toHaveURL(/\/search\?q=fern&tab=communities$/)
  await expect(tab).toHaveAttribute('aria-current', 'page')
  const rows = page.locator('main ul[role="list"] > li').filter({ visible: true })
  const joinable = rows.filter({ has: page.getByRole('button', { name: 'Join', exact: true }) })
  const community = (
    await joinable.first().getByRole('link', { name: /^r\// }).first().innerText()
  ).trim()
  const row = rows.filter({ has: page.getByRole('link', { name: community, exact: true }) })
  await row.getByRole('button', { name: 'Join', exact: true }).click()
  // The sidebar is drawn again once Reddit accepts.
  await expect(sidebar(page, community)).toBeVisible()

  await sidebar(page, 'Manage communities').click()
  await expect(title(page, 'Subscriptions')).toBeVisible()
  await expect(communityRows(page)).toHaveCount(count + 1)
  await expect(communityRows(page).filter({ hasText: community })).toBeVisible()
})

test('a header search stays in the app, and Back shows the search before', async ({
  signedIn: page,
}) => {
  const requests = pageRequests(page)
  await expect(card(page)).toBeVisible()
  await markDocument(page)
  const field = page.getByRole('banner').getByRole('combobox', { name: 'Search Reddit' })
  const found = page.getByRole('link', { name: 'Game Thread: Pics @ Memes' }).first()

  await field.fill('cats')
  await field.press('Enter')
  await expect(page).toHaveURL(/\/search\?q=cats$/)
  await expect(found).toBeVisible()
  await expect(field).toHaveAttribute('aria-expanded', 'false')
  expect(await sameDocument(page)).toBe(true)

  const before = requests.length
  await sidebar(page, 'Home').click()
  await expect(title(page, 'Home')).toBeVisible()
  await expect(card(page)).toBeVisible()
  expect(requests.slice(before)).toEqual([])

  await field.fill('dogs')
  await field.press('Enter')
  await expect(page).toHaveURL(/\/search\?q=dogs$/)
  await expect(found).toBeVisible()
  // The mock answers `paged` with the front page's posts instead of the two game threads.
  await field.fill('paged')
  await field.press('Enter')
  await expect(page).toHaveURL(/\/search\?q=paged$/)
  await expect(page.locator('main li:has(h3)').filter({ visible: true }).first()).toBeVisible()
  await expect(found).toBeHidden()

  await page.goBack()
  await expect(page).toHaveURL(/\/search\?q=dogs$/)
  await expect(field).toHaveValue('dogs')
  await expect(found).toBeVisible()
  expect(await sameDocument(page)).toBe(true)
})

test('the Communities filter stays in the app, and Back shows the filter before', async ({
  signedIn: page,
}) => {
  await sidebar(page, 'Manage communities').click()
  await expect(title(page, 'Subscriptions')).toBeVisible()
  await markDocument(page)
  const filter = page.getByRole('searchbox', { name: 'Filter communities' })
  const rows = communityRows(page)

  await filter.fill('garden')
  await filter.press('Enter')
  await expect(page).toHaveURL(/\/subreddits\?q=garden$/)
  await expect(rows).toHaveCount(1)
  await filter.fill('pics')
  await filter.press('Enter')
  await expect(page).toHaveURL(/\/subreddits\?q=pics$/)
  await expect(rows.getByRole('link', { name: /^r\/pics/ })).toBeVisible()

  await page.goBack()
  await expect(page).toHaveURL(/\/subreddits\?q=garden$/)
  await expect(filter).toHaveValue('garden')
  await expect(rows).toHaveCount(1)
  await expect(rows.getByRole('link', { name: /^r\/gardening/ })).toBeVisible()
  expect(await sameDocument(page)).toBe(true)
})

test('a page that showed an error asks again on the next visit', async ({
  signedIn: page,
  mock,
}) => {
  const requests = pageRequests(page)
  await expect(card(page)).toBeVisible()
  await mock.control({ failRead: '/saved' })
  await sidebar(page, 'Saved').click()
  const failure = page.getByText("Couldn't load your saved items")
  await expect(failure).toBeVisible()

  await mock.control({})
  await sidebar(page, 'Home').click()
  await expect(title(page, 'Home')).toBeVisible()
  const before = requests.length
  await sidebar(page, 'Saved').click()
  // Home's card is still on screen until Saved shows.
  await expect(title(page, 'Saved')).toBeVisible()
  await expect(card(page)).toBeVisible()
  await expect(failure).toBeHidden()
  await expect.poll(() => requests.slice(before)).toContain('/saved')
})
