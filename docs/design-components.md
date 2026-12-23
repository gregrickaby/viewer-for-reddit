# Design components and stories

Read this before you add or change anything in `components/design/` or a story. `AGENTS.md` has the short rules.

## Imports

Lint stops files in `components/design/` importing `@/app/*`, `@/lib/reddit/*`, `@/lib/auth/*`, `@/lib/actions/*` and `@/components/islands/*` (types and `await import()` included, `./../x` paths too), and using `fetch`, `XMLHttpRequest`, `EventSource` or `WebSocket`. Page stories and the `story/page-frame.tsx` and `story/page-thread.tsx` helpers may import the app's page stylesheets and `post-stack`. Inline `import('…').Type` annotations are banned repo-wide. Only stories, `components/design/story/` and tests may import `components/design/story/`. Format counts and dates with `lib/format.ts`.

A new component goes in `components/design/<area>/` (`post`, `media`, `comments`, `feed`, `community`, `people`, `search`, `live`, `settings`, `shell`, or `ui` for the rest), with its styles and stories; its unit test goes in `tests/unit/design/<area>/<name>.test.tsx`. Give the component, each prop, and each story a `/** */` comment, with `@summary` on the component and on each story. Storybook builds its docs from these comments; match what existing components do. Name a size prop `size`: a control takes names (`default`, `xs`, `sm`, `lg`), and a picture or icon takes pixels (`<Avatar size={32}>`).

## Commands

```bash
npm run storybook     # Storybook on port 6006
npm run storybook:build          # Static Storybook build
npm run test:storybook           # Every story once, plus the `webkit` stories in WebKit (see Stories)
npm run test:storybook:coverage  # Coverage of components/design from the stories (Chromium, light)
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

Every design component has stories with `play` functions (a part used only inside another component is covered by that component's stories), and `npm run test:storybook` runs each one once: Chromium, desktop size, light. Stories tagged `webkit` also run in WebKit at phone size (390x739, touch). Tag a story only when what it checks can differ there, such as video, menus, scrolling, or a control that only shows on a phone. Axe violations and any `console.error` fail a story; color contrast stays under Incomplete because the colors match reddit.com. Tap areas use `expectTapArea()` from `components/design/story/play.ts`, in a story tagged `webkit`. The Storybook sidebar's test widget runs the Chromium project.

A story check covers what only a real browser shows: focus, popovers, scrolling, media, computed styles. When a unit or E2E test can make the check, put it there and don't repeat it in the story.

Looks are reviewed in Storybook. Open a story in light, dark and at phone size before you send its link. While building a component, run only its own stories: `npx tsx tools/story-lock.ts vitest run --project=storybook-chromium components/design/<area>/<name>`. CI runs the full set. Story runs take turns on the machine, so a busy Mac doesn't time them out; the coverage script doesn't wait.
