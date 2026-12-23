# 0006. Pull to refresh reads one section, and press and hold is for feed posts

- Date: 2026-12-21
- Status: Accepted

## Context

The installed app has no reload button. Reloading the whole page on a pull spends Reddit budget on parts that didn't change, loses typed text, and shows an error page when the read is refused. Holding a finger down normally selects text or saves a picture.

## Decision

A pull reads only the section on screen: a feed's first page (saved items, search results, profile activity, and active threads included), the Subscriptions or Custom feeds list, or a post and its comments (`loadPulled`, `Pulled`). A refused, failed or dropped read keeps the screen and says why in a pop-up, an ended session included. Typed, unsent text on the post blocks a post pull. Press and hold works on feed posts only.

## Consequences

- To make a section pullable, wrap it in `Pulled`, share its `draw*` function with the page, and add its request to `loadPulled`.
- A pull never signs the reader out and never draws over typed text. No request a page makes by itself signs out either: it answers `SIGNED_OUT` (`runInPlace` or `keepPage`), and the proxy lets a Server Action whose refresh token Reddit rejected run with no session. Sending or editing a comment, creating a post, and Refresh keep the page too; other buttons, and opening a page, still sign out, and signing in again returns to that page (the proxy passes its address on in `x-rv-path`). A link to the sign-out address never ends a working session: unless Reddit rejects the session's token, it asks first at `/signout`. Sign-in never leads to `/signout` or `/api/`. Hover cards and search suggestions say nothing when the session has ended: they just stop asking. The proxy leaves an `rv_ended` cookie, so the next page load says the session ended.
- The account menu's Refresh does what a pull does, for people who can't pull.
- State built on a section (appended pages, polled count and body) resets when `usePullCount()` changes.
- The gap is part of the page, so it counts towards the reader's scroll position. Once they scroll past it and the scroll stops, or they open a link, `PullToRefresh` takes it out and moves the scroll back by its height, so Back returns to the same place. It doesn't change height under a finger.
- Comments stay selectable. Don't add press and hold elsewhere without asking the owner.
