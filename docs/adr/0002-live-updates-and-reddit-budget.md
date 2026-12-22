# 0002. Live updates and the Reddit budget

- Date: 2026-09-30
- Status: Accepted

## Context

Threads can be watched for new comments, and live threads and active threads update on the page. Reddit has no "since" parameter, so each poll reads the newest comments. Reddit's budget is about 100 requests a minute (see ADR 0001), and one watcher costs four.

A client component or CSS module that a Server Action renders first, and that the page does not import, fails in production with a missing client-manifest entry. Unit tests and the dev server do not show it. Only `npm run test:e2e` catches it.

## Decision

Islands poll through Server Actions (`pollThreadLive`, `pollLive` in `app/actions/`) with `usePolling` (`components/islands/hooks/use-polling.ts`), which slows on quiet threads and pauses in hidden tabs.

`lib/reddit/thread-live.ts` caches a public thread's newest comments for 10 seconds and shares them across watchers. The cache is fetched with one reader's token, so only threads anyone may read are kept, and per-reader fields are cleared first. Private and quarantined threads are never shared, and neither is a read by a moderator of the community, since Reddit can show moderators text that other readers never see. Watchers who arrive while a shared read is under way wait for it.

Hover cards (`lib/reddit/cards.ts`) are optional reads, so they get tighter limits. A card holds public fields only and is shared by every reader for 6 hours; private and quarantined subreddits are never shared. One reader loads at most 10 cards from Reddit a minute, and a reader's cards stop while fewer than 25 requests remain in their window. The island asks for each name once per page.

Comment authors' profile pictures (`lib/reddit/avatars.ts`) are read for a whole page at once, one call per 100 authors not already known, and saved for 6 hours. A profile picture is public, so every reader shares it. They are optional reads: a reader's stop while fewer than 25 requests remain in their window, comments never wait for them, and a failed or refused read is saved for nobody.

## Consequences

- New polling uses `usePolling`.
- Never share private or quarantined thread data, or a moderator's read, between readers.
- A client component or CSS module a Server Action renders first must also be imported by the page.
- Review flags new Reddit calls per render, per poll, or per list item.
- Revisit the 10 second cache and the hover card limits if the budget changes.
