# 0002. Live updates and the Reddit budget

- Date: 2026-09-30
- Status: Accepted

## Context

Threads can be watched for new comments, and live threads and active threads update on the page. Reddit has no "since" parameter, so each poll reads the newest comments. Reddit's budget is about 100 requests a minute for the whole app, and one watcher costs four.

A client component or CSS module that a Server Action renders first, and that the page does not import, fails in production with a missing client-manifest entry. Unit tests and the dev server do not show it. Only `npm run test:e2e` catches it.

## Decision

Islands poll through Server Actions (`pollThreadLive`, `pollLive` in `app/actions/`) with `usePolling` (`components/islands/use-polling.ts`), which slows on quiet threads and pauses in hidden tabs.

`lib/reddit/thread-live.ts` caches a public thread's newest comments for 10 seconds and shares them across watchers. The cache is fetched with one reader's token, so only threads anyone may read are kept, and per-reader fields are cleared first. Private and quarantined threads are never shared.

## Consequences

- New polling uses `usePolling`.
- Never share private or quarantined thread data between readers.
- A client component or CSS module a Server Action renders first must also be imported by the page.
- Review flags new Reddit calls per render, per poll, or per list item.
- Revisit the 10 second cache if the budget changes.
