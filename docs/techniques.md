# Techniques

One heading per non-routine problem, one bullet per approach tried: its status, what was tried, the result, where, and who judged it. Read this before working on the same kind of problem. Add new approaches to the case they belong to.

Settled cases are in [docs/archive/techniques-phase-0.md](archive/techniques-phase-0.md): swipe back losing the scroll position (#836), long feeds and feed scrolling (#837, #845), translation on the device (#849), cards lining up with subgrid (#853), and Safari killing the page on a deep feed (#838).

## HDR photos and videos glare brighter than the page white in the feed (#848)

- **Adopted; brightness on an HDR screen not yet judged**: `dynamic-range-limit: standard` on `html`, which every image and video inherits, and `no-limit` on the gallery lightbox.
  - Result: Chromium and Playwright WebKit compute `standard` on feed, spoiler, post-page, and gallery-strip media and `no-limit` in the lightbox. `constrained` was not tried: MDN's compat data (8.1.13) lists it for Chrome only, while Safari 26 has `standard` and `no-limit`.
  - Where: branch `issue-848`. Judged by: Claude, scripted (computed values only).

## A reload of the feed (iOS dropping the tab, or a refresh) lands on page 1 at the top (#839)

- **Trial**: Save the post at the top of the screen and the fullname just before it to `sessionStorage` while scrolling appended pages (`useFeedSpot`). On a full load of the same URL (`navigate`, `reload`, or `back_forward`) within 30 minutes, `router.replace` to `?after=<that fullname>`, so the page starts with the post, then scroll to it. Checked with `e2e/feed-resume-check.ts` against `next dev` and `e2e/mock-reddit`.
  - Result: Chromium at 1280px and WebKit at 375px, light and dark: the post landed 0px below the header every run. Datadog RUM, 30 days: the one iOS load after a page died on screen (`previous.end: visible`) reported `navigate`, so a `reload`-only trigger would miss it. Not yet checked on a device.
  - Where: branch `issue-839`. Judged by: Claude, scripted.

## Swipe right from anywhere to go back, the page following the thumb (#847)

- **Adopted, pending the maintainer's device check**: Lead 1: stack drill-down from Chrome's guide. The post renders in an intercepting `@post` slot, over the still-rendered feed, in a fixed `scroll-snap-type: x mandatory` strip. The feed slides and dims on the strip's `scroll-timeline`. Snapping to the empty view calls `history.back()`.
  - Result: Light and dark: the post follows the thumb, the feed slides in behind, a 40% drag snaps back, a 65% drag goes back to the same `scrollY`, also after a comment sort, and vertical drags scroll the post and the feed separately. Galleries keep their sideways swipes. Reduced motion keeps the swipe without the slide. Safari on the simulator: same follow, snap back, and return to the same post in the feed. Open: with the slot in place, `next dev` reports uncached data on `/home` from Next's own frames, and an empty `@post/default.tsx` alone triggers it.
  - Where: branch `issue-847`. Judged by: Claude, scripted (`tools/qa/swipe-back.ts`, Chromium Android emulation with CDP touch; XCUITest drags in Safari on the iOS 27.2 simulator).
- **Inconclusive, not pursued**: Lead 2: a hand-built view transition scrubbed by the finger. Probe in Playwright WebKit (the probe script was not committed): `startViewTransition` whose update callback calls `history.back()` and waits two frames.
  - Result: The update callback timed out after 4 seconds: WebKit ran no `requestAnimationFrame` inside it, so `ScrollRestore` couldn't land before the new snapshot. `document.getAnimations()` listed no view-transition animations, though a hand-made `animate()` on `::view-transition-old(root)` paused and took `currentTime`. A cancelled swipe would also need `history.forward()`.
  - Where: branch `issue-847-lead3`. Judged by: Claude, scripted.
- **Kept as fallback**: Lead 3: show the page Next keeps hidden in `<main>` behind the moving page, pinned at its saved `scrollY`, and go back on release.
  - Result: The post followed the thumb and the feed showed behind it. React re-commits the hidden page mid-drag and puts back `display: none !important`; a `MutationObserver` lifts it again before the paint (30 unit tests pass). No browser run since that fix. A failed long drag in QA was the touch landing on the comment `TEXTAREA`, which the skip list ignores on purpose.
  - Where: branch `issue-847-lead3`. Judged by: Claude, scripted (Chromium Android emulation).

## Checking that design components work and still look right

- **Replaced**: Run every story 8 times: light and dark, desktop and phone, Chromium and WebKit.
  - Result: 4 CI jobs of 4 to 5 minutes each, plus installs. Of 23 failed Storybook jobs in the redesign, 12 failed only in WebKit, 7 in both browsers, 2 on a build error and 2 on a slow download. Each story now runs once in Chromium, and the few that depend on WebKit or a phone also run there.
  - Where: the reddit.com redesign, replaced in #895. Judged by: maintainer.
- **Rejected**: Compare stories with approved screenshots (506 files, macOS only).
  - Result: CI couldn't compare them, and pictures failed with no visible change: the report panel came out 480px or 481px wide, and photo pixels differed between runs. Loading images eagerly and aligning to whole pixels didn't fix the photos. The cause isn't known.
  - Where: the reddit.com redesign, removed in #895. Judged by: maintainer.

## Drawing a component so it matches reddit.com

- **Rejected**: Read the size, spacing and color off a screenshot.
  - Result: The first Tabs build put the underline in the wrong place, with the wrong spacing and colors, and had to be redone.
  - Where: the reddit.com redesign. Judged by: maintainer.
- **Adopted**: Open a saved copy of the page offline in Playwright, read each value with `getComputedStyle` and `getBoundingClientRect`, find the color's name in the page's CSS, then confirm against a screenshot's pixels.
  - Result: The underline, its hover state, the 32px spacing and the pill colors all came from reddit.com's own values. The gap between a label and its count isn't on any page we have, so 4px is our pick.
  - Where: fdf3cfa5, 4e34c88c. Judged by: maintainer.

## A menu that opens on its current row shows a focus ring after a tap in WebKit

- **Adopted**: Hide the ring when the menu opens, until a key is pressed. WebKit treats focus moved by script after a mouse or tap open as keyboard focus.
  - Result: Sort, time range and View open on the current choice, with a ring only for keyboard use.
  - Where: 108745a0. Judged by: Claude, scripted.

## Back goes to the wrong place around the full-screen picture viewer

- **Adopted**: Pass over an entry a closed viewer left, in the direction the reader was going, and keep the open picture's entry when the viewer's effects run again.
  - Result: Closing a picture on a loaded `#lightbox` address no longer goes back twice, and Back and Forward land on the right page.
  - Where: a78d97df, 795fad5c. Judged by: Claude, scripted.

## The "more" button disappears from long captions in newer WebKit

- **Adopted**: Cut the text with `-webkit-line-clamp` only, wherever a script compares `scrollHeight` with `clientHeight`.
  - Result: With the unprefixed `line-clamp`, the WebKit in Playwright 1.66 reports 40px for both heights. With only the prefixed property it reports 400px and 40px, so the button shows.
  - Where: 5ca32d51. Judged by: Claude, scripted.

## Reddit videos play without sound in Chrome

- **Replaced**: One `<video>` with two `<source>`s, the HLS stream first and the MP4 after it.
  - Result: Silent in Chrome. Reddit's MP4 has no sound track; only the HLS stream carries it.
  - Judged by: the owner, on a real post.
- **Adopted**: The `HlsVideoPlayer` island plays the HLS stream through hls.js. It retries a dropped connection, falls back to the MP4 from the same place when the stream fails, and goes back to the stream once the connection does. The player leaves loading and errors to the island (`ownsReload`).
  - Result: On the same post, Chrome plays a `blob:` source, unmuted, with 101,774 bytes of audio decoded after 6 seconds. WebKit plays it too, but doesn't report audio bytes, so sound there is not proven.
  - Where: `components/islands/hls-video-player.tsx`. Judged by: Claude, in Chrome and scripted.

## Off-screen skipping on the feed cards

- **Tried, left out**: `content-visibility: auto`, `contain-intrinsic-block-size: auto 40rem` (outside WebKit) and `contain: layout paint` on the post list items, as the old feed had ([docs/archive/techniques-phase-0.md](archive/techniques-phase-0.md)). The card's margins and hairline had to move into the item's padding so containment didn't clip them.
  - Result: no gain. `e2e/feed-scroll.ts perf` (Chromium at 4x, 200 posts), task time: 4437, 4645 and 4920ms without it, 6136 and 4555ms with it. Not measured on an iPhone, where the old feed's gain from `contain` was.
  - Where: the reddit.com redesign, not committed. Judged by: Claude, scripted.

## The first paint waits for too many style files (#894)

Median largest paint over HTTP/2 with slowed network, 5 runs, 10.0.0 / before / after: Home 1896/2056/1924 ms, post page 1860/2072/1932 ms, landing page 1560/1520/1432 ms. Over HTTP/1.1 the results jumped in steps and misled, so measure over HTTP/2, as the live site serves. Measure signed-out pages too: a value that helps Home can slow them.

- **Adopted**: no Reddit Mono font.
  - Result: with `requestCost` still at 5,000, Home went from 2056 to 2004 ms and About from 1452 to 1364 ms.
  - Where: #917. Judged by: Claude, scripted.
- **Adopted**: `cssChunking: { type: 'graph', requestCost: 60_000 }`, up from 5,000.
  - Result: without the font, Home went from 2004 to 1924 ms, but About went from 1364 to 1396 ms. With both changes, Home loads 16 style files instead of 32, signed-in pages paint 132 to 152 ms sooner and signed-out pages 56 to 88 ms. Home was 28 ms behind 10.0.0 in these 5 runs; 10 later runs put them level (below).
  - Where: #917, `next.config.ts`. Judged by: Claude, scripted.
- **Rejected**: `requestCost` 1,000,000.
  - Result: the same as 60,000 on Home, but signed-out pages load 31.5 KB of styles instead of 16.4 KB. About and Donate got slower than before the change.
  - Where: #917, replaced in review. Judged by: Claude, scripted.
- **Rejected**: `requestCost` 200,000.
  - Result: no gain over 60,000. Home 1936 ms against 1924, About 1396 ms at both, and signed-out pages load 17.8 KB of styles instead of 16.4 KB.
  - Where: #917, not committed. Judged by: Claude, scripted.
- **Rejected**: `weightDistribution` 1, tried with `requestCost` 1,000,000 and 200,000. 3 runs each.
  - Result: no gain. Home 1944 and 1948 ms, custom feeds 1600 and 1608 ms. `requestCost` 1,000,000 alone gave 1932 and 1588 ms. Not tried with 60,000.
  - Where: not committed. Judged by: Claude, scripted.
- **Rejected**: `inlineCss`.
  - Result: custom feeds painted at 988 ms, but Home took 4172 ms because its HTML grew to 256 KB compressed.
  - Where: not committed. Judged by: Claude, scripted.
- **Rejected**: load the search and activity rows with `import()` inside `renderPage` (`app/actions/feed.tsx`), to keep their styles out of Home.
  - Result: Home still loads the styles, now in 17 style files (10 blocking) instead of 16 (8 blocking). No gain: 1956 ms against 1952, median of 10 runs.
  - Where: #894, not committed. Judged by: Claude, scripted.
- **Rejected**: the same change, plus importing four small shared style files first in `app/(app)/layout.tsx`: `filter-box`, `scroll-top-button`, `tooltip` and `scroll-to-top`. They are merged into one file with the comment styles, and every signed-in page loads it.
  - Result: the merged file didn't change from the first try. No gain: 1968 ms against 1952, median of 10 runs.
  - Where: #894, not committed. Judged by: Claude, scripted.
- **Not tried**: send each icon once per page instead of every time it appears. Home's largest paint already matches 10.0.0, but its first paint is 80 ms slower.
  - Result: estimate only, up to 50 ms on Home.
  - Where: #894.

After #917, Home's largest paint is level with 10.0.0: 1952 ms against 1964, median of 10 runs. The first paint is 1576 ms against 1496. Other work was running on the machine for part of that test. The median of 5 runs for 10.0.0 moved by up to 100 ms from one test to the next, so use 10 runs or more to judge a smaller gap, with nothing else running.
