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

`lib/reddit/reader-cache.ts` keeps, for one reader only, what every page asked for again: the joined list, custom feeds and account for 5 minutes, and a community's details for 2 minutes. A list up to 30 minutes old is shown while it is read again after the response. Nothing it keeps stays longer than 30 minutes: one timer drops what has expired. What is kept is filed under the username in the sealed session and a hash of the access token that read it, and answers only requests made with that token, so a refreshed token starts empty; without a username, nothing is kept. Tokens, failed reads, feeds, posts, comments, votes, saves and the inbox are never kept. The `/subreddits` and `/multis` pages show the saved copy at once like the others, and a pull to refresh on them asks Reddit. For 2 minutes after a custom feed change made here, the custom feed pages ask Reddit too, and so does `/subreddits` after a join or leave whose outcome isn't known (a timeout, for example), since Reddit may have taken it. Every write that changes one of these clears it, so does signing in or out, and what is read within 2 minutes of a write is kept no longer than that, since Reddit's answer can trail it. Hover cards and the check before adding to a custom feed read Reddit.

The community rules saved for the sidebar also serve the create-post page, with the same split between public rules and rules read with one reader's sign-in. Rules and widgets are shared only when the community's details, which say it is public, were read in that request.

The catch: a community joined or left on reddit.com can take 5 minutes to appear here, and after an idle spell the first page still shows the old list while the new one is read. A join, leave or custom feed change made here clears the copy; one made on reddit.com shows after the background read, or after a pull on Subscriptions or Custom feeds. What is kept lives in the server's memory, so it assumes one server: a second instance would not hear of a write made on the first. Each hourly token refresh starts the copies empty, so the next page waits for them to be read again, and shows no list it has no budget to read. A join or leave is carried to the refreshed token, but another device, with its own token, can miss it for up to 2 minutes.

Added 2026-12-22: on a phone, the server still reads for panels hidden under 768px: people on search, Recent on Home and the community sidebar on a post. The cost is accepted. Loading them in the browser would need JavaScript, could shift the page and would add code.

`tests/unit/reddit/page-requests.test.ts` fails when a repeat visit to a main page makes more or fewer requests to Reddit than its target.

## Consequences

- A write that changes the joined list, custom feeds or a community goes through `forgetAfter`, which keeps the saved copy when the rate limit stopped the write.
- New polling uses `usePolling`.
- Never share private or quarantined thread data, or a moderator's read, between readers.
- A client component or CSS module a Server Action renders first must also be imported by the page.
- Review flags new Reddit calls per render, per poll, or per list item.
- Revisit the 10 second cache and the hover card limits if the budget changes.
