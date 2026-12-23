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

Link cards for shared posts (`lib/reddit/link-card.ts`) are read with the app's own token, so they never spend a reader's budget. A card is saved for 30 minutes and a failed read for 1 minute, and at most 60 posts that aren't saved are read a minute ([ADR 0009](0009-link-cards.md)).

Comment authors' profile pictures (`lib/reddit/avatars.ts`) are read for a whole page at once, one call per 100 authors not already known, and saved for 6 hours. A profile picture is public, so every reader shares it. They are optional reads: a reader's stop while fewer than 25 requests remain in their window, comments never wait for them, and a failed or refused read is saved for nobody.

`lib/reddit/reader-cache.ts` keeps, for one reader only, what every page asked for again: the joined list, custom feeds and account for 5 minutes, and a community's details for 2 minutes. A list up to 30 minutes old is shown while it is read again after the response. Nothing it keeps stays longer than 30 minutes: one timer drops what has expired. What is kept is filed under the username in the sealed session and a hash of the access token that read it, and answers only requests made with that token, so a refreshed token starts empty; without a username, nothing is kept. Tokens, failed reads, feeds, posts, comments, votes, saves and the inbox are never kept. The `/subreddits` and `/multis` pages show the saved copy at once like the others, and a pull to refresh on them asks Reddit. For 2 minutes after a custom feed change made here, the custom feed pages ask Reddit too, and so does `/subreddits` after a join or leave whose outcome isn't known (a timeout, for example), since Reddit may have taken it. Every write that changes one of these clears it, so does signing in or out, and what is read within 2 minutes of a write is kept no longer than that, since Reddit's answer can trail it. Hover cards and the check before adding to a custom feed read Reddit.

The community rules saved for the sidebar also serve the create-post page, with the same split between public rules and rules read with one reader's sign-in. Rules and widgets are shared only when the community's details, which say it is public, were read in that request.

The catch: a community joined or left on reddit.com can take 5 minutes to appear here, and after an idle spell the first page still shows the old list while the new one is read. A join, leave or custom feed change made here clears the copy; one made on reddit.com shows after the background read, or after a pull on Subscriptions or Custom feeds. What is kept lives in the server's memory, so it assumes one server: a second instance would not hear of a write made on the first. Each hourly token refresh starts the copies empty, so the next page waits for them to be read again, and shows no list it has no budget to read. A join or leave is carried to the refreshed token, but another device, with its own token, can miss it for up to 2 minutes.

Added 2026-12-22: on a phone, the server still reads for panels hidden under 768px: people on search, Recent on Home and the community sidebar on a post. The cost is accepted. Loading them in the browser would need JavaScript, could shift the page and would add code.

Added 2026-12-22: the browser keeps visited pages. `experimental.staleTimes.dynamic` in `next.config.ts` is 1800, so a page opened again within 30 minutes shows at once, with no request to this server or to Reddit. It is an experimental setting, so check it on every Next.js upgrade. `'use cache: private'` was tried and was no better.

A visited Home can still make one request: it reads the recent posts box, once after a post is opened (`recent-refresh.tsx`). The box is kept in browser memory, so later visits ask nothing. When no box came back (the read failed, Reddit's budget was low, or every remembered post was removed), nothing is kept, so Home asks again the next time it is drawn.

What clears or updates a kept page:

- `refresh()` in a Server Action clears every kept page. Any action that changes a list, a comment, a post, a custom feed or a setting calls it once the change is accepted, and an action that sets a cookie clears them too. `createPost` calls it even though its form opens a ready post with a page load: a reader who left the form before Reddit answered gets no page load. The exceptions are next.
- Votes, saves, hides, follows, reports and post deletes don't clear pages, because one vote would then cost every page. `components/islands/kept.tsx` keeps the confirmed value in browser memory. A vote, save, hide or report wins until a newer server render. A list under a post opened over it leaves out a post hidden or reported there once the post closes, or once Reddit confirms it after that (`post-card-host.tsx`). A follow or a delete lasts until the next full page load. `/saved` and the profile's Saved tab also read their list again on arrival, and on return from a post opened over them (`use-return-from-post.ts`), when a save changed, or once Reddit accepts a save that was still on its way on arrival or return. On return, a list with pages appended to it is left as it is, so the reader keeps their place. On arrival, a list that already had pages appended is read anyway, which drops them. One that had none when the read began keeps a page appended during it. Where the pages are kept, the save shows on a later arrival or a pull.
- A pull to refresh reads its section again. What it drew stays when the reader comes back, until a newer server render (ADR 0006).
- A section that showed a Reddit error asks for the page again on the next visit, once any rate limit has ended (`use-reload-on-return.ts`). A community refused as private, banned or gold only is an answer, not an error: it stays kept for 30 minutes, or until a full page load or anything else that clears kept pages. A quarantined one asks again on the next visit, since the reader can opt in on reddit.com, and so does an `unknown` reason, which can pass.
- When the reader signs in, signs out or switches accounts, other open tabs reload (`reader-watch.tsx`, `lib/browser/reader.ts`). Each tab compares the username it was drawn for with the one in `localStorage`, when that changes and when the tab wakes. `BroadcastChannel` was the first idea, but a suspended phone tab misses its messages.

Search and filter boxes use `next/form`, since a page load drops everything the browser keeps.

The catch: a kept page can be 30 minutes behind Reddit until a pull to refresh. Next.js keeps three routes mounted, so a page left three or more pages ago is drawn again from what the browser holds and can flash its skeleton for about 0.3 seconds, with no request.

`tests/unit/reddit/page-requests.test.ts` fails when a repeat visit to a main page makes more or fewer requests to Reddit than its target.

## Consequences

- A write that changes the joined list, custom feeds or a community goes through `forgetAfter`, which keeps the saved copy when the rate limit stopped the write.
- New polling uses `usePolling`.
- Never share private or quarantined thread data, or a moderator's read, between readers.
- A client component or CSS module a Server Action renders first must also be imported by the page.
- Review flags new Reddit calls per render, per poll, or per list item.
- Revisit the 10 second cache and the hover card limits if the budget changes.
- A new Server Action that changes what a page shows calls `refresh()` after Reddit accepts, or records the change in `kept.tsx`. Otherwise a visited page shows the old state for up to 30 minutes.
- In-app links and forms go through the router. A plain page load drops every kept page.
