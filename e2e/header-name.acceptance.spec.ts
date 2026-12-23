import type { Page } from '@playwright/test'

import { expect, test } from './fixtures'

/* The name in the signed-in header is drawn, so it needs no font file. */

const nameLink = (page: Page) =>
  page.locator('header').first().getByRole('link', { name: 'Reddit Viewer', exact: true })

test.describe('the name in the header', () => {
  test('a signed-in Home loads no font', async ({ signedIn: page }) => {
    const fonts: string[] = []
    page.on('request', (request) => {
      if (request.resourceType() === 'font') fonts.push(request.url())
    })
    // The fixture's request blocking turns off the HTTP cache, so a font would be asked for again.
    await page.goto('/home')
    await expect(nameLink(page)).toBeVisible()
    await expect(page.locator('link[rel="preload"][as="font"]')).toHaveCount(0)
    expect(fonts).toEqual([])
  })

  test('fits a 320px phone beside the buttons', async ({ signedIn: page }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    const header = page.locator('header').first()
    const name = nameLink(page)
    await expect(name).toBeVisible()
    const link = (await name.boundingBox())!
    const drawn = (await name.locator('svg').boundingBox())!
    expect(Math.abs(drawn.width - 131)).toBeLessThanOrEqual(1)
    expect(Math.abs(drawn.height - 24)).toBeLessThanOrEqual(1)
    expect(drawn.x).toBeGreaterThanOrEqual(link.x)
    expect(drawn.y).toBeGreaterThanOrEqual(link.y)
    expect(drawn.x + drawn.width).toBeLessThanOrEqual(link.x + link.width)
    expect(drawn.y + drawn.height).toBeLessThanOrEqual(link.y + link.height)
    for (const next of [
      header.getByRole('link', { name: 'Create post' }),
      header.getByRole('button', { name: 'Settings', exact: true }),
      header.getByRole('button', { name: 'Open account menu' }),
    ]) {
      await expect(next).toBeVisible()
      const a = (await name.boundingBox())!
      const b = (await next.boundingBox())!
      const overlaps =
        a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
      expect(overlaps).toBe(false)
    }
    const { scroll, client } = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }))
    expect(scroll).toBeLessThanOrEqual(client)
  })

  test('takes the link color in forced colors', async ({ signedIn: page }) => {
    await page.emulateMedia({ forcedColors: 'active' })
    const forced = await page.evaluate(() => matchMedia('(forced-colors: active)').matches)
    test.skip(!forced, 'This browser cannot emulate forced colors')
    const link = nameLink(page)
    const color = await link.evaluate((element) => getComputedStyle(element).color)
    const fill = await link
      .locator('svg path')
      .first()
      .evaluate((path) => {
        const style = getComputedStyle(path)
        // A browser may report the keyword, which paints with the path's own color.
        return style.fill.toLowerCase() === 'currentcolor' ? style.color : style.fill
      })
    expect(fill).toBe(color)
  })
})
