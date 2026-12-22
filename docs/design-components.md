# Design components and stories

Read this before you add or change anything in `components/design/` or a story. `AGENTS.md` has the short rules.

## Imports

Lint stops files in `components/design/` importing `@/app/*`, `@/lib/reddit/*`, `@/lib/auth/*`, `@/lib/actions/*` and `@/components/islands/*` (types and `await import()` included, `./../x` paths too), and using `fetch`, `XMLHttpRequest`, `EventSource` or `WebSocket`. Page stories and the `story/page-frame.tsx` and `story/page-thread.tsx` helpers may import the app's page stylesheets and `post-stack`. Inline `import('…').Type` annotations are banned repo-wide. Only stories, `components/design/story/` and tests may import `components/design/story/`. Format counts and dates with `lib/format.ts`.

A new component goes in `components/design/<area>/` (`post`, `media`, `comments`, `feed`, `community`, `people`, `search`, `live`, `settings`, `shell`, or `ui` for the rest), with its styles and stories (pictures come once its look is approved); its unit test goes in `tests/unit/design/<area>/<name>.test.tsx`. That is the name `npm run verify:component -- <name>` looks for (`tools/lib/cli.ts`). Give the component, each prop, and each story a `/** */` comment, with `@summary` on the component and on each story. Storybook builds its docs from these comments; match what existing components do. Name a size prop `size`: a control takes names (`default`, `xs`, `sm`, `lg`), and a picture or icon takes pixels (`<Avatar size={32}>`).

## Commands

```bash
npm run storybook     # Storybook on port 6006
npm run storybook:build          # Static Storybook build
npm run test:storybook           # Every story, in all browsers and themes (see Stories)
npm run test:storybook:update    # Rewrites the approved screenshots, only after the owner approves the change
npm run test:storybook:coverage  # Coverage of components/design from the stories (Chromium, light)
npm run verify:component -- <name> [--repeat N]  # A design component: its unit tests, then every story file that shows it, in all browsers; --repeat N adds N WebKit runs
npm run verify:design # format:check, check, then test:storybook; stops at the first failure
npm run story:shots -- <story-id>... [--out dir]  # Pictures of stories from the running Storybook (port 6006, or STORYBOOK_PORT or --port); a failed story exits 1
```

## Stories

A story a person opens never leaves the state it's named for, with real content: no placeholder players, a preview picture that matches its video, and no cover opened or media started while it loads. Wrap steps that change the screen (press play, reveal a cover, turn a page) in `interact()`, and add a hidden twin story (`!dev`) that turns it on with `withMoves` or `{interactive: true}`. The exceptions: GIF stories autoplay, and Video player and Video controls stories may operate the player to reach the state they're named for.

The sidebar follows atomic design. An atom can't be split into smaller design components, a molecule combines a few parts for one job, and an organism is a full section of a screen.

- Title: `Level/Component`, no folders. A component split over several story files gets one flat title each, starting with the component's name (`Post card`, `Post card covers`).
- Order: levels as listed in `.storybook/categories.ts`, components A to Z, the docs page first, stories A to Z. The main story goes first in the file, because the docs page shows it as the example.
- A visible story shows a state someone would want to look at. A story that only tests behavior, a width, a longer string or a mix of states already shown is hidden with `tags: ['!dev', '!autodocs', '!manifest']`; it still runs as a test.
- One "All states" story replaces separate disabled, hover and pressed ones when they fit in one picture.
- Names: short, sentence case, not repeated in a component, and not repeating the component's name.
- A story with an approved picture keeps its render and its `expectApprovedLook` name; changing its title or display name is safe.

Every design component has stories with `play` functions (a part used only inside another component is covered by that component's stories), and `npm run test:storybook` runs them in Chromium and WebKit, at desktop and phone (390x739, touch) sizes, in light and dark. Axe violations and any `console.error` fail a story; color contrast stays under Incomplete because the colors match reddit.com. Color assertions use `byTheme()` from `components/design/story/play.ts`, and tap areas use `expectTapArea()`. The Storybook sidebar's test widget runs Chromium in light only.

The approved atoms also match screenshots (`expectApprovedLook()`, baselines in `components/design/<area>/__screenshots__/`, Chromium on desktop, light and dark). A new component's stories get no `expectApprovedLook()` until the owner approves the look in Storybook; then add the call and save the baselines. They are macOS baselines because the design uses the device font, so the comparison is skipped everywhere else, CI included. While building a design component, run only its own stories in one browser: `npx tsx tools/story-lock.ts vitest run --project=storybook-light-desktop-chromium --update=none components/design/<area>/<name>`. Run `npm run verify:component -- <name>` once it's built, and `npm run verify:design` once at the end. Story runs started by these commands and by `test:storybook` take turns on the machine, so a busy Mac doesn't time them out; the update and coverage scripts don't wait. A missing baseline fails `npm run test:storybook`; update baselines with `npm run test:storybook:update` only after the owner approves the change. It always rewrites every story's picture, even with a file name after it, so check `git status` and restore any picture outside the approval. When a picture fails, look at its diff image once: if only sample photos or avatars differ, and nobody can see it, name the picture in the report and move on. Don't rerun, resave or look for the cause. Any other difference is a real failure.
