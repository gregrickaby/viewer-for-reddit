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
