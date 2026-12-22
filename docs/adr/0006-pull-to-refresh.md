# 0006. Pull to refresh reads one section, and press and hold is for feed posts

- Date: 2026-12-21
- Status: Accepted

## Context

The installed app has no reload button. Reloading the whole page on a pull spends Reddit budget on parts that didn't change, loses typed text, and shows an error page when the read is refused. Holding a finger down normally selects text or saves a picture.

## Decision

A pull reads only the section on screen: a feed's first page (saved items, search results, profile activity, and active threads included), or a post and its comments (`loadPulled`, `Pulled`). A refused, failed or dropped read keeps the screen and says why in a pop-up, an ended session included. Typed, unsent text on the post blocks a post pull. Press and hold works on feed posts only.

## Consequences

- To make a section pullable, wrap it in `Pulled`, share its `draw*` function with the page, and add its request to `loadPulled`.
- A pull never signs the reader out and never draws over typed text, except that the proxy still ends a session whose refresh token Reddit has revoked, on any request, a pull included.
- State built on a section (appended pages, polled count and body) resets when `usePullCount()` changes.
- Comments stay selectable. Don't add press and hold elsewhere without asking the owner.
