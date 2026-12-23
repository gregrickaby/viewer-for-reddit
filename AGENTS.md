<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Reddit Viewer

[Reddit Viewer](https://github.com/gregrickaby/viewer-for-reddit), live at <https://reddit-viewer.com>.

## Stack

Next.js 16 (App Router, Cache Components, PPR, typed routes, React Compiler) · React 19.3 · TypeScript (strict) · CSS Modules with cascade layers · Zod 4 · iron-session (sealed cookies) · sanitize-html · hls.js · Vitest 5 + Testing Library + happy-dom · Playwright · Oxlint + Stylelint + Oxfmt.

## Not what you know

- **Reddit API**: all requests are authenticated, on `oauth.reddit.com` ([ADR 0001](docs/adr/0001-one-reddit-client.md)).

## Commands

```bash
npm run check           # CSS types, typecheck, lint, tests, coverage. REQUIRED before done
npm run typecheck:clean # As a clean clone sees it
npm run format          # CI runs format:check
npm run test:watch
npm run test:e2e
npm run storybook
npm run test:storybook  # Every story, plus `webkit` ones
npm run build
```

**Secrets**: copy `.env.example` to `.env.local`. `lib/env.ts` validates all but `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`.

**Logging**: `lib/logger.ts` on the server, `datadogLogs.logger` in the browser, never `console`. Read [ADR 0003](docs/adr/0003-observability.md) before adding a log.

## Architecture

- **Server-first.** The browser never fetches Reddit; client code fetches only to upload a file. Reads run in Server Components, writes in Server Actions.
- **One Reddit client** ([ADR 0001](docs/adr/0001-one-reddit-client.md)). Only `redditFetch()` calls Reddit, apart from the ADR's exceptions. Validate responses with Zod and map to view models. Every read and write calls `requireAuth()`, except link cards. Check every name or id with `lib/reddit/names.ts` before it reaches an API path.
- **Design components only display**: `components/design/` never reads Reddit, fetches, or calls an action.
- **Failed reads** go through `handleReadError()`.
- **Server Actions** validate input, work in `runAction()`, and return an `ActionResult`; nothing raw reaches the client.
- **Reddit HTML** reaches the page only as `SafeHtml` from `sanitizeRedditHtml()`, rendered by `RedditHtml`. Every media URL passes `safeMediaUrl()` / `safeLinkUrl()` (`lib/media/url.ts`).
- **Infinite scroll** keeps Previous and Next links in the HTML, Next inside `<noscript>`.
- **Live updates** ([ADR 0002](docs/adr/0002-live-updates-and-reddit-budget.md)). Poll with `usePolling`. A page imports any client component or CSS module a Server Action renders first. An action that changes a page calls `refresh()` or records it in `components/islands/kept.tsx`.
- **Posts open over the page** ([ADR 0004](docs/adr/0004-posts-open-over-the-page.md)). Window-scroll code uses `scrollRoot()`. Style the page under a post through `<main>`'s other children, never `<main>`. A link to the post it's shown on sets `prefetch={false}`.
- **Install and self-update** ([ADR 0005](docs/adr/0005-install-and-self-update.md)). The service worker stores nothing. Deploy `SERVICE_WORKER=off` BEFORE a rollback to a version without the worker.
- **Pull to refresh** ([ADR 0006](docs/adr/0006-pull-to-refresh.md)). A request a page makes by itself runs in `runInPlace`, so an ended session keeps the page. Press and hold is for feed posts only.
- **Uploads** ([ADR 0008](docs/adr/0008-uploads-go-through-this-server.md)). Posts name only sealed upload references.
- **Link cards** ([ADR 0009](docs/adr/0009-link-cards.md)). The app-only token only reads posts for cards.
- **URL state.** Sorts, cursors, tabs, and expanded comments live in the URL (`lib/url-state.ts`).
- **SEO.** Only `PUBLIC_PAGES` (`/`, `/about`, `/donate`, `/subreddit-viewer`, `/reddit-image-viewer`) are indexable; the signed-in shell is `noindex`.

## Rules

Read `docs/code-standards.md` before writing or reviewing code, UI copy, docs or commits.

Never:

- Use the `NEXT_PUBLIC_` env prefix.
- Render HTML with `dangerouslySetInnerHTML` outside `RedditHtml` and the root layout's theme script.
- Commit plans. Keep them in the scratchpad or `.plans/` (gitignored).

Keep links and forms working without JavaScript where they do now. Ask before changing the auth flow or adding dependencies.

## Design

Follow [reddit.com](https://www.reddit.com) first, then Reddit's [brand guidelines](https://reddit.lingoapp.com/k/Brand-foundation-oYYL4W). Approved values live in `app/styles/design-tokens.css`, `tokens.css` and Storybook ([ADR 0007](docs/adr/0007-design-rules.md)).

- Don't guess. Use approved values; else do what reddit.com does, then check the guidelines; else stop and ask. An approved token on a new purpose, or a size you chose, is your pick: list it and ask before the PR is ready.
- Showing the owner a look, mark each value as measured (name the page or file) or your pick. Never say it matches reddit.com unmeasured. Show Storybook links, never a preview page, and open each story first.
- Never change an approved value, even for contrast, without asking.
- reddit.com decides looks; Chrome's [Modern Web Guidance](https://developer.chrome.com/docs/modern-web-guidance) decides the build. Run the `modern-web-guidance` skill before writing HTML, CSS or client JS, with its fallbacks for features not Baseline Widely available. If it can't run, stop and tell the owner; never build without it.
- On a visible conflict, match reddit.com and report it.
- A stated design rule is settled: apply it everywhere, even over older decisions, without asking again, and report changes.

## Testing

Read `docs/design-components.md` before adding or changing a design component or story.

## Definition of done

The branch is up to date with `main`; `npm run format:check`, `npm run check` and `npm run typecheck:clean` pass. Before a push, run the E2E specs and stories the change touches.

## Deploy

Keep the `dd-trace` preload in `npm start`. Details: `docs/shipping.md`.

## Decisions

Write an ADR (`docs/adr/NNNN-short-slug.md`, from `template.md`) for a decision future work must respect, and link it here. Update a replaced one in place. Read a record before changing what it covers.

## Review

Local and GitHub reviews follow [docs/review.md](docs/review.md), the rules above and this section.

- Review `.ts`, `.tsx`, and `.css`. Skip `*.module.css.d.ts`, `coverage/`, `test-results/`. For `lib/reddit/schemas/generated.ts`, review its inputs and scripts.
- Boundaries: deleted or removed posts and comments, suspended users, private, quarantined, NSFW subreddits, empty listings, the last page of a cursor, null oembed fields, expired sessions, rate-limit responses. Before trusting a date, count, or format, grep `lib/format.ts`.
- Auth: report a needed flow change as a Blocker for the user.
- Local review only: every Blocker, Suggestion, and Nit fails it. Fix and re-review until a round is clean.
- Checks (local review only): see Definition of done.
- QA (local review only): light and dark, real-size screenshots at 375, 768, 1280px (never judge a downscaled one), main interaction, console errors. Signed-out pages (landing, About, Donate): fresh Playwright context (`ignoreHTTPSErrors`), `https://localhost:3000`. Save and list a screenshot of each visual change.
- Copy: About is first person. Never claim "no analytics": Datadog RUM records page views, clicks, errors, and IP-based location.

## Commits

`commit` reads this section.

- Ships by PR: work on a branch (`issue-<n>` for an issue), open a PR with `gh pr create`, and never commit or push to `main`. Turn on auto-merge with `gh pr merge --auto --merge` once the review of the last push is in and each finding is fixed or answered: the Claude review approves with suggestions open. Before another push, run `gh pr merge --disable-auto`. Never merge directly or with `--admin`.
- On a long branch, push at least daily and comment `@claude review` after each finished screen: a draft gets no automatic review.
- Types: `feat`, `fix`, `perf`, `refactor`, `test`, `docs`, `chore`. A plain dependency bump uses the subject `dependency bump`.
- Before committing, read "Grouping commits", "Split a file with two changes" and "Tags" in `docs/shipping.md`.
- Commits and tags are signed and must show Verified. Don't rewrite history to sign old commits unless asked.
- Cite an outside reason if there is one: a Dependabot alert, a Node security release, a Reddit API change.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Storybook

For any UI look change (component, story, style, theme, token), do these in order. Load the step 1 and 2 skills (`.agents/skills/<name>/SKILL.md`) before editing any file.

1. `/component-docs`: find components to reuse.
2. `/write-stories`: every component you create or change gets stories. Unlike the skill, every story file here sets `title: '<Level>/<Name>'` and imports `preview` from `@/.storybook/preview`.
3. Run stories with the commands in `docs/design-components.md` (Stories), not `npx storybook tools test run`.
4. After a visible change, tell the user: "Use the /ui-review skill to see the changed components in Storybook"
