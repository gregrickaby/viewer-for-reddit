# 0001. One Reddit client

- Date: 2026-09-29
- Status: Accepted

## Context

Reddit disabled public, unauthenticated REST access in June 2026. Every request must be authenticated and go through `oauth.reddit.com`. This differs from most documentation and training data. Docs: <https://www.reddit.com/dev/api>.

Reddit allows about 100 requests a minute. It doesn't say clearly whether that counts per app or per user. Reddit's responses come in shapes that change with the endpoint, and a crafted name or id could reach another API path. No other reason for the layout was recorded.

## Decision

`redditFetch()` in `lib/reddit/client.ts` is the only code that calls Reddit, except sign-in: `lib/auth/oauth.ts` calls the token, revoke, and `/api/v1/me` endpoints with its own `fetch`. File uploads also send the file to Reddit's storage bucket with their own `fetch` ([ADR 0008](0008-uploads-go-through-this-server.md)), and link cards download a post's picture and its community's icon from Reddit's media hosts with theirs ([ADR 0009](0009-link-cards.md)). `redditFetch()` adds auth, the User-Agent, and `raw_json=1`, tracks the rate-limit budget (`lib/reddit/rate-limit.ts`), and throws typed errors (`lib/reddit/errors.ts`). It refuses, before sending, a path that would leave the configured API origin or that URL parsing would rewrite. Callers validate the JSON with a Zod schema (`lib/reddit/schemas/`) and map it to view models (`lib/view-models.ts`).

The session derives the token. Reads and writes call `requireAuth()` themselves, so no caller can act as someone else. Link cards are the one exception: no reader is signed in, so they read posts with the app's own token ([ADR 0009](0009-link-cards.md)). Every name or id from the URL or a form is validated with `lib/reddit/names.ts` before it reaches an API path.

## Consequences

- Never call Reddit anywhere but `redditFetch()`, sign-in, uploads, link card pictures and the WebSocket in `lib/reddit/processing.ts` (it waits for a new media post) aside.
- Never fetch from the client, except to send a file to `/api/upload` ([ADR 0008](0008-uploads-go-through-this-server.md)).
- Every read and write calls `requireAuth()`, except the post read for a link card ([ADR 0009](0009-link-cards.md)).
- Validate every name or id with `lib/reddit/names.ts` first.
- Parse every response with a Zod schema, then map it to a view model.
- Changing the auth flow needs the maintainer's approval.
- The budget is kept per signed-in reader (by the session's username, so a refreshed token keeps it): each reader's own response headers and 429s decide only their own waiting, which holds however Reddit counts. A request counts when it is sent. When little remains, extras stop first (avatars, recent posts, sidebar extras, the account picture), then the sidebar's lists; a page's main content and writes keep the lowest floor. There is no app-wide limit, since it is unknown whether Reddit's counts per person. It is small either way, so new calls per render, per poll, or per list item need a reason (see ADR 0002).
