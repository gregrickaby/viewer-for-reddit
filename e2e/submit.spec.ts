import { expect, test } from './fixtures'

/* A new post: from the header's Create link to the post itself, against the mock Reddit. */

test('Create opens the community form, keeps a refused title, then opens the new post', async ({
  signedIn: page,
  mock,
}) => {
  await page.goto('/r/pics')
  await page.getByRole('link', { name: 'Create post' }).click()
  await expect(page).toHaveURL(/\/r\/pics\/submit$/)
  const form = page.getByRole('form', { name: 'Create post' })
  const title = form.getByRole('textbox', { name: /^Title/ })

  await title.fill('Please refuse this')
  await form.getByRole('button', { name: 'Post' }).click()
  await expect(form.getByText('That title is not allowed.')).toBeVisible()
  await expect(title).toHaveValue('Please refuse this')

  await title.fill('Morning fog')
  await form.getByRole('button', { name: 'Post' }).dblclick()
  await expect(page).toHaveURL(/\/r\/pics\/comments\/post1/)
  await expect(page.getByRole('heading', { name: 'Morning fog' })).toBeVisible()
  const writes = (await mock.state()).writes.filter((write) => write.path === '/api/submit')
  expect(writes).toHaveLength(2)
})

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)
const file = (name: string) => ({ name, mimeType: 'image/png', buffer: PNG })

test('posts one image, and says it is being processed', async ({ signedIn: page, mock }) => {
  await page.goto('/r/pics/submit')
  const form = page.getByRole('form', { name: 'Create post' })
  await form.getByRole('tab', { name: 'Images & Video' }).click()
  await form.getByRole('textbox', { name: /^Title/ }).fill('A picture')
  await form.locator('input[type="file"]').setInputFiles([file('one.png')])
  await expect(form.getByText('one.png uploaded.')).toBeAttached()
  await form.getByRole('button', { name: 'Post' }).click()
  await expect(page.getByRole('heading', { name: 'Your post is being processed' })).toBeVisible()
  const submitted = (await mock.state()).writes.find((write) => write.path === '/api/submit')
  expect(submitted?.form).toMatchObject({ kind: 'image', title: 'A picture' })
})

test('posts a gallery in the order shown, with its captions', async ({ signedIn: page, mock }) => {
  await page.goto('/r/pics/submit')
  const form = page.getByRole('form', { name: 'Create post' })
  await form.getByRole('tab', { name: 'Images & Video' }).click()
  await form.getByRole('textbox', { name: /^Title/ }).fill('Two pictures')
  await form.locator('input[type="file"]').setInputFiles([file('one.png'), file('two.png')])
  await form.getByRole('textbox', { name: 'Caption for image 1' }).fill('First')
  await form.getByRole('button', { name: 'Move one.png down' }).click()
  await expect(form.getByRole('progressbar')).toHaveCount(0)
  await form.getByRole('button', { name: 'Post' }).click()
  await expect(page).toHaveURL(/\/r\/pics\/comments\//)
  const gallery = (await mock.state()).writes.find(
    (write) => write.path === '/api/submit_gallery_post.json',
  )
  expect(gallery?.form).toMatchObject({ items: [{ caption: '' }, { caption: 'First' }] })
})

test('says a new gallery is processing, then shows its pictures', async ({ signedIn: page }) => {
  await page.goto('/r/pics/submit')
  const form = page.getByRole('form', { name: 'Create post' })
  await form.getByRole('tab', { name: 'Images & Video' }).click()
  await form.getByRole('textbox', { name: /^Title/ }).fill('Still processing')
  await form.locator('input[type="file"]').setInputFiles([file('one.png'), file('two.png')])
  await expect(form.getByRole('progressbar')).toHaveCount(0)
  await form.getByRole('button', { name: 'Post' }).click()
  const post = page.getByRole('article', { name: 'Still processing' })
  await expect(post.getByText('Reddit is processing the pictures.')).toBeVisible()
  await expect(post.getByRole('link', { name: /reddit\.com\/gallery/ })).toBeHidden()
  await expect(post.getByRole('link', { name: /image 1 of 2/ })).toBeVisible({ timeout: 20_000 })
  await expect(post.getByText('Reddit is processing the pictures.')).toHaveCount(0)
})

test('says a new video is processing, then shows its player', async ({ signedIn: page, mock }) => {
  await mock.control({ freshVideo: true })
  await page.goto('/r/pics/comments/e2efresh')
  const post = page.getByRole('article', { name: 'A new video' })
  await expect(post.getByText('Reddit is processing the video.')).toBeVisible()
  await expect(post.getByRole('link', { name: /v\.redd\.it/ })).toBeHidden()
  await expect(post.locator('video')).toBeAttached({ timeout: 20_000 })
  await expect(post.getByText('Reddit is processing the video.')).toHaveCount(0)
})

test('requires flair where the community does', async ({ signedIn: page, mock }) => {
  await page.goto('/r/flairfern/submit')
  const form = page.getByRole('form', { name: 'Create post' })
  await form.getByRole('textbox', { name: /^Title/ }).fill('With flair')
  await form.getByRole('button', { name: 'Post' }).click()
  await expect(form.getByText('This community requires post flair. Pick one.')).toBeVisible()
  await form.getByRole('button', { name: 'Add flair (required)' }).click()
  await page.getByRole('radio', { name: 'News' }).check()
  await page.getByRole('button', { name: 'Done' }).click()
  await form.getByRole('button', { name: 'Post' }).click()
  await expect(page).toHaveURL(/\/r\/flairfern\/comments\//)
  const submitted = (await mock.state()).writes.find((write) => write.path === '/api/submit')
  expect(submitted?.form).toMatchObject({ flair_id: 'news-1' })
})

/*
 * The form waits for request data, so it streams in, and `app/styles/base.css` keeps it hidden
 * with scripts off. It is tried before hydration: inline scripts run, the app's script files
 * never arrive. The note that posting needs JavaScript is in the prerendered HTML.
 */
test('posting files needs script, and text still posts before hydration @prehydration', async ({
  signedIn: page,
  browser,
  baseURL,
}) => {
  const storageState = await page.context().storageState()
  const scriptless = await browser.newContext({ baseURL, javaScriptEnabled: false, storageState })
  const plain = await scriptless.newPage()
  await plain.goto('/r/pics/submit')
  await expect(plain.getByText('Posting needs JavaScript.')).toBeVisible()
  // r/pics has rules, whose heading must not bring the form out with them.
  const hidden = plain.locator('form[aria-label="Create post"]')
  await expect(hidden).toHaveCount(1)
  await expect(hidden).toBeHidden()
  await scriptless.close()

  // A deployment id adds a query to each script's address.
  await page.route(/\/_next\/static\/.*\.js(\?|$)/, (route) => route.abort())
  await page.goto('/r/pics/submit')
  await expect(page.getByRole('tab')).toHaveCount(0)
  await page.getByRole('textbox', { name: /^Title/ }).fill('No script')
  await page.getByRole('button', { name: 'Post' }).click()
  await expect(page).toHaveURL(/\/r\/pics\/comments\//)
})
