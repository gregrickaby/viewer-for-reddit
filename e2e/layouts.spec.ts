import { expect, signIn, test } from './fixtures'

/*
 * The three layouts (Full Bleed, Grouped, Compact). Screenshots are attached to the
 * report for review rather than compared: the look is judged by a person. The
 * assertions pin structure: the saved layout is on <html>, Compact's rows and media,
 * the tab bar, and touch targets.
 */

const LAYOUTS = ['full-bleed', 'grouped', 'compact'] as const

test.describe('layouts', () => {
  for (const layout of LAYOUTS) {
    test(`${layout} renders the feed and a post page on a phone`, async ({
      signedIn: page,
      baseURL,
    }, testInfo) => {
      await page.context().addCookies([{ name: 'rv_layout', value: layout, url: baseURL! }])
      await page.setViewportSize({ width: 390, height: 844 })
      await page.goto('/home')
      await expect(page.locator('html')).toHaveAttribute('data-layout', layout)
      await expect(page.locator('main article').first()).toBeVisible()

      const compactRows = page.locator('main article[class*="compact"]')
      const tabBar = page.getByRole('navigation', { name: 'Sections' })
      if (layout === 'compact') {
        await expect(compactRows.first()).toBeVisible()
        await expect(tabBar).toBeHidden()
      } else {
        await expect(compactRows).toHaveCount(0)
        await expect(tabBar).toBeVisible()
        await expect(tabBar.getByRole('link', { name: 'Home' })).toHaveAttribute(
          'aria-current',
          'page',
        )
      }
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow).toBeLessThanOrEqual(0)
      await testInfo.attach(`${layout}-feed`, {
        body: await page.screenshot(),
        contentType: 'image/png',
      })

      await page.locator('main article h2 a').first().click()
      await page.waitForURL(/\/comments\//)
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
      // The post page shows full media in every layout, Compact included.
      await expect(page.locator('main article[class*="compact"]')).toHaveCount(0)
      // Phones trade the site header and tab bar for a nav bar and the pinned composer.
      const header = page.locator('header').first()
      await expect(page.locator('[data-post-nav]')).toBeVisible()
      await expect(header).toBeHidden()
      await expect(tabBar).toBeHidden()
      await expect(page.getByRole('textbox', { name: 'Comment' })).toBeInViewport()
      await testInfo.attach(`${layout}-post`, {
        body: await page.screenshot(),
        contentType: 'image/png',
      })
      // React keeps the post mounted but hidden for Back; the feed gets its bars back.
      await page.goBack()
      await page.waitForURL(/\/home$/)
      await expect(header).toBeVisible()
      if (layout !== 'compact') await expect(tabBar).toBeVisible()
    })
  }

  test('Full Bleed phones switch feed and sort from the top bar', async ({ signedIn: page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/home')
    const header = page.locator('header').first()
    const switcher = header.getByRole('button', { name: /Home.*Best/ })
    await expect(switcher).toBeVisible()
    await expect(header.getByRole('searchbox')).toBeHidden()
    await switcher.click()
    await page
      .getByRole('navigation', { name: 'Feed and sort' })
      .getByRole('link', { name: 'New' })
      .click()
    await expect(page).toHaveURL(/\/home\?sort=new$/)
    await expect(header.getByRole('button', { name: /Home.*New/ })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Feed and sort' })).toBeHidden()

    // Away from the main feeds, and at desktop width, the search field is back.
    await page.goto('/saved')
    await expect(header.getByRole('searchbox')).toBeVisible()
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/home')
    await expect(header.getByRole('searchbox')).toBeVisible()
    await expect(switcher).toBeHidden()
  })

  test('phones reach settings and the account from "More", on feeds and posts', async ({
    signedIn: page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/home')
    const menu = page.locator('#more-menu')
    await page.locator('header').getByRole('button', { name: 'More' }).click()
    await expect(menu.getByRole('switch', { name: /Dark mode/ })).toBeVisible()
    await expect(menu.getByRole('button', { name: 'Sign out' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()

    await page.locator('main article h2 a').first().click()
    await page.locator('[data-post-nav]').getByRole('button', { name: 'More' }).click()
    await expect(menu.getByRole('link', { name: 'Saved' })).toBeVisible()
  })

  test('Compact feeds load no video and no full-size images', async ({
    signedIn: page,
    baseURL,
  }) => {
    const media: string[] = []
    page.on('request', (request) => {
      if (!request.url().startsWith(baseURL!)) media.push(request.url())
    })
    await page.context().addCookies([{ name: 'rv_layout', value: 'compact', url: baseURL! }])
    await page.goto('/home')
    await expect(page.locator('main article').first()).toBeVisible()
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await expect(page.locator('main video, main iframe')).toHaveCount(0)
    const sizes = await page
      .locator('main article img')
      .evaluateAll((images) =>
        images.filter((image) => !image.closest('p')).map((image) => image.getAttribute('sizes')),
      )
    expect(sizes.length).toBeGreaterThan(0)
    expect(sizes.every((value) => value === '72px')).toBe(true)
    expect(media.filter((url) => /v\.redd\.it|\.mp4|\.m3u8/.test(url))).toEqual([])
    expect(
      media.filter(
        (url) =>
          (/i\.redd\.it|i\.imgur\.com/.test(url) && !url.includes('/snoovatar/')) ||
          (/preview\.redd\.it/.test(url) && !/width=\d+/.test(url)),
      ),
    ).toEqual([])
  })

  test('the layout choice applies at once and survives a reload', async ({ signedIn: page }) => {
    await page.goto('/settings')
    await page.getByRole('button', { name: 'Grouped' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-layout', 'grouped')
    await expect(page.getByRole('button', { name: 'Grouped' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect
      .poll(async () => (await page.context().cookies()).find((c) => c.name === 'rv_layout')?.value)
      .toBe('grouped')
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-layout', 'grouped')
  })
})

test.describe('layout without JavaScript @nojs', () => {
  test('the settings form saves the layout @nojs', async ({ page, mock }) => {
    void mock
    await signIn(page)
    await page.goto('/settings')
    await page.getByRole('button', { name: 'Compact' }).click()
    await page.waitForLoadState('load')
    const cookie = (await page.context().cookies()).find((c) => c.name === 'rv_layout')
    expect(cookie?.value).toBe('compact')
    await page.goto('/settings')
    await expect(page.getByRole('button', { name: 'Compact' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })
})

// The webkit project is already an iPhone 13; Chromium runs these at the same width.
test.describe('native feel on a phone @webkit', () => {
  for (const layout of LAYOUTS) {
    test(`${layout}: controls are 44px targets with native touch behavior @webkit`, async ({
      signedIn: page,
      baseURL,
    }) => {
      await page.context().addCookies([{ name: 'rv_layout', value: layout, url: baseURL! }])
      if (page.viewportSize()!.width > 500) await page.setViewportSize({ width: 390, height: 844 })
      await page.goto('/home')
      await expect(page.locator('main article').first()).toBeVisible()
      const report = await page.evaluate(() => {
        const controls = [
          ...document.querySelectorAll(
            'button:not([disabled]), summary, [role="button"], a[class]',
          ),
        ].filter((el) => {
          const box = el.getBoundingClientRect()
          return (
            box.width > 0 &&
            box.height > 0 &&
            !el.closest('[aria-hidden="true"], .visually-hidden') &&
            // Links in running text are exempt (WCAG 2.5.8 "inline").
            !el.closest('p, h1, h2, h3, [class*="reddit-html"], [class*="linkLine"]')
          )
        })
        const small = controls.filter((el) => {
          const box = el.getBoundingClientRect()
          return box.width < 44 || box.height < 44
        })
        const touch = controls.filter((el) => getComputedStyle(el).touchAction !== 'manipulation')
        const header = getComputedStyle(document.querySelector('header')!)
        return {
          count: controls.length,
          small: small.map((el) => el.outerHTML.slice(0, 80)),
          touch: touch.length,
          headerSelect: header.userSelect || header.webkitUserSelect,
          headerBlur: header.backdropFilter,
          viewport: document.querySelector('meta[name="viewport"]')?.getAttribute('content'),
          // Focused content scrolls clear of the tab bar (WCAG 2.4.11).
          scrollPadding: Number.parseFloat(
            getComputedStyle(document.documentElement).scrollPaddingBottom,
          ),
        }
      })
      expect(report.count).toBeGreaterThan(20)
      expect(report.small).toEqual([])
      expect(report.touch).toBe(0)
      expect(report.headerSelect).toBe('none')
      // Compact's header is solid, so nothing blurs behind it.
      if (layout === 'compact') expect(report.headerBlur).toBe('none')
      else expect(report.headerBlur).toContain('blur')
      expect(report.viewport).toContain('viewport-fit=cover')
      if (layout === 'compact') expect(report.scrollPadding).toBe(0)
      else expect(report.scrollPadding).toBeGreaterThan(40)
    })
  }
})
