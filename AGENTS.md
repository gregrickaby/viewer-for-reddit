<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Reddit Viewer

Version 10 of [Reddit Viewer](https://github.com/gregrickaby/viewer-for-reddit), live at <https://reddit-viewer.com>. Version 9 (Mantine) is in tag `9.1.0`; don't port code from it.

## Stack

Next.js 16 (App Router, Cache Components, PPR, typed routes, React Compiler) · React 19.3 · TypeScript (strict) · CSS Modules with cascade layers · Zod 4 · iron-session (sealed cookies) · sanitize-html · hls.js · Vitest 5 + Testing Library + happy-dom · Playwright · Oxlint + Stylelint + Oxfmt.

## Not what you know

- **Reddit API**: Reddit disabled unauthenticated REST in June 2026; all requests use `oauth.reddit.com` ([ADR 0001](docs/adr/0001-one-reddit-client.md)). Docs: <https://www.reddit.com/dev/api>.

## Commands

```bash
npm run check         # CSS types, typecheck, lint, unit tests, coverage. REQUIRED before done
npm run format        # Oxfmt (CI runs format:check)
npm run test:watch    # Vitest in watch mode
npm run test:e2e      # Playwright: builds and runs against e2e/mock-reddit (no credentials)
npm run build         # Production build
```

**Secrets**: copy `.env.example` to `.env.local`. `lib/env.ts` validates them at startup, except `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` (Next reads it).

**Logging** ([ADR 0003](docs/adr/0003-observability.md)): server code logs through `lib/logger.ts`, built on `@gregrickaby/next-datadog` (never `console`); browser code through `datadogLogs.logger` from `@datadog/browser-logs`. Log at `info` only for explicit user actions (sign-in, sign-out), the heartbeat, and real warnings or errors. Delete per-request or per-navigation logs instead of downgrading them, even if docs call them intentional.

## Architecture

- **Server-first.** The browser never fetches Reddit or JSON: reads run in Server Components, writes in Server Actions (`app/actions/`). Client components are small islands (`components/islands/`).
- **One Reddit client** ([ADR 0001](docs/adr/0001-one-reddit-client.md)). Only `redditFetch()` (`lib/reddit/client.ts`) calls Reddit; callers validate with Zod and map to view models. Every read and write calls `requireAuth()`. Validate every name or id with `lib/reddit/names.ts` before it reaches an API path.
- **Failed reads** go through `handleReadError()` (`lib/reddit/read-errors.ts`): 401 signs out, 404 is `notFound()`, 403 gives `ForbiddenPanel` a reason, anything else reaches the section's `SectionError`.
- **Server Actions** validate input, run their work in `runAction()`, and return an `ActionResult`; nothing raw reaches the client. Forms that must show errors without JavaScript use a `…Form` action with `ActionForm` (`useActionState`); optimistic islands use `useEnhancedForm`, which reports results as toasts (`lib/toasts.ts`).
- **Reddit HTML** reaches the page only as `SafeHtml` from `sanitizeRedditHtml()`, rendered by `RedditHtml`. Every media URL passes `safeMediaUrl()` / `safeLinkUrl()` (`lib/media/url.ts`).
- **Infinite scroll.** Feeds render the first page; the `InfiniteFeed` island appends pages that `loadMoreFeed` (`app/actions/feed.tsx`) renders. Previous and Next links stay in the HTML, Next inside `<noscript>`.
- **Live updates** ([ADR 0002](docs/adr/0002-live-updates-and-reddit-budget.md)). New polling uses `usePolling`. A client component or CSS module a Server Action renders first must also be imported by the page; only `npm run test:e2e` catches a miss.
- **Posts open over the page** ([ADR 0004](docs/adr/0004-posts-open-over-the-page.md)). A post opened in the app renders in the `@post` slot, first in `<main>`, through `PostStack`. On a touch screen it scrolls on its own, so window-scroll code uses `scrollRoot()`. Style the page under it through `<main>`'s other children, never `<main>`. A link to the post it's shown on sets `prefetch={false}`: Next redirects those preloads and repeats them, so one long thread can send hundreds of requests. `e2e/same-post-preload.spec.ts` guards it; keep it passing through redesigns.
- **URL state.** Sorts, cursors, tabs, and expanded comments live in the URL (`lib/url-state.ts`).
- **SEO.** Only `/`, `/about`, and `/donate` are indexable (`PUBLIC_PAGES` in `lib/site.ts`, used by `proxy.ts`, `app/robots.ts`, `app/sitemap.ts`). The signed-in shell is `noindex`. Site name, copy, and links live in `lib/site.ts`.

## Rules

Read `docs/code-standards.md` before writing or reviewing code. It covers TypeScript, modules, naming, comments, styles, errors, tests, writing.

Never:

- Fetch from the client, or call Reddit anywhere but `redditFetch()`.
- Use the `NEXT_PUBLIC_` env prefix.
- Render HTML with `dangerouslySetInnerHTML` outside `RedditHtml` and the root layout's theme script.
- Commit plans. Keep them in the scratchpad or `.plans/` (gitignored).

Always:

- Keep links and forms working without JavaScript where they do now.
- Follow `docs/code-standards.md` writing rules for UI copy, docs, and commits.

Ask before changing the auth flow or adding dependencies.

## Testing

Unit tests live in `tests/unit/` and run in Node; component tests add `// @vitest-environment happy-dom`. Helpers in `tests/helpers/`: `render-server.tsx` renders server components, `fixtures.ts` loads scrubbed Reddit samples, `views.ts` builds view models, `cookie-jar.ts` fakes `cookies()`.

## Definition of done

Work on a branch up to date with `main`; `npm run format:check` and `npm run check` pass. CI runs `npm run test:e2e` on each push to `main`, except pushes changing only Markdown, `docs/`, or `.claude/`.

## Deploy

Coolify (Railpack) builds `main` and runs `npm start` on port 3000, with a health check on `/api/health`. `npm start` preloads `dd-trace` (`NODE_OPTIONS="$NODE_OPTIONS --require dd-trace/init"`) and sends traces to the Datadog Agent beside the app ([ADR 0003](docs/adr/0003-observability.md)). Requests reach the origin only through a Cloudflare Tunnel.

## Decisions

Architecture decision records live in `docs/adr/`, from `docs/adr/template.md`, named `NNNN-short-slug.md`. Write one for a new decision that future work must respect, and link it here; `tests/unit/adr.test.ts` fails until you do. When a decision replaces another, update the old record in place instead of adding a superseding one. Read a record before changing what it covers.

## Review

Local reviews and the GitHub review both follow [docs/review.md](docs/review.md), on top of the rules above, this section and `docs/code-standards.md`. The review (`.github/workflows/claude-code-review.yml`) runs when a PR opens, gets a push, reopens or leaves draft. It skips drafts, Dependabot and forks. Docs-only PRs are reviewed too. Its check fails when no review was posted, as on a PR that edits that workflow. Comment `@claude review` for another pass; `.github/workflows/claude.yml` answers owners, members and collaborators only. Answer the review's comments like any other.

- Review `.ts`, `.tsx`, and `.css`. Skip `*.module.css.d.ts`, `coverage/`, `test-results/`. Review the inputs and scripts behind `lib/reddit/schemas/generated.ts`, not the file.
- Reddit budget: flag new calls per render, per poll, or per list item, and calls that could reuse data the page already has.
- Boundaries: deleted or removed posts and comments, suspended users, private, quarantined, NSFW subreddits, empty listings, the last page of a cursor, null oembed fields, expired sessions, rate-limit responses. Before trusting a date, count, or format, grep `lib/format.ts`.
- ADR 0002's rules hold (page imports, `usePolling`). A new indexable page is in `PUBLIC_PAGES`.
- Error handling covers rejected Server Action promises in islands.
- Auth: report a needed flow change as a Blocker for the user.
- Local review only: every Blocker, Suggestion, and Nit fails it. Fix them and re-review until a round is clean.
- Checks (local review only): see Definition of done.
- QA (local review only): light and dark, real-size screenshots at 375, 768, and 1280px (never judge a downscaled image), the main interaction, console errors. Claude in Chrome is signed in, so check signed-out pages (landing, About, Donate) in a fresh Playwright context (`ignoreHTTPSErrors`) on `https://localhost:3000`. Save a screenshot of each visual change; list the paths.
- Copy: About is first person. Never claim "no analytics": Datadog RUM records page views, clicks, errors, and IP-based location.

## Commits

`commit` reads this section.

- Ships by PR: work on a branch (`issue-<n>` for an issue), open a PR with `gh pr create`, and never commit or push to `main`. CI runs on each PR. Turn on auto-merge with `gh pr merge --auto --merge` once the PR is open: `main` needs the checks and an approval, and the Claude review approves when no blocker is open. Never merge directly or with `--admin`.
- Types: `feat`, `fix`, `perf`, `refactor`, `test`, `docs`, `chore`. A plain dependency bump uses the subject `dependency bump`.
- Tests go with their code, including e2e specs and `e2e/mock-reddit`. `lib/reddit/schemas/generated.ts` and its `tests/fixtures/reddit/things` inputs go with the code needing them.
- Dependency changes in `package.json` and the lockfile get their own commit, unless added for a feature in the change. Other `package.json` edits go with the change that needs them.
- A file with two changes gets split: write a version with only the first change to the scratchpad, stage it with `git update-index --add --cacheinfo 100644,$(git hash-object -w /path/to/partial),path/in/repo`, commit, then `git add` the real file. For more than a few such files, group by feature and list the mixed files.
- Commits and tags are signed and must show Verified. Tags are `10.0.0` (no `v`), made with `git tag -s`. Moving a tag that has a release needs a force push, which the settings deny: ask Greg to run `git push origin +refs/tags/X:refs/tags/X`. Deleting the tag drafts the release. Don't rewrite history to sign old commits unless asked.
- Cite an outside reason if there is one: a Dependabot alert, a Node security release, a Reddit API change.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
