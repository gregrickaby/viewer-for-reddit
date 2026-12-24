# 0004. Posts open over the page

- Date: 2026-12-14
- Status: Accepted

## Context

On a phone, going back from a post should work like a native app: swipe right from anywhere, the post follows the thumb, and the page you came from slides in behind it (#847). Safari only goes back from the left edge. Next keeps recent pages in the DOM but hides them with `display: none`, so nothing can show behind a moving page, and React's gesture transition API is still experimental.

Chrome's stack drill-down guide does this with the browser's own scrolling. The views sit in a sideways `scroll-snap-type: x mandatory` strip, so the swipe is native scrolling, with momentum, on the compositor.

## Decision

A post opened from inside the app renders in the `@post` slot of `app/(app)/layout.tsx` through an intercepting route (`app/(app)/@post/(.)r/[subreddit]/comments/[id]/[[...rest]]`). The page it came from stays rendered as `children`. A shared link or a reload renders the full post page.

The slot goes first in `<main>`. `PostStack` (`components/islands/post-stack.tsx`) wraps the post:

- On a touch screen (`pointer: coarse`) it is a fixed strip below the header (`--header-pinned`, which is the header's whole height: 112px on a phone with its 48px search row, 57px from 768px, plus the safe area): an empty view, then the post, which scrolls on its own (`data-scroll-root`). The page underneath keeps window scrolling. It is `inert`, and it slides and dims on the strip's scroll timeline. When the empty view snaps into sight, the stack goes back to the page under the post.
- On a phone (under 768px) the header scrolls away with the page. While a post is open on a touch screen it is held at the top (`position: sticky`), so the strip never leaves a gap or sits under it. From 768px the header is always sticky. `--header-height` is what sticks to the top of the window (0 on a phone), and `--header-pinned` is what the header covers when held. The post's padding and `<main>`'s clear the bottom tabs (`--bottom-tabs-space`), and the sidebar is a column from 1200px, where the strip starts beside it.
- Anything else (a mouse, or no pointer at all) gets the post in place of the page in `<main>`, scrolling with the window.

## A video's place

The feed card and the post each have their own player. As a post opens, `components/islands/video-place.ts` reads each feed player's spot, volume, mute and speed, and whether it was playing, before those players pause. The post's player takes them up. As the post closes, the feed's player takes the post's values and stays paused. Videos are matched by the playlist address without its query string, which Reddit signs.

- It is kept in memory only. It's for moving between a page and the post over it, so it needs nothing after a reload, and which videos a reader watched stays out of browser storage and off the server.
- "Playing" is used once, by the first player that reads it, and only in the post it was read for. A player remounted in the post, a later visit to it, or another post over it doesn't start playing by itself.
- A post reached by a shared link starts at 0:00, and its player counts as the page's when another post opens over it.
- A spot a post left stays when one post replaces another, or the reader goes to another page and comes Back: a player already under a post has nothing new to say, except that one nobody had touched as a post covered it, or one drawn anew under a post while the video counts as untouched there, still starts a post at 0:00, until a spot is written after that.
- As a post closes, a page under it takes only a spot written after it was covered: one the post left, or one from a page visited since.
- A post opened over a page whose copy of the video is untouched starts at 0:00. The spot is still held for a later post.
- A post's player that took no spot, and that nobody touched, saves nothing as it closes.
- A page being left holds where its video got to, so a post shown with Back before that page is read again opens there.

## Consequences

- Code that scrolls the window to move the reader in a post uses `scrollRoot()` (`lib/browser/scroll-root.ts`), since on a touch screen the post scrolls on its own.
- The slot keeps the last post through soft navigation to other routes, so `PostStack` hides itself when the path changes. A catch-all page in the slot is not an option: strict route matching rejects it, because it also claims `/about` and `/donate`.
- Styles that hide or move the page under a post target the children of `<main>` beside `[data-post-stack]`, never `<main>` itself. A transform on `<main>` would become the containing block of the fixed strip.
- A swipe goes back past the entries the post added itself (a comment sort, more replies), counted with the Navigation API, so it always lands on the page under the post.
- `proxy.ts` removes the `Next-Url` request header when a request is for the post the reader is already on (`isSamePost`). Without that, a comment sort or "more replies" on a full post page (a shared link or a reload) would open the post over itself. Keep it when changing the proxy. Removing the header alone breaks the request: the `_rsc` hash in the URL covers `Next-Url`, Next answers a mismatch with a 307 (`experimental.validateRSCRequestHeaders`, which stays on), and the router replays that redirect up to 20 times, so one sort asked for the post 21 times. So `next.config.ts` sets `skipProxyUrlNormalize`, which lets the proxy see the router's headers and `_rsc`, and `stayOnPost` rewrites the request to the hash of the headers that are left. It does so only when the hash that came in was right. The hash functions are Next internals (`next/dist`), so check them on a Next upgrade; `tests/unit/proxy.test.ts` and `e2e/post-page.spec.ts` count on them. With the option on, the proxy must keep `_rsc` out of any address it hands on, and build redirects and rewrites on `request.url`. Links to the same post (comment sorts, more replies, a comment's time, View all comments, and View context on a comment card shown inside its own post, which has no `context`) set `prefetch={false}`: a long thread has hundreds of them. Add `prefetch={false}` to any new link that points at the post it is shown on. `e2e/same-post-preload.spec.ts` guards it; keep it passing when those links change.
- The page under a post stays rendered and its effects keep running, unlike a page Next hides. `usePolling` rests while `useUnderPost()` is true, so it costs no Reddit calls behind a post. Video players pause and embeds unload there for the same reason: `inert` doesn't stop sound.
- Other pages (subreddit, user, settings) keep the browser's own back.
- With the slot in place, `next dev` reports uncached data on `/home`, with only Next's own frames in the stack. The production build doesn't report it: it passes in CI.
