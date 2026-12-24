import { expect, test } from './fixtures'

const POST = '/r/pics/comments/e2eshared/shared_post'
const SIGN_IN_ADDRESS = /\/\?next=%2Fr%2Fpics%2Fcomments%2Fe2eshared%2Fshared_post$/

const BUTTONS = [
  ['top', 'first'],
  ['lower', 'last'],
] as const

for (const [place, pick] of BUTTONS) {
  test(`the ${place} button on a shared link lands on the post`, async ({ page, mock }) => {
    void mock
    await page.goto(POST)
    await expect(page).toHaveURL(SIGN_IN_ADDRESS)
    await page.getByRole('button', { name: 'Sign in with Reddit' })[pick]().click()
    await page.waitForURL(`**${POST}`)
    await expect(
      page.getByRole('heading', { level: 1, name: 'A post worth sharing' }),
    ).toBeVisible()
  })
}

test('the lower button on the landing page lands on Home', async ({ page, mock }) => {
  void mock
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign in with Reddit' }).last().click()
  await expect(page).toHaveURL(/\/home$/)
})

test('without JavaScript, the lower button on a shared link lands on the post @nojs', async ({
  page,
  mock,
}) => {
  void mock
  await page.goto(POST)
  await expect(page).toHaveURL(SIGN_IN_ADDRESS)
  await page.getByRole('button', { name: 'Sign in with Reddit' }).last().click()
  await expect(page).toHaveURL(new RegExp(`${POST}$`))
})
