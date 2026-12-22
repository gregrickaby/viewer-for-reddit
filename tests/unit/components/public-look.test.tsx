import { readdirSync, readFileSync } from 'node:fs'
import { Window } from 'happy-dom'
import { describe, expect, it } from 'vitest'

import { FEATURES, SAMPLE_POSTS } from '@/lib/site'
import { renderServer } from '@/tests/helpers/render-server'

const { default: LandingPage } = await import('@/app/(public)/page')
const { default: AboutPage } = await import('@/app/(public)/about/page')
const { default: DonatePage } = await import('@/app/(public)/donate/page')

const parse = (html: string) => new new Window().DOMParser().parseFromString(html, 'text/html')

const landing = async () =>
  parse(
    await renderServer(
      <LandingPage params={Promise.resolve({})} searchParams={Promise.resolve({})} />,
    ),
  )

/** The text of each card heading that has a hidden icon before it. */
function iconed(page: ReturnType<typeof parse>) {
  return [...page.querySelectorAll('li > span > svg[aria-hidden="true"]')].map(
    (icon) => icon.parentElement!.nextElementSibling?.textContent,
  )
}

describe('the look of the signed-out pages', () => {
  it('frames the sample posts in a hidden sketch of the app, with a search bar and sorts', async () => {
    const page = await landing()
    const link = [...page.querySelectorAll('a[aria-label="Sign in with Reddit"]')].at(-1)!
    const sketch = link.parentElement!.querySelector(':scope > span[aria-hidden="true"]')
    expect(sketch?.textContent).toContain('Search Reddit')
    for (const sort of ['Best', 'Hot', 'New', 'Top', 'Rising'])
      expect(sketch?.textContent).toContain(sort)
    expect(sketch?.querySelector('a, button, input')).toBeNull()
    expect(link.parentElement!.querySelectorAll(':scope > div[aria-hidden]')).toHaveLength(
      SAMPLE_POSTS.length,
    )
  })

  it('shows the Snoo mark beside the name in the header', async () => {
    const home = (await landing()).querySelector('header a[aria-label="Reddit Viewer home"]')
    expect(home?.querySelector('img')?.getAttribute('alt')).toBe('')
    expect(home?.textContent).toBe('Reddit Viewer')
  })

  it('gives every reason to sign in its own icon', async () => {
    expect(iconed(await landing())).toEqual(FEATURES.map((feature) => feature.title))
  })

  it.each([
    ['About', AboutPage, 'About', 6],
    ['Donate', DonatePage, 'Support the project', 8],
  ] as const)('opens %s under a pill, with icons on its cards', async (_, Page, pill, icons) => {
    const page = parse(await renderServer(<Page />))
    expect(page.querySelector('h1')?.previousElementSibling?.textContent).toBe(pill)
    expect(iconed(page)).toHaveLength(icons)
  })

  it('loads Reddit Sans for the signed-out shell alone', () => {
    const loaders = readdirSync('.', { recursive: true, encoding: 'utf8' })
      .filter(
        (file) =>
          /^(app|components|lib)\/.*\.tsx?$/.test(file) && !file.includes('__screenshots__'),
      )
      .filter((file) => readFileSync(file, 'utf8').includes('Reddit_Sans'))
    expect(loaders).toEqual(['components/site/public-font.ts'])
    const users = readdirSync('components/site')
      .filter((file) => file.endsWith('.tsx'))
      .filter((file) => readFileSync(`components/site/${file}`, 'utf8').includes('./public-font'))
    expect(users).toEqual(['site-shell.tsx'])
  })
})
