# Techniques: settled before the redesign

Moved from `docs/techniques.md` on 2026-12-18. Same format. Read a case before working on the same kind of problem.

## Swipe back from a post lands at the top of the feed in Safari on iPhone (#836)

- **Superseded by the device runs**: Reproduce with `history.back()` in Playwright WebKit (iPhone and desktop) and Chromium against `next dev` and `e2e/mock-reddit`: one trip, six round trips, 45 seconds on the post.
  - Result: Restored the spot in every run. At `popstate` the feed was already full height, so WebKit did not restore early.
  - Where: branch `issue-836`. Judged by: Claude, scripted.
- **Superseded by the device runs**: Datadog RUM, iOS views, 7 days: feed views that follow a post view with no tap before them.
  - Result: 20 of 22 kept the spot; 2 landed near the top as in-app route changes with the feed still tall, so neither a reload nor route eviction. Next step: Safari Web Inspector on the device, or the iOS Simulator.
  - Where: branch `issue-836`. Judged by: Claude.
- **Done**: Safari 27.2 on an iPhone over the cable (`safaridriver`), against `next dev` and `e2e/mock-reddit`, logging scroll, history, focus, and view transition calls.
  - Result: Lost the spot every time: `history.back()`, WebDriver Back, a real swipe, and the `← Home` link. The feed comes back full height at y=0 with no scroll call from the page. Ruled out: the saved spot at `pushState` (it was right), Next's `replaceState` after the return, view transitions, and a short page clamping the scroll. Safari 26 in the iOS Simulator restored the spot.
  - Where: branch `issue-836`. Judged by: Claude, scripted; maintainer swiped by hand.
- **Adopted**: Save `scrollY` per Navigation API entry on `navigate`, restore it on a `traverse` once the page is tall enough (`ScrollRestore` island).
  - Result: Back on the iPhone landed on the same post in every run. Ignore `replace` events: Next replaces the entry right after a return, while the post is still on screen. Wait until React renders the returned-to route (`usePathname`, `useSearchParams`): history moves first, and a long post would take the scroll.
  - Where: branch `issue-836`. Judged by: Claude, scripted on the iPhone.

## Long feeds (200 posts) don't scroll like a native app (#837)

- **Adopted outside WebKit**: `content-visibility: auto` with `contain-intrinsic-block-size: auto 40rem` on feed posts, measured with `e2e/feed-scroll.ts` against `next dev` and `e2e/mock-reddit`.
  - Result: Chromium at 4x throttle: main-thread time on a scroll through 200 posts fell from about 16s to 6.5s, p95 frame from 33ms to 17ms. No jumps, even after skipping posts. Lazy images start 1284px ahead instead of 2994px. Positions read from skipped posts can be stale, and scroll anchoring moves `scrollY` as nearby posts render, so e2e specs pick posts with `elementFromPoint` and read `scrollY` once it settles.
  - Where: branch `issue-837` (#846). Judged by: Claude, scripted; maintainer chose to leave WebKit out.
- **Rejected** (in WebKit): The same rule, forced on in Playwright WebKit 27.2.
  - Result: Lazy images started 62px below the viewport instead of 803px, observers inside skipped posts fired only on screen (players attach late), and after skipping unrendered posts, scrolling up shifted the page 160px. Left out with `@supports not (hanging-punctuation: first)`. iPhone smoothness is #845.
  - Where: branch `issue-837` (#846). Judged by: Claude, scripted.

## Translate posts and comments on the device (#849)

- **Adopted**: Swap the text nodes of an item's `data-translate` regions one by one with Chrome's `Translator`, after `LanguageDetector` runs as the item nears the viewport (only when its model is already `available`). Checked with `tools/qa/translate.ts` against `next dev` and `e2e/mock-reddit`.
  - Result: Headless Chrome 159 translated a Spanish post and comment to English and back, links intact; WebKit rendered nothing. A sentence split by a link translates as fragments ("for free this link Starting at nine"). Headless Chrome reports `LanguageDetector` as `unavailable` even with component updates on, so the script stubs the detector; `Translator` downloads its model only without Playwright's `--disable-component-update` and in a kept profile.
  - Where: branch `issue-849`. Judged by: Claude, scripted.

## Side-by-side public page cards don't line up when one card's text wraps (#853)

- **Rejected**: `grid-template-rows: subgrid` on `.card` spanning 4 rows, last child `grid-row-end: -1` to fill the rows a shorter card leaves over.
  - Result: With an auto start, `grid-row-end: -1` places the child in the last row only, so the empty rows' gaps made cards 32px taller.
  - Where: branch `issue-853`. Judged by: Claude, scripted.
- **Adopted**: Same span, with the last child starting at its own line (`grid-row: 2 / -1`, `3 / -1`); `.step` spans 2; `.cardAction` gets `align-self: start`; all inside `@supports (grid-template-rows: subgrid)`.
  - Result: Every grid on `/`, `/donate`, and `/about` lines up at 768 and 1280px, also with one title lengthened. At 375px every card box and screenshot is byte-identical to before. Without `align-self: start`, short pills stretch to a two-line neighbor's height.
  - Where: branch `issue-853`. Judged by: Claude, scripted.

## Feed scrolling on iPhone doesn't feel native (#845)

- **Adopted as the score**: Score a scripted flick: from the top at 7.2px/ms until 200 posts and the bottom are on screen, recording every `requestAnimationFrame` interval (`npx tsx e2e/feed-scroll.ts frames`, `e2e/safari-device.ts` on the iPhone). Warm loads all 200 posts first; cold appends pages mid-flick. Against `next dev` and `e2e/mock-reddit`.
  - Result: Scrolling from script runs on the main thread, so this scores the page's rendering work per frame, not the browser's momentum scroll. On the iPhone the page renders at 60Hz at rest (median interval 17ms on an iPhone 16 Pro, Safari 27.2): WebKit caps page rendering at 60Hz on ProMotion screens unless "Prefer Page Rendering Updates near 60fps" is off ([WebKit bug 290671](https://bugs.webkit.org/show_bug.cgi?id=290671)), while scroll updates reach the UI process at 120Hz ([bug 304189](https://bugs.webkit.org/show_bug.cgi?id=304189)). Safari has no long animation frames, so script attribution comes from Chromium only. Baseline, Chromium at 4x: warm 0 to 2 dropped frames a run, cold 52 to 82 with 6 to 8 frames over 50ms. iPhone: warm 13 to 73, cold 48 to 108 with 7 to 14 over 50ms.
  - Where: branch `issue-845`. Judged by: Claude, scripted.
- **Adopted**: Render each appended page in `startTransition` (`InfiniteFeed`).
  - Result: Chromium cold at 4x: dropped frames 67 to 82 a run fell to 13 to 16, the worst frame from 150 to 200ms to 50 to 67ms, blocking time from about 500ms to under 10ms. React renders a transition in slices and yields between them; before, `performWorkUntilDeadline` held each page in one long task. Warm runs don't append, so they didn't change. Rendering in slices finishes later, so the flick waited at the bottom about 3 times as often.
  - Where: branch `issue-845`. Judged by: Claude, scripted.
- **Adopted**: Start loading the next page of posts 2000px ahead instead of 1000px.
  - Result: Brought the waiting at the bottom back to the baseline's level in Chromium. With the transition, Chromium cold at 4x dropped 12 to 25 frames a run (light and dark) with 1 to 3 over 50ms. iPhone cold: 44 to 53 dropped with 1 or 2 over 50ms (was 48 to 108 and 7 to 14), and every run finished in about 18s (was 18 to 32s, mostly waiting for pages). A reader who scrolls on loads the same pages, only sooner. Lists of shorter rows (search results, saved and profile items) keep 1000px: there a 2000px margin can reach the sentinel on load and fetch page 2 before anyone scrolls. What's left in Chromium's long frames is decoding the Server Action's stream.
  - Where: branch `issue-845`. Judged by: Claude, scripted.
- **Adopted**: `contain: layout paint` on every feed post, so WebKit gets the containment without `content-visibility`'s skipping.
  - Result: iPhone warm, light, back to back: 51 to 53 dropped frames a run fell to 37 to 40, p95 from 25ms to 22 to 23ms. Dark wasn't measured on the iPhone. Chromium is unchanged: `content-visibility: auto` already implies it. Lazy images still start 803px ahead in WebKit and 1284px in Chromium, and `jump` finds no shift in either engine.
  - Where: branch `issue-845`. Judged by: Claude, scripted on the iPhone.

## Mobile Safari kills the page when a reader taps a post deep in a feed (#838)

- **Adopted as the score**: Score the tap with `e2e/feed-memory.ts`: Playwright WebKit at dpr 3 loads a feed of 25 or 75 posts of 1080x1350 photos and 720x1280 clips, taps the post nearest the top, and samples the content process's `footprint` every 100ms for 4s, as `asis` and with `startViewTransition` deleted (`novt`). macOS only; against `next dev` and `e2e/mock-reddit`.
  - Result: Before the fix, the tap added 1,099MB at 75 posts and 348MB at 25, and `novt` added none, so the transition was the cost.
  - Where: 23a6b38e. Judged by: Claude, scripted.
- **Rejected as the lever**: Point every feed image at a 1x1 GIF just before the tap (`noimages`) to free decoded bitmaps.
  - Result: Freeing the images saved about 30MB at 1x, against about +150MB for the transition at the same scale. The cost was the snapshot, not the photos.
  - Where: 23a6b38e. Judged by: Claude, scripted.
- **Adopted**: `PageTransition` is `<ViewTransition default="none">`, which names nothing; `base.css` slides `::view-transition-old(root)` and `new(root)` under `:root:active-view-transition-type(nav-forward\|nav-back)`. Before, `enter` and `exit` named the whole page, and WebKit snapshotted a 369x60,287px element.
  - Result: `asis` open delta at dpr 3, two runs each: +0MB and +0MB at 75 posts, +12MB and +14MB at 25 (`novt`: +0, +0, +9, +12), from +1,099MB and +348MB. `getAnimations()` shows `slide-x` on `::view-transition-old(root)` and `new(root)` for `nav-forward` (post title tap) and `nav-back` (`BackLink`) in WebKit. Chromium lists only `old(root)` (`new(root)` computes `fade, slide-x` but `getAnimations()` omits it). Those numbers are from before touch emulation and are superseded by the next two rows.
  - Where: 06313b83. Judged by: Claude, scripted.
- **Adopted as the score** (scored on a touch device (`hasTouch`, `isMobile`, only new WebKit content processes read) after #869 opened posts over the feed): `e2e/feed-memory.ts --tap=post` and `--tap=sub` (a tap on the post's subreddit link, a `nav-forward` to a full page) on `origin/main` (333a3fac) and on this branch.
  - Result: 75 posts, dpr 3, two runs each, `asis` open delta. Post tap, `main`: +24MB and +288MB (one outlier; `novt` +12, +29); this branch: +12MB and +0MB (`novt` +17, +9). Post tap keeps the feed in the page (80 posts still in the DOM), so it opens over it. Subreddit tap, `main`: +1,045MB and +1,031MB (`novt` +0, +0); this branch: +1MB and +0MB (`novt` +0, +0). Back to the feed after either: +0 to +18MB.
  - Where: 5e1b46a9. Judged by: Claude, scripted.

## A sort change named the whole feed: `ContentReveal` set `name` and `share="auto"`

- **Adopted**: `ContentReveal` is `<ViewTransition default="none" key={contentKey}>` with no `name`, `enter`, or `share`, so the root crossfades; the other callers (search, saved, profile, comment tree) lost their names too.
  - Result: `--variants=sort` at 75 posts, dpr 3, touch: +401MB and +391MB before, +7MB and +4MB after, with each run waiting for the sort URL (d915e289). `getAnimations()` after a sort tap in WebKit lists `fade-out` on `::view-transition-old(root)` and `fade-in` on `::view-transition-new(root)`. Subreddit tap then back to the feed on this branch: +9MB and +16MB before, +6MB and +7MB after.
  - Where: 9b442df5. Judged by: Claude, scripted.
