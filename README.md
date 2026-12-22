# Reddit Viewer

Browse Reddit without ads, algorithms, or age verification: **<https://reddit-viewer.com>**

Reddit Viewer is a Reddit client built with Next.js and React Server Components. You sign in through Reddit's official OAuth. The browser never calls Reddit's API. The server makes every read and write, through Server Components and Server Actions, then sends finished pages.

- **Feeds:** home, popular, subreddits, custom feeds, user profiles, saved posts, search. A community's sidebar sits beside its feed, Home lists the posts you opened last, and a post's comments can be searched.
- **Actions:** create posts (text, link, pictures, galleries, video) with flair and delete them, set your user flair, vote, save, comment, reply, edit and delete, subscribe to communities and follow users, create and edit custom feeds, and follow, hide, or report a post. The page updates at once, and rolls back if Reddit refuses. You can also copy any post or comment as Markdown, to paste into your notes or an AI chat.
- **Media:** images, galleries with a lightbox, GIF loops, Reddit video with sound (HLS), and click-to-load embeds (YouTube, Vimeo, Streamable, Twitch, Redgifs, Giphy, Imgur, TikTok, Spotify, SoundCloud), plus inline images and GIFs in comments.
- **On a phone:** add it to the home screen, swipe right to go back from a post, pull down to reload what's on screen, and press and hold a feed post for its options. With no connection, a page load shows an offline screen. A new version loads when you come back to the app.
- **On-device AI:** where the browser has Chrome's built-in AI, translate posts and comments, and summarize a thread's comments. The browser does the work on your device.
- **Live:** A thread sorted by New checks every 15 seconds for new comments and edits to the post, such as a score. Reddit live threads (`/live/…`) show updates as they're posted, and `/active` lists the busiest game, match, and daily threads. The server does the polling through Server Actions and caches public threads for 10 seconds, to stay inside Reddit's shared request limit.
- **No age verification:** We won't ask you to verify your age before viewing NSFW posts.
- **Settings:** light, dark, or system theme, "Blur NSFW media", and a card or compact feed view. All are stored in cookies.

Version 10 is a ground-up rewrite. Version 9 and earlier (built with Mantine) are in the [`9.1.0` tag](https://github.com/gregrickaby/viewer-for-reddit/tree/9.1.0).

## Setup

Requirements: Node 26.13 or a newer 26 release, and npm.

1. **Create a Reddit app** at <https://www.reddit.com/prefs/apps>:
   - Type: **web app**.
   - Redirect URI: `https://localhost:3000/api/auth/callback/reddit`.
2. **Configure the environment:**

   ```sh
   cp .env.example .env.local
   ```

   Fill in the client id and secret, a `USER_AGENT` such as `web:viewer-for-reddit:10.0.0 (by /u/yourname)`, and two secrets:

   ```sh
   openssl rand -base64 48   # SESSION_SECRET (32+ characters)
   openssl rand -base64 32   # NEXT_SERVER_ACTIONS_ENCRYPTION_KEY
   ```

   `.env.local` is git-ignored. Never commit it.

3. **Install and run:**

   ```sh
   npm install
   npm run dev
   ```

   The dev server runs over **HTTPS** (`next dev --experimental-https`), because Reddit requires a secure redirect URI and the session cookies are `Secure`. Open <https://localhost:3000> and accept the local certificate.

## Scripts

| Command                              | What it does                                                                                                                                |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                        | Dev server on https://localhost:3000                                                                                                        |
| `npm run build` / `npm start`        | Production build and server                                                                                                                 |
| `npm run check`                      | CSS module types, `tsc`, Oxlint and Stylelint, then unit tests with coverage                                                                |
| `npm test`                           | Vitest with coverage; fails below 95% branches, functions, lines, or statements                                                             |
| `npm run test:e2e`                   | Playwright: builds the app and runs it against a mock Reddit (no credentials needed)                                                        |
| `npm run storybook`                  | Storybook on http://localhost:6006                                                                                                          |
| `npm run storybook:build`            | Static Storybook build                                                                                                                      |
| `npm run test:storybook`             | Every design story in Chromium and WebKit, desktop and phone, light and dark, one run at a time per machine; macOS also matches screenshots |
| `npm run test:storybook:update`      | Rewrites the approved screenshots, only after the owner approves the change                                                                 |
| `npm run test:storybook:coverage`    | Coverage of `components/design` from the stories                                                                                            |
| `npm run verify:component -- <name>` | One design component: its unit tests, then every story file that shows it, in every browser (`--repeat N` adds N WebKit runs)               |
| `npm run verify:design`              | Format check, `npm run check`, then every story; stops at the first failure                                                                 |
| `npm run story:shots -- <id>...`     | Pictures of stories from the running Storybook, 390 and 1280 wide, light and dark, in `.plans/look/` or `--out dir`; a failed story exits 1 |
| `npm run typecheck:clean`            | Typechecks `HEAD` plus your changes with no generated CSS types, as a clean clone sees it                                                   |
| `npm run format`                     | Oxfmt; `npm run format:check` checks without writing                                                                                        |
| `npm run types:generate`             | Regenerates `lib/reddit/schemas/generated.ts` from the committed samples in `tests/fixtures/reddit/things`                                  |
| `npm run media:corpus`               | Rebuilds `tests/media/corpus` from local raw captures                                                                                       |

Before running e2e for the first time, install the browsers with `npx playwright install chromium webkit`. The Storybook tests use the same two.

## Fixtures and types

Types come from real Reddit JSON:

1. Sign in on the dev server, then visit <https://localhost:3000/api/dev/capture>. It captures a scrubbed set of listings, threads, and account data into `tests/fixtures/reddit/raw/`. Your account, saved items and home feed never reach committed samples; the `Me` and `LabeledMulti` samples are kept by hand. This is local only and git-ignored. The route returns 404 outside `next dev`.
2. `npm run types:generate` extracts per-kind samples into `tests/fixtures/reddit/things/` (committed), then generates Zod schemas with quicktype.

Curated schemas in `lib/reddit/schemas` sit on top of the generated ones.

## Testing and CI

- **Unit tests** (Vitest, in `tests/unit`) render Server Components to HTML with `prerender`, and test client islands in happy-dom.
- **End-to-end tests** (Playwright, in `e2e/`) run against `e2e/mock-reddit/server.ts`. It is an in-memory Reddit that records writes and can inject latency and failures. The tests use it to check optimistic updates and their rollback.
- **Storybook tests** run every story in `components/design` with its `play` function, plus axe checks, in Chromium and WebKit.
- **GitHub Actions:** `ci.yml` runs the checks and e2e on each PR and push to `main` (changes only to Markdown, `docs/`, or `.claude/` skip e2e and Storybook), four Storybook jobs that split `test:storybook` by theme and device, and a job that builds Storybook. The screenshot comparison runs only on macOS.

## Security

- OAuth tokens live only in sealed, httpOnly cookies. `proxy.ts` refreshes them.
- All Reddit HTML is sanitized before it renders.
- Every response carries a static Content Security Policy plus `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, and (over HTTPS) `Strict-Transport-Security`, all set in `lib/security/headers.ts`.
- The policy has no nonces. A nonce needs every page rendered per request, and Partial Prerendering serves a prerendered shell.

## Support

- Report bugs and request features in [GitHub Issues](https://github.com/gregrickaby/viewer-for-reddit/issues).
- Support the project: [Buy Me a Coffee](https://buymeacoffee.com/gregrickaby), [Venmo](https://venmo.com/u/GregRickaby), [PayPal](https://www.paypal.com/paypalme/GregRickaby).

## License

MIT © [Greg Rickaby](https://gregrickaby.com). See [LICENSE](LICENSE).

---

_Reddit Viewer is an independent project, not affiliated with Reddit, Inc. "Reddit" and the Snoo logo are trademarks of Reddit, Inc. See Reddit's [brand guidelines](https://redditinc.com/brand), [API terms](https://redditinc.com/policies/data-api-terms), and [API documentation](https://www.reddit.com/dev/api/)._
