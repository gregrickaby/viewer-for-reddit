import { expect, test } from './fixtures'
import { chooseCommentSort } from './thread'

const GAME = '/r/pics/comments/e2elive/game_thread'
/** One poll is 15 seconds, and a shared read can be up to 10 seconds old. */
const POLL = { timeout: 45_000 }

test.describe('a game thread', () => {
  test.setTimeout(120_000)

  test("opens on the thread's suggested sort and watches for new comments", async ({
    signedIn: page,
    mock,
  }) => {
    await page.goto(GAME)
    await page.getByRole('button', { name: 'Sort by New', exact: true }).click()
    const sorts = page.getByRole('dialog', { name: 'Sort by' })
    await expect(sorts.getByRole('link', { name: 'New', exact: true })).toHaveAttribute(
      'aria-current',
      'true',
    )
    await expect(sorts.getByRole('link', { name: 'Best', exact: true })).toHaveAttribute(
      'href',
      `${GAME}?sort=confidence`,
    )
    await page.keyboard.press('Escape')
    await expect(page.getByText('Watching for new comments')).toBeVisible()
    await expect(page.getByText('Score: 0-0')).toBeVisible()

    await mock.control({ addLiveComment: 'Goal for the home side', liveBody: 'Score: 1-0' })

    // The new comment and the edited scoreboard arrive without a reload or navigation.
    const stream = page.locator('#comments ol[class*=updates]')
    await expect(stream.getByText('Goal for the home side')).toBeVisible(POLL)
    await expect(page.getByText('Score: 1-0')).toBeVisible()
    await expect(page.getByText('Score: 0-0')).toBeHidden()
    await expect(stream.getByRole('link', { name: 'fan', exact: true })).toBeVisible()
  })

  test('pauses and resumes, and says what is paused', async ({ signedIn: page, mock }) => {
    // A fake clock jumps past the polling interval instead of waiting it out.
    await page.clock.install()
    await page.goto(GAME)
    await page.getByRole('button', { name: 'Pause' }).click()
    await expect(page.getByText('Not watching for new comments')).toBeVisible()

    const polls: string[] = []
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.headers()['next-action']) {
        polls.push(request.url())
      }
    })
    await mock.control({ addLiveComment: 'While paused' })
    await page.clock.fastForward(20_000)
    await expect(page.getByText('While paused')).toBeHidden()
    expect(polls).toEqual([])

    await page.getByRole('button', { name: 'Resume' }).click()
    await expect(page.getByText('Watching for new comments')).toBeVisible()
    // The server keeps a thread's newest comments for 10 real seconds, and the fake clock
    // does not move that. A poll right after Resume can still get the previous test's
    // snapshot, so each retry jumps the page past a polling interval and the retries
    // together outlast the server's 10 seconds.
    await expect(async () => {
      await page.clock.fastForward(120_000)
      await expect(page.locator('#comments').getByText('While paused')).toBeVisible({
        timeout: 2_000,
      })
    }).toPass({ timeout: 45_000, intervals: [1_000, 2_000, 3_000] })
  })

  test('does not watch when sorted by best', async ({ signedIn: page }) => {
    await page.goto(GAME)
    await chooseCommentSort(page, 'New', 'Best')
    await page.waitForURL(/sort=confidence$/)
    await expect(page.getByRole('button', { name: 'Sort by Best', exact: true })).toBeVisible()
    await expect(page.getByText('Watching for new comments')).toBeHidden()
  })
})

test.describe('a live thread', () => {
  test.setTimeout(120_000)

  test('shows updates and adds new ones as they are posted', async ({ signedIn: page, mock }) => {
    await mock.control({ addLiveUpdate: 'Polls have closed' })
    await page.goto('/live/e2elivethread1')
    await expect(page.getByRole('heading', { level: 1, name: 'Election Night' })).toBeVisible()
    await expect(page.getByText('Results as they come in')).toBeVisible()
    await expect(page.getByRole('status').filter({ hasText: 'Live' })).toBeVisible()
    await expect(page.getByText('· 12 viewers')).toBeVisible()
    await expect(page.getByText('Polls have closed')).toBeVisible()

    await mock.control({ addLiveUpdate: 'First results are in' })
    const updates = page.locator('ol[class*=updates] li')
    await expect(updates.first()).toContainText('First results are in', POLL)
    await expect(updates.nth(1)).toContainText('Polls have closed')
  })
})

test.describe('active threads', () => {
  test('lists busy recent threads from the sidebar, and leaves out old ones', async ({
    signedIn: page,
  }) => {
    await page.locator('#app-sidebar').getByRole('link', { name: 'Active threads' }).click()
    await page.waitForURL('**/active')
    await expect(page.getByRole('heading', { level: 1, name: 'Active threads' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Game Thread: Pics @ Memes' })).toBeVisible()
    await expect(page.getByText('Game Thread: Old')).toBeHidden()

    await page.getByRole('link', { name: 'Game Thread: Pics @ Memes' }).click()
    await page.waitForURL(`**${GAME}`)
    await expect(page.getByText('Watching for new comments')).toBeVisible()
  })
})
