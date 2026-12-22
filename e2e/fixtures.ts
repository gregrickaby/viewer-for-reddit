import {
  test as base,
  expect,
  type APIRequestContext,
  type APIResponse,
  type Page,
} from '@playwright/test'

export const MOCK_URL = 'http://localhost:4010'

interface MockState {
  votes: Record<string, number>
  saved: string[]
  subscribed: string[]
  writes: Array<{ path: string; form: Record<string, string> }>
}

interface Fixtures {
  /** A page signed in through the mock OAuth flow, starting on /home. */
  signedIn: Page
  mock: {
    control(options: {
      delayMs?: number
      failNext?: number
      /** Repeat the front page's samples this many times, for a feed many pages deep. */
      feedCopies?: number
      /** Post a comment to the busy game thread, /r/pics/comments/e2elive. */
      addLiveComment?: string
      /** Replace that thread's body, like a score bot editing it. */
      liveBody?: string
      /** Add an update to the live thread /live/e2elivethread1. */
      addLiveUpdate?: string
      /** Space-separated scopes that sign-ins after this are not granted, such as `report`. */
      omitScope?: string
      /** Turn refresh tokens down, as after a reader removes the app's access. */
      revoked?: boolean
    }): Promise<void>
    state(): Promise<MockState>
  }
}

/** Only the app itself may be reached: media hosts are blocked so runs are hermetic. */
async function blockExternal(page: Page) {
  await page.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort())
}

/** The `name=value` pairs a response sets, leaving out cookies it deletes. */
function setCookies(response: APIResponse): Array<{ name: string; value: string }> {
  return response
    .headersArray()
    .filter(({ name }) => name.toLowerCase() === 'set-cookie')
    .map(({ value }) => {
      const pair = value.split(';')[0]!
      const eq = pair.indexOf('=')
      return { name: pair.slice(0, eq), value: pair.slice(eq + 1) }
    })
    .filter((cookie) => cookie.value !== '')
}

/**
 * Signs in by following the OAuth redirects with the request client, then gives
 * the page the session. WebKit drops a `__Host-` cookie that a response sets over
 * http://localhost, and on Linux any `Secure` one, so the browser flow can't sign in there.
 * Nor does Linux WebKit keep a `__Host-` cookie added without `Secure`, so WebKit sends the
 * session as a header. That header replaces the jar's cookies: a cookie the app sets
 * afterwards is not sent back.
 */
export async function signInWithoutSecure(page: Page, request: APIRequestContext, baseURL: string) {
  const login = await request.get(`${baseURL}/api/auth/login`, { maxRedirects: 0 })
  const authorize = await request.get(login.headers().location!, { maxRedirects: 0 })
  const state = setCookies(login).map(({ name, value }) => `${name}=${value}`)
  const callback = await request.get(authorize.headers().location!, {
    headers: { cookie: state.join('; ') },
    maxRedirects: 0,
  })
  const session = setCookies(callback)
  expect(session.map(({ name }) => name).sort()).toEqual(['__Host-rv_at', '__Host-rv_rt'])
  if (page.context().browser()?.browserType().name() === 'webkit') {
    const cookie = session.map(({ name, value }) => `${name}=${value}`).join('; ')
    await page.context().setExtraHTTPHeaders({ cookie })
  } else {
    await page.context().addCookies(session.map((cookie) => ({ ...cookie, url: baseURL })))
  }
  await page.goto(`${baseURL}/home`)
}

export async function signIn(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign in with Reddit' }).first().click()
  await page.waitForURL('**/home')
}

export const test = base.extend<Fixtures>({
  page: async ({ page }, provide) => {
    await blockExternal(page)
    await provide(page)
  },
  mock: async ({ request }, provide) => {
    await request.post(`${MOCK_URL}/__mock/reset`)
    await provide({
      control: async (options) => {
        await request.post(`${MOCK_URL}/__mock/control`, { data: options })
      },
      state: async () =>
        (await request.get(`${MOCK_URL}/__mock/state`)).json() as Promise<MockState>,
    })
  },
  signedIn: async ({ page, mock, request, browserName, baseURL }, provide) => {
    void mock
    if (browserName === 'webkit') await signInWithoutSecure(page, request, baseURL!)
    else await signIn(page)
    await provide(page)
  },
})

export { expect }
