import type { Metadata } from 'next'
import { NextRequest } from 'next/server'
import type { ComponentType } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import robots from '@/app/robots'
import sitemap from '@/app/sitemap'
import { ACCESS_COOKIE, REFRESH_COOKIE, sealAccess, sealRefresh } from '@/lib/auth/cookies'
import { isPrivatePath, PUBLIC_PAGES, SITE } from '@/lib/site'
import { proxy } from '@/proxy'
import { renderServer } from '@/tests/helpers/render-server'

// The landing page asks who is reading, to tell the reader's other tabs.
vi.mock('@/lib/auth/session', () => ({ getUsername: vi.fn(async () => null) }))

const ORIGIN = 'https://localhost:3000'
const NEW_PAGES = ['/subreddit-viewer', '/reddit-image-viewer'] as const
const OLD_PAGES = ['/', '/about', '/donate'] as const

type Address = (typeof NEW_PAGES)[number] | (typeof OLD_PAGES)[number]

interface PageModule {
  default: ComponentType<{
    params: Promise<Record<string, string>>
    searchParams: Promise<Record<string, string>>
  }>
  metadata: Metadata
}

/** Loaded by a computed path, so a page that is missing fails its own tests, not the whole file. */
function load(address: Address): Promise<PageModule> {
  const path = `@/app/(public)${address === '/' ? '' : address}/page`
  return import(/* @vite-ignore */ path) as Promise<PageModule>
}

async function render(address: Address): Promise<string> {
  const { default: Page } = await load(address)
  return renderServer(<Page params={Promise.resolve({})} searchParams={Promise.resolve({})} />)
}

function linkTo(address: string): RegExp {
  return new RegExp(`<a\\s[^>]*href="${address}"`)
}

/** The title and description a reader of search results sees. */
function described({ title, description }: Metadata) {
  return {
    title: typeof title === 'string' ? title : title && 'absolute' in title ? title.absolute : '',
    // A page without its own description gets the site's.
    description: description ?? SITE.description,
  }
}

async function signedInCookies(): Promise<string> {
  const access = await sealAccess({ accessToken: 'access', expiresAt: Date.now() + 3_600_000 })
  const refresh = await sealRefresh({ v: 1, refreshToken: 'rt', username: 'spez', scope: 'read' })
  return `${ACCESS_COOKIE}=${access}; ${REFRESH_COOKIE}=${refresh}`
}

function everyoneRule() {
  const rule = [robots().rules].flat().find(({ userAgent }) => userAgent === '*')
  return { allow: [rule?.allow].flat(), disallow: [rule?.disallow].flat() }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe.each(NEW_PAGES)('%s', (address) => {
  const other = NEW_PAGES.find((page) => page !== address)!

  it('is a public page for search engines: listed in the sitemap and allowed by robots.txt', () => {
    expect(PUBLIC_PAGES).toContain(address)
    expect(sitemap().map(({ url }) => url)).toContain(`${ORIGIN}${address}`)
    expect(everyoneRule().allow).toContain(address)
    expect(isPrivatePath(address)).toBe(false)
  })

  it('is served to a signed-out visitor without a redirect or noindex', async () => {
    // The proxy passes unknown addresses through to the 404 page, so the page has to exist.
    await load(address)

    const response = await proxy(new NextRequest(new URL(address, ORIGIN)))

    expect(response.headers.get('location')).toBeNull()
    expect(response.headers.get('x-robots-tag') ?? '').not.toContain('noindex')
  })

  it('is served to a signed-in reader without a redirect', async () => {
    await load(address)
    const cookie = await signedInCookies()

    const response = await proxy(new NextRequest(new URL(address, ORIGIN), { headers: { cookie } }))

    expect(response.headers.get('location')).toBeNull()
  })

  it('has exactly one h1', async () => {
    const html = await render(address)

    expect(html.match(/<h1[\s>]/g)).toHaveLength(1)
  })

  it('has its own title, description, and canonical address', async () => {
    const { metadata } = await load(address)
    const { title, description } = described(metadata)

    expect(title).toBeTruthy()
    expect(metadata.description).toBeTruthy()
    expect(metadata.alternates?.canonical).toBe(address)
    for (const page of [...OLD_PAGES, other]) {
      const { metadata: theirs } = await load(page)
      expect(title).not.toBe(described(theirs).title)
      expect(description).not.toBe(described(theirs).description)
      expect(address).not.toBe(theirs.alternates?.canonical)
    }
  })

  it('shares a link preview with its own title and description, and allows indexing', async () => {
    const { metadata } = await load(address)
    const { title } = described(metadata)
    const shared = metadata.openGraph?.title as string

    expect(shared).toContain(title)
    expect(metadata.openGraph).toMatchObject({
      description: metadata.description,
      url: address,
    })
    expect(metadata.twitter).toMatchObject({ title: shared, description: metadata.description })
    expect(JSON.stringify(metadata.robots ?? '')).not.toMatch(/noindex|"index":false/)
  })

  it('renders without a network request', async () => {
    const fetchMock = vi.fn(async () => new Response('{}'))
    vi.stubGlobal('fetch', fetchMock)

    await render(address)

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('offers a sign-in that works without JavaScript', async () => {
    const html = await render(address)

    expect(html).toMatch(/<(?:a|form)\s[^>]*(?:href|action)="\/api\/auth\/login"/)
  })

  it(`links to ${other}`, async () => {
    const html = await render(address)

    expect(html).toMatch(linkTo(other))
  })
})

describe.each(OLD_PAGES)('%s', (address) => {
  it.each(NEW_PAGES)('links to %s', async (page) => {
    const html = await render(address)

    expect(html).toMatch(linkTo(page))
  })
})

describe('signed-in addresses', () => {
  it.each(['/r/pics', '/user/spez', '/r/pics/comments/abc', '/home'])(
    'keeps %s private and out of search engines',
    (path) => {
      expect(PUBLIC_PAGES).not.toContain(path)
      expect(isPrivatePath(path)).toBe(true)
      expect(everyoneRule().disallow.some((prefix) => prefix && path.startsWith(prefix))).toBe(true)
    },
  )
})
