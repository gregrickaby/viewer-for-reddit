<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Reddit Viewer

Version 10 of [Reddit Viewer](https://github.com/gregrickaby/viewer-for-reddit), live at <https://reddit-viewer.com>. Version 9 (Mantine) is in tag `9.1.0`.

## Stack

Next.js 16 (App Router, Cache Components, PPR, typed routes, React Compiler) · React 19.3 · TypeScript (strict) · CSS Modules with cascade layers · Zod 4 · iron-session (sealed cookies) · sanitize-html · hls.js · Vitest 5 + Testing Library + happy-dom · Playwright · Oxlint + Stylelint + Oxfmt.

## Not what you know

- **Reddit API**: Reddit disabled unauthenticated REST in June 2026; all requests use `oauth.reddit.com` ([ADR 0001](docs/adr/0001-one-reddit-client.md)). Docs: <https://www.reddit.com/dev/api>.

## Commands

```bash
npm run check         # CSS types, typecheck, lint, unit tests, coverage. REQUIRED before done
npm run typecheck:clean # Typecheck HEAD plus your changes with no generated CSS types, as a clean clone and next build see it
npm run format        # Oxfmt (CI runs format:check)
npm run test:watch    # Vitest in watch mode
npm run test:e2e      # Playwright: builds and runs against e2e/mock-reddit (no credentials)
npm run storybook     # Storybook on port 6006
npm run test:storybook           # Every story, in all browsers and themes
npm run verify:component -- <name>  # One design component, once it's built
npm run verify:design # format:check, check, then test:storybook; run once at the end
npm run build         # Production build
```

**Secrets**: copy `.env.example` to `.env.local`. `lib/env.ts` validates them at startup, except `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` (Next reads it).

**Logging**: `lib/logger.ts` on the server, `datadogLogs.logger` in the browser, never `console`. [ADR 0003](docs/adr/0003-observability.md) says what may be logged; read it before adding a log.

## Architecture

- **Server-first.** The browser never fetches Reddit, and the app's own client code fetches only to upload a file: reads run in Server Components, writes in Server Actions (`app/actions/`). Client components are small islands (`components/islands/`).
- **One Reddit client** ([ADR 0001](docs/adr/0001-one-reddit-client.md)). Only `redditFetch()` (`lib/reddit/client.ts`) calls Reddit, except sign-in (`lib/auth/oauth.ts`), uploads (`lib/reddit/uploads.ts`), and the WebSocket that waits for a new media post (`lib/reddit/processing.ts`); callers validate with Zod and map to view models. Every read and write calls `requireAuth()`. Requests a page makes by itself run in `runInPlace`, which keeps the page when the session has ended ([ADR 0006](docs/adr/0006-pull-to-refresh.md)). Validate every name or id with `lib/reddit/names.ts` before it reaches an API path.
- **Design components only display.** Files in `components/design/` never read Reddit, fetch, or call an action: they take data and slots (`ReactNode`) as props. Lint enforces it. A new one goes in `components/design/<area>/`; the areas are listed in `docs/design-components.md`.
- **Failed reads** go through `handleReadError()` (`lib/reddit/read-errors.ts`).
- **Server Actions** validate input, run their work in `runAction()`, and return an `ActionResult`; nothing raw reaches the client. `docs/code-standards.md` (Errors) says which form helper to use.
- **Reddit HTML** reaches the page only as `SafeHtml` from `sanitizeRedditHtml()`, rendered by `RedditHtml`. Every media URL passes `safeMediaUrl()` / `safeLinkUrl()` (`lib/media/url.ts`).
- **Infinite scroll.** Feeds render the first page; the `InfiniteFeed` island appends pages that `loadMoreFeed` (`app/actions/feed.tsx`) renders. Previous and Next links stay in the HTML, Next inside `<noscript>`.
- **Live updates** ([ADR 0002](docs/adr/0002-live-updates-and-reddit-budget.md)). New polling uses `usePolling`. A client component or CSS module a Server Action renders first must also be imported by the page; only `npm run test:e2e` catches a miss.
- **Posts open over the page** ([ADR 0004](docs/adr/0004-posts-open-over-the-page.md)). A post opened in the app renders in the `@post` slot, first in `<main>`, through `PostStack`. On a touch screen it scrolls on its own, so window-scroll code uses `scrollRoot()`. Style the page under it through `<main>`'s other children, never `<main>`. A link to the post it's shown on sets `prefetch={false}`.
- **Install and self-update** ([ADR 0005](docs/adr/0005-install-and-self-update.md)). The service worker answers a failed page load with the offline screen and stores nothing; it never handles anything but page loads. `SERVICE_WORKER=off` removes it, and goes on BEFORE a rollback to a version without it.
- **Pull to refresh** ([ADR 0006](docs/adr/0006-pull-to-refresh.md)). A pull reads only the section shown (`Pulled`, `loadPulled`). A refused read keeps the screen, and typed text blocks a post pull. Press and hold is for feed posts only.
- **Uploads** ([ADR 0008](docs/adr/0008-uploads-go-through-this-server.md)). Files go browser, `/api/upload`, Reddit's bucket; posts name only sealed upload references.
- **URL state.** Sorts, cursors, tabs, and expanded comments live in the URL (`lib/url-state.ts`).
- **SEO.** Only `/`, `/about`, and `/donate` are indexable (`PUBLIC_PAGES` in `lib/site.ts`, used by `proxy.ts`, `app/robots.ts`, `app/sitemap.ts`). The signed-in shell is `noindex`. Site name, copy, and links live in `lib/site.ts`.

## Rules

Read `docs/code-standards.md` before writing or reviewing code. It covers TypeScript, modules, naming, comments, styles, errors, tests, writing.

Never:

- Fetch from the client, except to upload a file, or call Reddit outside the one client and its exceptions (Architecture).
- Use the `NEXT_PUBLIC_` env prefix.
- Render HTML with `dangerouslySetInnerHTML` outside `RedditHtml` and the root layout's theme script.
- Commit plans. Keep them in the scratchpad or `.plans/` (gitignored).

Always:

- Keep links and forms working without JavaScript where they do now.
- Follow `docs/code-standards.md` writing rules for UI copy, docs, and commits.

Ask before changing the auth flow or adding dependencies.

## Design

The design follows [reddit.com](https://www.reddit.com) first, then Reddit's [brand guidelines](https://reddit.lingoapp.com/k/Brand-foundation-oYYL4W) for anything reddit.com doesn't answer. Approved values live in `app/styles/design-tokens.css` (space and radius tokens in `app/styles/tokens.css`, shown in Storybook under Foundations/Spacing and Foundations/Corners) and Storybook ([ADR 0007](docs/adr/0007-design-rules.md)).

- Don't guess. Build from the approved values. For anything they don't cover, do what reddit.com does, then check the guidelines. If neither answers it, stop and ask. Using an approved token for a new purpose, or choosing a size, is your pick: list it, and ask before the PR is ready.
- When you show the owner a look or ask about one, mark each value as measured (name the page or file) or as your pick. Never say it matches reddit.com without a measurement. Show it with Storybook links, never a page built to preview it.
- Never change an approved value, for contrast or any other reason, without asking.
- reddit.com decides how it looks. Chrome's [Modern Web Guidance](https://developer.chrome.com/docs/modern-web-guidance) decides how it's built: run the `modern-web-guidance` skill before writing HTML, CSS or client-side JS, and use the fallbacks it gives for features that aren't Baseline Widely available. It's required: if it can't run, stop and tell the owner instead of building without it.
- When the two conflict on something people can see, match reddit.com and say so in the report.
- A design rule that's been stated is settled. Apply it everywhere it's written, including over older decisions, without asking again, and report what changed.

## Testing

Unit tests live in `tests/unit/`; `docs/code-standards.md` covers how to write them and the helpers. Every design component has stories with `play` functions.

Read `docs/design-components.md` before you add or change a design component or a story. Two rules from it: approved screenshots change only after the owner approves, and while building, run only that component's stories in one browser.

## Definition of done

Work on a branch up to date with `main`; `npm run format:check`, `npm run check` and `npm run typecheck:clean` pass, and `npm run test:storybook` too when a design component or story changed. CI runs on each PR and each push to `main`. Changes to only Markdown, `docs/`, or `.claude/` skip `npm run test:e2e` and Storybook.

## Deploy

Coolify (Railpack) builds `main` and runs `npm start` on port 3000, with a health check on `/api/health`. Keep the `dd-trace` preload in `npm start` ([ADR 0003](docs/adr/0003-observability.md)). Requests reach the origin only through a Cloudflare Tunnel.

## Decisions

Architecture decision records live in `docs/adr/`, from `docs/adr/template.md`, named `NNNN-short-slug.md`. Write one for a new decision that future work must respect, and link it here; `tests/unit/adr.test.ts` fails until you do. When a decision replaces another, update the old record in place instead of adding a superseding one. Read a record before changing what it covers.

## Review

Local reviews and the GitHub review both follow [docs/review.md](docs/review.md), on top of the rules above, this section and `docs/code-standards.md`. The GitHub review runs when a PR opens, gets a push, reopens or leaves draft. Comment `@claude review` for another pass, and answer its comments like any other. Details: `docs/shipping.md`.

- Review `.ts`, `.tsx`, and `.css`. Skip `*.module.css.d.ts`, `coverage/`, `test-results/`. Review the inputs and scripts behind `lib/reddit/schemas/generated.ts`, not the file.
- Reddit budget: flag new calls per render, per poll, or per list item, and calls that could reuse data the page already has.
- Boundaries: deleted or removed posts and comments, suspended users, private, quarantined, NSFW subreddits, empty listings, the last page of a cursor, null oembed fields, expired sessions, rate-limit responses. Before trusting a date, count, or format, grep `lib/format.ts`.
- ADR 0002's rules hold (page imports, `usePolling`). A new indexable page is in `PUBLIC_PAGES`.
- Error handling covers rejected Server Action promises in islands.
- Auth: report a needed flow change as a Blocker for the user.
- Local review only: every Blocker, Suggestion, and Nit fails it. Fix them and re-review until a round is clean.
- Checks (local review only): see Definition of done.
- QA (local review only): light and dark, real-size screenshots at 375, 768, and 1280px (never judge a downscaled image), the main interaction, console errors. Check signed-out pages (landing, About, Donate) in a fresh Playwright context (`ignoreHTTPSErrors`) on `https://localhost:3000`. Save a screenshot of each visual change; list the paths.
- Copy: About is first person. Never claim "no analytics": Datadog RUM records page views, clicks, errors, and IP-based location.

## Commits

`commit` reads this section.

- Ships by PR: work on a branch (`issue-<n>` for an issue), open a PR with `gh pr create`, and never commit or push to `main`. CI runs on each PR. Turn on auto-merge with `gh pr merge --auto --merge` once the PR is open: `main` needs the checks and an approval, and the Claude review approves when no blocker is open. Never merge directly or with `--admin`.
- Types: `feat`, `fix`, `perf`, `refactor`, `test`, `docs`, `chore`. A plain dependency bump uses the subject `dependency bump`.
- Tests go with their code, including e2e specs and `e2e/mock-reddit`. `lib/reddit/schemas/generated.ts` and its `tests/fixtures/reddit/things` inputs go with the code needing them.
- Dependency changes in `package.json` and the lockfile get their own commit, unless added for a feature in the change. Other `package.json` edits go with the change that needs them.
- A file with two changes gets split, and tags have their own steps: `docs/shipping.md`.
- Commits and tags are signed and must show Verified. Don't rewrite history to sign old commits unless asked.
- Cite an outside reason if there is one: a Dependabot alert, a Node security release, a Reddit API change.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Storybook

For every change to how the UI looks (you create, change, or delete a component, story, style, theme, or design token), follow these steps in order. First invoke the Storybook skills of steps 1 and 2, before you edit any file. Then follow each skill at its step. The skills are in `.agents/skills/<name>/SKILL.md`.

1. `/component-docs`: look up the components to reuse, with their props and usage examples, before you edit any file.
2. `/write-stories`: every component you create or change gets stories, written with the current best practices for this Storybook version and this project. This repo differs from the skill in two ways: every story file sets `title: '<Level>/<Name>'`, and imports `preview` from `@/.storybook/preview`.
3. Run stories with the commands in `docs/design-components.md` (Stories), not `npx storybook tools test run`.
4. ALWAYS inform the user about the `/ui-review` skill after a change the user can see: "Use the /ui-review skill to see the changed components in Storybook"
