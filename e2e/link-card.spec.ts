import type { APIRequestContext } from '@playwright/test'

import { expect, test } from './fixtures'

const POST = '/r/pics/comments/e2eshared/shared_post'
const NSFW_POST = '/r/pics/comments/e2enude/shared_post'
const TITLE = 'From the pics community on Reddit: A post worth sharing'
const HOME_TITLE = 'Reddit Viewer: Browse Reddit Without Ads'

/** The head of the first HTML a preview bot gets, which is all most of them read. */
async function headOf(request: APIRequestContext, path: string): Promise<string> {
  const response = await request.get(path)
  expect(response.status()).toBe(200)
  expect(new URL(response.url()).searchParams.get('next')).toBe(path)
  return (await response.text()).split('</head>')[0]!
}

/** The `content` of a meta tag. */
function meta(head: string, key: string): string | undefined {
  return new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`).exec(head)?.[1]
}

/** The path and query of the card picture a head names, to fetch from the server under test. */
function pictureOf(head: string): string {
  const { pathname, search } = new URL(meta(head, 'og:image')!)
  return `${pathname}${search}`
}

test.describe('a shared post in a preview bot', () => {
  test.use({ userAgent: 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)' })

  test('names the post and draws its card', async ({ request, mock }) => {
    void mock
    const head = await headOf(request, POST)
    expect(meta(head, 'og:title')).toBe(TITLE)
    expect(meta(head, 'robots')).toContain('noindex')
    expect(pictureOf(head)).toBe('/api/card/e2eshared')

    const picture = await request.get(pictureOf(head), { maxRedirects: 0 })
    expect(picture.status()).toBe(200)
    expect(picture.headers()['content-type']).toBe('image/png')
  })

  test('shows the general card for an NSFW post', async ({ request, mock }) => {
    void mock
    const head = await headOf(request, NSFW_POST)
    expect(meta(head, 'og:title')).toBe(HOME_TITLE)
    expect(meta(head, 'robots')).toContain('noindex')
    expect(pictureOf(head)).toBe('/social-share.png')
    expect(head).not.toContain('A post for adults')

    const picture = await request.get('/api/card/e2enude', { maxRedirects: 0 })
    expect(picture.status()).toBe(307)
    expect(picture.headers().location).toBe('/social-share.png')
  })
})

test('signing in from a shared link lands on the post', async ({ page, mock }) => {
  void mock
  await page.goto(POST)
  await expect(page).toHaveURL(/\/\?next=%2Fr%2Fpics%2Fcomments%2Fe2eshared%2Fshared_post$/)
  await page.getByRole('button', { name: 'Sign in with Reddit' }).first().click()
  await page.waitForURL(`**${POST}`)
  await expect(page.getByRole('heading', { level: 1, name: 'A post worth sharing' })).toBeVisible()
})
