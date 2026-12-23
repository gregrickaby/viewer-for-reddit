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
      /** Slow thread, community list and feed list reads, until the next call. */
      readDelayMs?: number
      failNext?: number
      /** Fail reads of paths ending with this, such as `/saved`, until the next call. */
      failRead?: string
      /** Repeat the front page's samples this many times, for a feed many pages deep. */
      feedCopies?: number
      /** Make the front page's first post the signed-in reader's. */
      ownPost?: boolean
      /** Add a video Reddit is still processing, at /r/pics/comments/e2efresh. */
      freshVideo?: boolean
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
      /** Freeze the subscriber list as it is now, as when Reddit's list trails a join or leave. */
      lagSubscriptions?: boolean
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
 * Signs in by following the OAuth redirects with the request client, then gives the page the
 * session. WebKit can't sign in through the page here: the mock sends the reader back to the
 * http address, and the state cookie stays behind. Over https (the e2e run, see tls-proxy.ts)
 * the session cookies go in `Secure`, as the app sets them. Over http, which the QA tools use,
 * they go in without it, and only WebKit on a Mac keeps them.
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
  const secure = baseURL.startsWith('https:')
  await page.context().addCookies(session.map((cookie) => ({ ...cookie, url: baseURL, secure })))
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
