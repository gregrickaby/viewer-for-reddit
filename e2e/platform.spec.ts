import { instant } from '@next/playwright'

import { expect, signIn, test } from './fixtures'

/*
 * Platform guarantees: sign-in without JavaScript,
 * the browser never talks to Reddit's API, the CSP holds, and navigation
 * paints the prefetched shell at once.
 */

/*
 * Without JavaScript (as amended): forms work before hydration, and
 * sign-in needs no scripts. Partial Prerendering sends Reddit data in hidden
 * segments that an inline script moves into place, so without it the
 * `scripting: none` rules in `app/styles/base.css` show them instead.
 */
test.describe('without JavaScript @nojs', () => {
  test('signing in needs no scripts and lands on the server-rendered shell @nojs', async ({
    page,
    mock,
  }) => {
    void mock
    await signIn(page)
    await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible()
    await expect(page.locator('#app-sidebar').getByRole('link', { name: 'Popular' })).toBeVisible()
    await expect(page.getByRole('search')).toBeVisible()
  })

  test('the top sign-in button on a shared link lands on the post, one of two shown @nojs', async ({
    page,
    mock,
  }) => {
    void mock
    const post = '/r/pics/comments/e2eshared/shared_post'
    await page.goto(post)
    const buttons = page.getByRole('button', { name: 'Sign in with Reddit' })
    await expect(buttons).toHaveCount(2)
    await buttons.first().click()
    await expect(page).toHaveURL(new RegExp(`${post}$`))
  })

  test('the post page shows the post and its comments, with no skeletons @nojs', async ({
    page,
    mock,
  }) => {
    void mock
    await signIn(page)
    await page.goto('/r/pics/comments/e2ereplies/replies_thread')
    await expect(page.getByRole('heading', { name: 'A thread with replies' })).toBeVisible()
    // The post is the first article, then its comments, which can stream in outside `#comments`.
    await expect(page.getByRole('article').nth(1)).toBeVisible()
    await expect(page.locator('[aria-busy="true"]').filter({ visible: true })).toHaveCount(0)
    await expect(page.locator('.skeleton').filter({ visible: true })).toHaveCount(0)
    await expect(page.getByText('Loading comments…').filter({ visible: true })).toHaveCount(0)
  })

  test('a heading in a description never puts the header under the posts @nojs', async ({
    page,
    mock,
  }) => {
    void mock
    await signIn(page)
    // Its details are slow in the mock, so the header's segment follows the posts'.
    await page.goto('/r/welcomefern')
    await expect(page.locator('header h2', { hasText: 'Welcome' })).toHaveCount(1)
    const post = page.getByRole('article').first()
    await expect(post).toBeVisible()
    const top = (await post.boundingBox())!.y
    for (const heading of await page.locator('h1').filter({ visible: true }).all()) {
      expect((await heading.boundingBox())!.y).toBeLessThan(top)
    }
  })

  test('an empty profile tab says it is empty @nojs', async ({ page, mock }) => {
    void mock
    await signIn(page)
    await page.goto('/user/emptyfern')
    await expect(page.getByRole('heading', { level: 2, name: 'Nothing here yet' })).toBeVisible()
  })

  test('a custom feed puts no header under its posts and shows no Share @nojs', async ({
    page,
    mock,
  }) => {
    // Signs in without opening Home, which would read and keep the list of custom feeds.
    const login = await page.request.get('/api/auth/login', { maxRedirects: 0 })
    const authorize = await page.request.get(login.headers().location!, { maxRedirects: 0 })
    await page.request.get(authorize.headers().location!, { maxRedirects: 0 })
    // Holds the list of custom feeds, which the header waits for, so it arrives after the posts.
    await mock.control({ readDelayMs: 2000 })
    await page.goto('/m/one')
    // The header did arrive after the posts, so the check below has something to catch.
    await expect(page.locator('[id^="S:"]:has(article) ~ [id^="S:"] > header h1')).toHaveCount(1)
    const post = page.getByRole('article').first()
    await expect(post).toBeVisible()
    const share = page.getByRole('button', { name: 'Share', exact: true, includeHidden: true })
    await expect(share).not.toHaveCount(0)
    await expect(share.filter({ visible: true })).toHaveCount(0)
    const top = (await post.boundingBox())!.y
    for (const heading of await page.locator('h1').filter({ visible: true }).all()) {
      expect((await heading.boundingBox())!.y).toBeLessThan(top)
    }
  })

  test('a suspended profile says so, with no skeletons @nojs', async ({ page, mock }) => {
    void mock
    await signIn(page)
    await page.goto('/user/suspendedfern')
    await expect(page.getByText('This account has been suspended by Reddit.')).toBeVisible()
    await expect(page.locator('[aria-busy="true"]').filter({ visible: true })).toHaveCount(0)
    await expect(page.locator('.skeleton').filter({ visible: true })).toHaveCount(0)
  })
})

test.describe('a post page with JavaScript', () => {
  test('loading shows the skeletons before the post and its comments', async ({
    signedIn: page,
    mock,
  }) => {
    // Long enough for a slow runner to see the skeletons while the thread is still being read.
    await mock.control({ readDelayMs: 5000 })
    await page.goto('/r/pics/comments/e2ereplies/replies_thread', { waitUntil: 'commit' })
    await expect(page.locator('main [aria-busy="true"]')).toBeVisible()
    await expect(page.locator('#comments')).toHaveCount(0)
    await expect(page.locator('#comments article').first()).toBeVisible({ timeout: 20_000 })
    await mock.control({ readDelayMs: 0 })

    // The `scripting: none` rules must not show a segment React has yet to move.
    await page.evaluate(() => {
      document.body.insertAdjacentHTML(
        'beforeend',
        '<div hidden id="S:test"><div><article>leak</article></div></div>',
      )
    })
    await expect(page.getByText('leak', { exact: true })).toBeHidden()
  })
})

test.describe('network and security', () => {
  test('the browser only talks to the app; Reddit is reached by the server alone', async ({
    page,
    mock,
  }) => {
    void mock
    const requests: string[] = []
    page.on('request', (request) => requests.push(request.url()))
    await signIn(page)
    await page.locator('main article h2 a').first().click()
    await expect(page.locator('#comments article').first()).toBeVisible()

    const apiCalls = requests.filter(
      (url) => url.startsWith('http://localhost:4010') && !url.includes('/api/v1/authorize'),
    )
    expect(apiCalls).toEqual([])
    const redditHosts = requests.filter((url) => {
      const { hostname } = new URL(url)
      return hostname === 'reddit.com' || hostname.endsWith('.reddit.com')
    })
    expect(redditHosts).toEqual([])
    const appRequests = requests.filter((url) => url.startsWith('http://localhost:3100'))
    expect(appRequests.length).toBeGreaterThan(0)
  })

  test('pages load under the CSP without violations', async ({ page, mock }) => {
    void mock
    const violations: string[] = []
    page.on('console', (message) => {
      if (/Content Security Policy/i.test(message.text())) violations.push(message.text())
    })
    const response = await page.goto('/')
    expect(response?.headers()['content-security-policy']).toContain("frame-ancestors 'none'")
    expect(response?.headers()['x-content-type-options']).toBe('nosniff')
    await signIn(page)
    await page.locator('main article h2 a').first().click()
    await expect(page.locator('#comments article').first()).toBeVisible()
    await page.goto('/settings')
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()
    expect(violations).toEqual([])
  })
})

test.describe('instant navigation', () => {
  test('a feed link paints the prefetched shell before Reddit data arrives', async ({
    signedIn: page,
  }) => {
    const link = page.locator('#app-sidebar').getByRole('link', { name: 'Popular' })
    // Sign-in returns while /home is still streaming and the router is still prefetching
    // /r/popular. Let both finish, or the click can be answered by a full payload instead
    // of the prefetched shell, and there is no skeleton left to see.
    await expect(page.locator('main article').first()).toBeVisible()
    await link.hover()
    await page.waitForLoadState('networkidle')
    await instant(page, async () => {
      await link.click()
      await expect(page).toHaveURL(/\/r\/popular$/)
      // Chrome and skeletons are visible while the feed itself is held back.
      await expect(page.getByRole('banner')).toBeVisible()
      await expect(page.locator('[aria-busy="true"]').first()).toBeVisible()
    })
    await expect(page.locator('main article').first()).toBeVisible()
  })
})

test.describe('header', () => {
  for (const { width, name, menu } of [
    { width: 390, name: true, menu: false },
    { width: 800, name: false, menu: true },
    { width: 1280, name: true, menu: false },
  ]) {
    test(`at ${width}px the name is ${name ? 'shown' : 'hidden'} and the sidebar button is ${menu ? 'shown' : 'hidden'}`, async ({
      signedIn: page,
    }) => {
      await page.setViewportSize({ width, height: 800 })
      await expect(page.getByRole('button', { name: 'Open account menu' })).toBeVisible()
      const header = page.locator('header').first()
      // The search box keeps a usable width, even on a phone.
      const search = await page.getByRole('combobox', { name: 'Search Reddit' }).boundingBox()
      expect(search!.width).toBeGreaterThanOrEqual(150)
      const home = header.getByRole('link', { name: 'Reddit Viewer', exact: true })
      await (name ? expect(home).toBeVisible() : expect(home).toBeHidden())
      const button = header.getByRole('button', { name: 'Menu', exact: true })
      await (menu ? expect(button).toBeVisible() : expect(button).toBeHidden())
      if (process.env.HEADER_SHOTS)
        await header.screenshot({ path: `${process.env.HEADER_SHOTS}/header-${width}.png` })
    })
  }
})

test.describe('on a phone @webkit', () => {
  test('the Communities tab leads to Popular, which the sidebar would otherwise hold @webkit', async ({
    signedIn: page,
  }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await page.getByRole('link', { name: 'Communities', exact: true }).click()
    await page.waitForURL('**/subreddits')
    const more = page.getByRole('navigation', { name: 'More pages' })
    await expect(more).toBeVisible()
    await more.getByRole('link', { name: 'Popular', exact: true }).click()
    await expect(page).toHaveURL(/\/r\/popular$/)
  })
})
