<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Viewer for Reddit

Version 10 of [Viewer for Reddit](https://github.com/gregrickaby/viewer-for-reddit), live at <https://reddit-viewer.com>: a ground-up, server-first rewrite. Version 9 (Mantine) is preserved in the `9.1.0` tag; don't port code from it.

## Stack

Next.js 16 (App Router, Cache Components, Partial Prerendering, typed routes, React Compiler) · React 19.3 · TypeScript (strict) · CSS Modules with cascade layers · Zod 4 · iron-session (sealed cookies) · sanitize-html · hls.js · Vitest 5 + Testing Library + happy-dom · Playwright against a mock Reddit · Oxlint + Stylelint + Oxfmt.

## Not what you know

- **Reddit API**: Reddit disabled public, unauthenticated REST access in June 2026. Every request here is authenticated through `oauth.reddit.com`. Differs from your training data. Docs: <https://www.reddit.com/dev/api>.
- **Next.js**: see the block above. Read `node_modules/next/dist/docs/` before using an API, and heed deprecations (for example, `next/image` `priority` is now `preload`).

## Commands

```bash
npm run check         # CSS module types + typecheck + lint + unit tests with coverage. REQUIRED before done
npm run format        # Oxfmt (CI runs format:check)
npm run test:watch    # Vitest in watch mode
npm run test:e2e      # Playwright: builds the app and runs it against e2e/mock-reddit (no credentials)
npm run build         # Production build
```

**Secrets**: copy `.env.example` to `.env.local`: `BASE_URL`, `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET`, `REDDIT_REDIRECT_URI`, `SESSION_SECRET`, `USER_AGENT`, `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`, optional `GOOGLE_SITE_VERIFICATION`, optional Datadog (`DD_API_KEY`, `DD_APPLICATION_ID`, `DD_CLIENT_TOKEN`, `DD_SITE`, `DD_SERVICE`, `DD_ENV`, `DD_AGENT_HOST`, `DD_TRACE_AGENT_PORT`). APM: `npm start` preloads `dd-trace` with `NODE_OPTIONS='--require dd-trace/init'`, because it must patch Node's module loader before Next loads; it sends traces to the Datadog Agent that runs beside the app on Coolify. Server code logs through `lib/datadog/server.ts` (never `console`, except inside `lib/datadog/server.ts` itself, which falls back to it); browser code through `lib/datadog/client.ts`. `lib/env.ts` validates them at startup, except the encryption key, which Next reads itself.

## Architecture

- **Server-first.** The browser never fetches Reddit or JSON: reads happen in Server Components, writes in Server Actions (`app/actions/`). Client components are small islands (`components/islands/`) for optimistic UI and media playback. No client-side data fetching.
- **One Reddit client.** `lib/reddit/client.ts` `redditFetch()` is the only place that calls Reddit. It adds auth, the User-Agent, and `raw_json=1`, tracks the rate-limit budget, and throws typed errors (`lib/reddit/errors.ts`). Callers validate the JSON with a Zod schema (`lib/reddit/schemas/`) and map it to view models (`lib/view-models.ts`).
- **The session derives the token.** Reads and writes call `requireAuth()` themselves, so no caller can act as someone else. Validate every name or id from the URL or a form with `lib/reddit/names.ts` before it reaches an API path.
- **Failed reads** go through `handleReadError()` (`lib/reddit/read-errors.ts`): 401 signs out, 404 is `notFound()`, 403 returns a reason for `ForbiddenPanel`, anything else reaches the section's `SectionError` boundary.
- **Server Actions** validate input, run their work in `runAction()`, and return an `ActionResult`. Nothing raw reaches the client. Forms that must show errors without JavaScript use a `…Form` action with `ActionForm` (`useActionState`); optimistic islands use `useEnhancedForm`.
- **Reddit HTML** reaches the page only as `SafeHtml` from `sanitizeRedditHtml()`, rendered by `RedditHtml`. Every media URL passes `safeMediaUrl()` / `safeLinkUrl()` (`lib/media/url.ts`).
- **Infinite scroll.** `FeedSection` and the saved, profile, and search pages render the first page; `InfiniteFeed` (an island) watches a sentinel and appends pages that `loadMoreFeed` (`app/actions/feed.tsx`) renders on the server. The Previous and Next links stay in the HTML, with Next inside `<noscript>`.
- **Live updates.** Islands poll through Server Actions (`pollThreadLive`, `pollLive` in `app/actions/`) with the shared `usePolling` hook, which slows down on quiet threads and pauses in hidden tabs. The browser never fetches Reddit or opens a socket. Reddit's budget is about 100 requests a minute for every reader together, so `lib/reddit/thread-live.ts` caches a public thread's newest comments for 10 seconds; private and quarantined threads are never shared. Whatever a Server Action renders for the first time after the page loads (a client component or a CSS module) must also be imported by the page, or production fails with a missing client-manifest entry that dev and unit tests don't show. `npm run test:e2e` catches it.
- **URL state.** Sorts, cursors, tabs, and expanded comments live in the URL (`lib/url-state.ts`), so every view is a link.
- **SEO.** Only `/`, `/about`, and `/donate` are indexable (`PUBLIC_PAGES` in `lib/site.ts`, shared by `proxy.ts`, `app/robots.ts`, and `app/sitemap.ts`). The signed-in shell is `noindex`. Site name, copy, and links live in `lib/site.ts`.

## Rules

Read `docs/code-standards.md` before writing or reviewing code. It covers TypeScript, modules, naming, comments, styles, errors, tests, and writing.

Never:

- Fetch from the client, or call Reddit anywhere but `redditFetch()`.
- Use the `NEXT_PUBLIC_` env prefix.
- Render HTML with `dangerouslySetInnerHTML` outside `RedditHtml` and the root layout's theme script.
- Commit plans. Keep them in the session scratchpad or `.plans/` (gitignored).
- Add commit trailers or co-authors.

Always:

- Keep links and forms working without JavaScript where they do today.
- Follow the writing rules in `docs/code-standards.md` for UI copy, docs, and commit messages.

Ask before changing the auth flow or adding dependencies.

## Testing

Unit tests live in `tests/unit/`. They run in Node; component tests add `// @vitest-environment happy-dom`. Render server components with `tests/helpers/render-server.tsx`, load scrubbed Reddit samples with `tests/helpers/fixtures.ts`, build view models with `tests/helpers/views.ts`, and fake `cookies()` with `tests/helpers/cookie-jar.ts`. E2E runs a production build against `e2e/mock-reddit`, so it needs no credentials. Coverage is enforced at 95%.

## Definition of done

A task: work on an up-to-date `main` (`git switch main && git pull`); `npm run format:check` and `npm run check` pass, with coverage at or above 95%. Shipping: the `code-review` skill adds a Chrome check against the dev server, then `commit` pushes to `main`. CI (`.github/workflows/ci.yml`) runs `npm run test:e2e`, which builds, on each push to `main`; watch it and fix a failure right away. E2E is the only check that catches a Server Action rendering a client component the page doesn't import. Next task: `git pull`, then suggest `/clear`.

## Deploy

Coolify (Railpack) builds `main` and runs `npm start` on port 3000, with a health check on `/api/health`. `npm start` preloads `dd-trace`, which sends traces to the Datadog Agent running beside the app. Cloudflare sits in front.

## Review

`code-review` reads this section on top of the rules above and `docs/code-standards.md`.

- Review `.ts`, `.tsx`, and `.css`. Skip `*.module.css.d.ts`, `coverage/`, and `test-results/`. Review the inputs and scripts behind `lib/reddit/schemas/generated.ts`, not the file.
- Reddit budget: flag new calls per render, per poll, or per list item, and calls that could reuse data the page already has.
- Boundaries: deleted or removed posts and comments, suspended users, private, quarantined, and NSFW subreddits, empty listings, the last page of a cursor, null oembed fields, expired sessions, rate-limit responses. Before trusting a date, count, or format, grep how `lib/format.ts` handles it.
- A client component or CSS module first rendered by a Server Action is also imported by the page. New polling uses `usePolling`. A new indexable page is in `PUBLIC_PAGES`.
- Error handling includes rejected Server Action promises in islands.
- Auth: don't change the flow yourself; report a needed change as a Blocker for the user to sign off on.
- Every Blocker, Suggestion, and Nit fails the review. Fix them, then review what the fixes changed, until a round comes back clean.
- Checks: `npm run format:check && npm run check`, coverage at or above 95%.
- QA: light and dark themes, phone width, the main interaction, and console errors. Save a screenshot of each visual change to disk and list the paths.

## Commits

`commit` reads this section.

- Push to `main`. If the branch isn't `main`, stop and report.
- Types: `feat`, `fix`, `perf`, `refactor`, `test`, `docs`, `chore`. A plain dependency bump uses the subject `dependency bump`.
- Tests go with their code, including e2e specs and `e2e/mock-reddit`. `lib/reddit/schemas/generated.ts` and its `fixtures/reddit/things` inputs go with the code that needed them.
- `package.json` and `package-lock.json` get their own commit unless the dependency was added for a feature in the same change.
- A file with two changes gets split: write a version with only the first change to the scratchpad, stage it with `git update-index --add --cacheinfo 100644,$(git hash-object -w /path/to/partial),path/in/repo`, commit, then `git add` the real file. If that needs partial versions of more than a few files, group by feature and list the mixed files.
- Cite an outside reason when there is one: a Dependabot alert number, a Node security release, a Reddit API change.
