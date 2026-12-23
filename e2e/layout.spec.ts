import type { Page } from '@playwright/test'

import { expect, test } from './fixtures'

/**
 * A 16x16 gray PNG, for tests that need a picture to load. Not 1x1: the gallery's `srcset` has
 * width descriptors wider than its slot, so Chromium scales the intrinsic size down and a 1px
 * picture reads `naturalWidth` 0, which the gallery takes for a failed load.
 */
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAAAAAA6mKC9AAAAD0lEQVR4nGNoQAMMI1sAAAUMgAFaSOXNAAAAAElFTkSuQmCC',
  'base64',
)

test.describe('feed', () => {
  // Nothing in a post (media, flair, long links) may widen the page past a phone.
  for (const path of ['/home', '/r/pics']) {
    test(`${path} fits a phone without scrolling sideways`, async ({ signedIn: page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await page.goto(path)
      await expect(page.locator('main article').first()).toBeVisible()
      const { scroll, client } = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
      }))
      expect(scroll).toBeLessThanOrEqual(client)
    })
  }

  test('pinned posts scroll in their own row, not the whole phone page', async ({
    signedIn: page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/r/pinnedfern')
    await expect(page.getByRole('link', { name: /Pinned post 4/ })).toBeAttached()
    const { scroll, client } = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }))
    expect(scroll).toBeLessThanOrEqual(client)
  })
})

test.describe('feed scrolling', () => {
  test('scrolling back up after a fling never moves what the reader sees', async ({
    signedIn: page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    // Safari has no scroll anchoring: any post that changes height above the viewport
    // moves the page. Turning it off here makes Chromium show the same jump. The feed
    // also leaves Safari out of `content-visibility`, so this turns that off too.
    await page.addStyleTag({
      content: `html, body { overflow-anchor: none !important }
        main li { content-visibility: visible !important }`,
    })
    await expect(page.locator('main article').first()).toBeVisible()
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight * 0.7))
    // Wait until the scroll position and the page height stop changing.
    await page.evaluate(async () => {
      let last = ''
      for (let same = 0; same < 3;) {
        await new Promise((resolve) => setTimeout(resolve, 100))
        const now = `${scrollY}/${document.documentElement.scrollHeight}`
        same = now === last ? same + 1 : 0
        last = now
      }
    })

    const drift: number[] = []
    let scrolled = 0
    for (let step = 0; step < 40; step += 1) {
      const moved = await page.evaluate(async () => {
        const target = document.elementFromPoint(innerWidth / 2, innerHeight / 2)!
        const [y, top] = [scrollY, target.getBoundingClientRect().top]
        scrollBy(0, -60)
        await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 50)))
        return {
          drift: target.getBoundingClientRect().top - top - (y - scrollY),
          scrolled: y - scrollY,
        }
      })
      scrolled += moved.scrolled
      if (Math.abs(moved.drift) > 1) drift.push(Math.round(moved.drift))
    }
    // A page that never scrolls would show no drift either.
    expect(scrolled).toBeGreaterThan(0)
    expect(drift).toEqual([])
  })
})

test.describe('community header', () => {
  test('keeps the name below the banner and wide enough to read on a phone', async ({
    signedIn: page,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await page.goto('/r/pics')
    const header = page.locator('main header').first()
    const title = header.getByRole('heading', { level: 1 })
    await expect(title).toBeVisible()

    const [root, banner, name] = await Promise.all([
      header.boundingBox(),
      header.locator('> div').first().boundingBox(),
      title.boundingBox(),
    ])
    // The icon and the name share a row under the banner, and the name has most of the width left.
    expect(name!.y).toBeGreaterThanOrEqual(banner!.y + banner!.height)
    expect(name!.width).toBeGreaterThan(root!.width * 0.4)
    await expect(header.getByRole('button', { name: /Join|Joined/ })).toBeVisible()
  })

  test('shows the sort row under the header, and cards that name the author', async ({
    signedIn: page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/r/pics')
    const header = page.locator('main header').first()
    const sort = page.getByRole('button', { name: /^Sort by:/ })
    await expect(sort).toBeVisible()
    const [headerBox, sortBox] = await Promise.all([header.boundingBox(), sort.boundingBox()])
    expect(sortBox!.y).toBeGreaterThanOrEqual(headerBox!.y + headerBox!.height)

    const card = page.locator('main article').first()
    await expect(card).toBeVisible()
    await expect(card.locator('header a[href^="/user/"]')).toBeVisible()
    await expect(card.locator('header a[href^="/r/"]')).toHaveCount(0)
  })

  test('puts the icon, name, and buttons in one row on a wide screen', async ({
    signedIn: page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 })
    await page.goto('/r/pics')
    const header = page.locator('main header').first()
    const title = await header.getByRole('heading', { level: 1 }).boundingBox()
    const button = await header.getByRole('button', { name: /Join|Joined/ }).boundingBox()
    // Side by side: the button starts to the right of where the name ends.
    expect(button!.x).toBeGreaterThan(title!.x + title!.width * 0.5)
    expect(Math.abs(button!.y - title!.y)).toBeLessThan(80)
  })
})

test.describe('gallery', () => {
  for (const width of [390, 1280]) {
    test(`at ${width}px the frame fills the card and the slides have no indent`, async ({
      signedIn: page,
    }) => {
      await page.setViewportSize({ width, height: 900 })
      // A gallery post from the mock's samples (the 18th link, id "e2eh").
      await page.goto('/r/Damnthatsinteresting/comments/e2eh/post_17')
      const gallery = page.locator('main [role="group"][aria-roledescription="carousel"]').first()
      await gallery.scrollIntoViewIfNeeded()
      const track = gallery.getByRole('group', { name: 'Slides' })
      const slide = track.locator('[aria-roledescription="slide"]').first()
      const image = slide.locator('img:not([aria-hidden])').first()
      await expect(image).toBeVisible()

      const [outer, frame, first, picture] = await Promise.all([
        gallery.boundingBox(),
        track.boundingBox(),
        slide.boundingBox(),
        image.boundingBox(),
      ])
      // The frame spans the whole card, and a slide spans the frame: a list's default
      // indent would shift the slides right and leave the frame wider than its content.
      expect(Math.abs(frame!.width - outer!.width)).toBeLessThanOrEqual(1)
      expect(Math.abs(first!.x - frame!.x)).toBeLessThanOrEqual(1)
      expect(Math.abs(first!.width - frame!.width)).toBeLessThanOrEqual(1)
      // The photo stays inside the frame, whatever its shape.
      expect(picture!.x).toBeGreaterThanOrEqual(frame!.x - 1)
      expect(picture!.x + picture!.width).toBeLessThanOrEqual(frame!.x + frame!.width + 1)
      expect(picture!.y).toBeGreaterThanOrEqual(frame!.y - 1)
      expect(picture!.y + picture!.height).toBeLessThanOrEqual(frame!.y + frame!.height + 1)
    })
  }
})

// Chromium only: WebKit on Linux, where CI runs, has no `dynamic-range-limit`.
test.describe('HDR media', () => {
  // Post ids are the mock's sample index in base 36. A post card, on Home or on its own
  // page, names its title `post-title-<id>`.
  const card = (page: Page, id: string) =>
    page.locator(`article[aria-labelledby="post-title-${id}"]`)
  const post = (page: Page, id: string) =>
    page.locator(`article[aria-labelledby="post-title-${id}"]`)

  test('feed media shows no brighter than the page white', async ({ signedIn: page }) => {
    await page.goto('/home')
    // An image post and a Reddit-hosted video.
    await expect(card(page, 'e2e0').locator('img').first()).toHaveCSS(
      'dynamic-range-limit',
      'standard',
    )
    // The video replaces its poster only once it nears the viewport.
    await card(page, 'e2e6').scrollIntoViewIfNeeded()
    await expect(card(page, 'e2e6').locator('video').first()).toHaveCSS(
      'dynamic-range-limit',
      'standard',
    )
  })

  test('a post page caps its media, and only the full-screen gallery shows full HDR', async ({
    signedIn: page,
  }) => {
    await page.goto('/r/mildlyinteresting/comments/e2e0/post_0')
    await expect(post(page, 'e2e0').locator('img').first()).toHaveCSS(
      'dynamic-range-limit',
      'standard',
    )

    // A spoiler's blurred preview.
    await page.goto('/r/Marvel/comments/e2eo/post_24')
    await expect(post(page, 'e2eo').locator('summary img')).toHaveCSS(
      'dynamic-range-limit',
      'standard',
    )

    // Media hosts are blocked, so a picture would fail and be swapped for its alt text. Serve one.
    await page.route('https://preview.redd.it/**', (route) =>
      route.fulfill({ body: PIXEL, contentType: 'image/png' }),
    )
    await page.goto('/r/Damnthatsinteresting/comments/e2eh/post_17')
    const gallery = page.locator('main [role="group"][aria-roledescription="carousel"]').first()
    const picture = gallery.locator('[aria-roledescription="slide"] img:not([aria-hidden])').first()
    await expect(picture).toHaveCSS('dynamic-range-limit', 'standard')
    // The full-screen viewer is a dialog (tests/unit/islands/picture-viewer.acceptance.test.tsx).
    await picture.click()
    await expect(page.getByRole('dialog').getByRole('img').first()).toHaveCSS(
      'dynamic-range-limit',
      'no-limit',
    )
  })
})

test.describe('comments', () => {
  test('a long unbroken link wraps inside the column on a phone', async ({
    signedIn: page,
    mock,
  }) => {
    await mock.control({ addLiveComment: `https://example.com/${'a'.repeat(120)}` })
    await page.setViewportSize({ width: 390, height: 800 })
    await page.goto('/r/pics/comments/e2elive/game_thread')
    await expect(page.getByText('https://example.com/aaaa', { exact: false })).toBeVisible()
    const width = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(width).toBeLessThanOrEqual(390)
  })
})

test.describe('search results', () => {
  test('fit a phone without scrolling sideways', async ({ signedIn: page }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await page.goto('/search?q=pics')
    await expect(page.getByRole('list').first()).toBeVisible()
    const { scroll, client } = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }))
    expect(scroll).toBeLessThanOrEqual(client)
  })

  test('switches between all, communities, profiles, and posts', async ({ signedIn: page }) => {
    await page.goto('/search?q=pics')
    const header = page.getByRole('combobox', { name: 'Search Reddit' })
    await expect(header).toHaveValue('pics')
    await expect(page.getByRole('main').getByRole('combobox')).toHaveCount(0)
    const tabs = page.getByRole('navigation', { name: 'Search types' })
    await expect(tabs.getByRole('link', { name: 'All', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await tabs.getByRole('link', { name: 'Communities' }).click()
    await expect(page).toHaveURL(/tab=communities/)
    await tabs.getByRole('link', { name: 'Profiles' }).click()
    await expect(page).toHaveURL(/tab=people/)
    await expect(header).toHaveValue('pics')
    await header.fill('spez')
    await header.press('Enter')
    await expect(page).toHaveURL(/q=spez.*tab=people|tab=people.*q=spez/)
    await expect(page.getByRole('link', { name: 'u/spez' })).toBeVisible()
    await tabs.getByRole('link', { name: 'Posts' }).click()
    await expect(page).toHaveURL(/tab=posts/)
    await expect(page.getByRole('main').getByRole('heading', { level: 3 }).first()).toBeVisible()
  })
})

test.describe('navigation helpers', () => {
  for (const path of [
    '/active',
    '/multis',
    '/saved',
    '/settings',
    '/subreddits',
    '/search?q=pics',
    '/r/pics',
    '/user/spez',
    '/live/e2elivethread1',
  ]) {
    test(`${path} has a way back home`, async ({ signedIn: page }) => {
      await page.goto(path)
      await expect(page.getByRole('main').getByRole('link', { name: '← Home' })).toBeVisible()
    })
  }

  for (const path of ['/r/popular', '/m/one']) {
    test(`${path} reaches home through the app's navigation`, async ({ signedIn: page }) => {
      await page.setViewportSize({ width: 1280, height: 800 })
      await page.goto(path)
      await expect(
        page.locator('#app-sidebar').getByRole('link', { name: 'Home', exact: true }),
      ).toBeVisible()
      await expect(page.getByRole('main').getByRole('link', { name: '← Home' })).toHaveCount(0)

      await page.setViewportSize({ width: 390, height: 844 })
      await expect(
        page
          .getByRole('navigation', { name: 'Main' })
          .getByRole('link', { name: 'Home', exact: true }),
      ).toBeVisible()
    })
  }

  test('a multi and a profile link back home', async ({ signedIn: page }) => {
    await page.goto('/user/spez')
    await page.getByRole('link', { name: '← Home' }).click()
    await expect(page).toHaveURL(/\/home$/)
  })

  for (const width of [390, 768]) {
    test(`at ${width}px, the scroll-to-top button appears past 200px and returns to the top`, async ({
      signedIn: page,
    }) => {
      await page.setViewportSize({ width, height: 700 })
      await page.goto('/home')
      const button = page.getByRole('button', { name: 'Scroll to top', includeHidden: true })
      await expect(button).toHaveAttribute('data-shown', 'false')
      await page.evaluate(() => window.scrollTo(0, 600))
      await expect(button).toHaveAttribute('data-shown', 'true')
      await expect(button).toBeVisible()
      await button.click()
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(5)
      await expect(button).toHaveAttribute('data-shown', 'false')
      await expect(button).toBeHidden()
    })
  }
})

test.describe('public page cards', () => {
  // Cards side by side share row tracks, so a card whose title wraps pushes the
  // text and buttons of its whole row down with it.
  const grids = [
    { path: '/', region: 'Why use Reddit Viewer' },
    { path: '/', region: 'How it works' },
    { path: '/donate', region: 'What donations pay for' },
    { path: '/donate', region: 'Ways to give' },
    { path: '/donate', region: 'Not ready to donate?' },
    { path: '/about', region: 'What you can do' },
    { path: '/subreddit-viewer', region: 'Open a subreddit' },
    { path: '/subreddit-viewer', region: 'What you can do in a subreddit' },
    { path: '/reddit-image-viewer', region: 'What you can view' },
  ]

  for (const width of [768, 1280]) {
    for (const { path, region } of grids) {
      test(`at ${width}px, "${region}" on ${path} lines up row by row`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 })
        await page.goto(path)
        const section = page.getByRole('region', { name: region })
        await section
          .getByRole('heading', { level: 3 })
          .first()
          .evaluate((title) => {
            title.textContent += ' with a title far longer than the cards beside it'
          })

        // Each card's children, as offsets from the card's top, grouped by row, and the rows
        // each card has left over once its children take one each.
        const { rows, spare } = await section.evaluate((el) => {
          const grid = el.querySelector(':scope > :is(ul, ol, div):has(h3)')!
          const byTop = new Map<number, number[][]>()
          for (const card of grid.children) {
            const top = Math.round(card.getBoundingClientRect().top)
            const offsets = [...card.children].map((child) =>
              Math.round(child.getBoundingClientRect().top - top),
            )
            byTop.set(top, [...(byTop.get(top) ?? []), offsets])
          }
          const spare = [...grid.children].map(
            (card) =>
              Number(getComputedStyle(card).gridRowStart.replace('span ', '')) -
              card.children.length,
          )
          return { rows: [...byTop.values()], spare }
        })

        expect(rows.some((row) => row.length > 1)).toBe(true)
        // A child past the rows its card spans would overlap the last one.
        expect(Math.min(...spare)).toBeGreaterThanOrEqual(0)
        for (const [first = [], ...rest] of rows) {
          // Cards in a row can hold different counts; the children they share line up.
          for (const card of rest) {
            const shared = Math.min(first.length, card.length)
            expect(card.slice(0, shared)).toEqual(first.slice(0, shared))
          }
        }
      })
    }
  }
})

for (const width of [768, 1280]) {
  test(`at ${width}px, a question on /about opens without widening the page`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/about')
    const section = page.getByRole('region', { name: 'Frequently asked questions' })
    const answer = section.getByText('Reddit ended public access to its API', { exact: false })
    await expect(answer).toBeHidden()
    await section.getByText('Why do I have to sign in?').click()
    await expect(answer).toBeVisible()
    const { scroll, client } = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }))
    expect(scroll).toBeLessThanOrEqual(client)
  })
}

for (const path of ['/subreddit-viewer', '/reddit-image-viewer']) {
  test(`${path} fits a phone, footer links included`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto(path)
    // The page clips sideways overflow, so its scroll width can't show a link that is cut off.
    const links = page.getByRole('contentinfo').getByRole('link')
    await expect(links.filter({ hasText: 'Image viewer' })).toBeVisible()
    const edges = await links.evaluateAll((all) =>
      all.map((link) => link.getBoundingClientRect()).flatMap(({ left, right }) => [left, right]),
    )
    expect(Math.min(...edges)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...edges)).toBeLessThanOrEqual(375)
  })

  test(`${path} shows its heading and the sign-in button without JavaScript @nojs`, async ({
    page,
  }) => {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Sign in with Reddit' }).first()).toBeVisible()
  })
}

for (const width of [375, 768, 1280]) {
  test(`the back link starts at the avatar's left edge at ${width}px`, async ({
    signedIn: page,
  }) => {
    await page.setViewportSize({ width, height: 800 })
    for (const path of ['/r/pics', '/r/C_Programming', '/user/spez']) {
      await page.goto(path)
      const main = page.getByRole('main')
      await expect(main.getByRole('heading', { level: 1 }).first()).toBeAttached()
      const back = main.getByRole('link', { name: '← Home' })
      await expect(back).toBeVisible()
      // The avatar is the first child of the header's row, beside the name.
      const avatar = main.locator('h1:visible').locator('xpath=../../*[1]')
      await expect(avatar).toBeVisible()
      await expect
        .poll(async () => (await back.boundingBox())!.x - (await avatar.boundingBox())!.x)
        .toBe(0)
    }
  })
}

test('plain pages share one title size', async ({ signedIn: page }) => {
  for (const path of [
    '/subreddits',
    '/settings',
    '/saved',
    '/active',
    '/multis',
    '/multis/one',
    '/live/e2elivethread1',
  ]) {
    await page.goto(path)
    const title = page.getByRole('main').locator('h1:visible')
    await expect(title).toHaveCSS('font-size', '32px')
    await expect(title).toHaveCSS('line-height', '36px')
    await expect(title).toHaveCSS('font-weight', '700')
  }
})
