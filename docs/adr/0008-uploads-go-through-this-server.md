# 0008. File uploads go through this server to Reddit's storage

- Date: 2026-12-22
- Status: Accepted

## Context

Picture and video posts need each file in Reddit's own storage first. Reddit gives a lease (`POST /api/media/asset.json`), and the file then goes to an Amazon S3 bucket, outside `oauth.reddit.com`. Reddit doesn't document either step. The shapes here follow what PRAW sends.

The browser never calls Reddit (ADR 0001), and a Server Action's body limit is 100 KB. The proxy buffers the body of every request it runs on and cuts it off at 10 MB.

## Decision

The browser sends one file as the body of `POST /api/upload`. The route asks for the lease through `redditFetch()`, then streams the file to the bucket with its own `fetch` (`lib/reddit/uploads.ts`). This is the one exception to "only `redditFetch()` calls Reddit", besides sign-in and the WebSocket in `lib/reddit/processing.ts`.

The proxy's matcher skips `/api/upload`, so the route checks for itself what it needs: the same-site check Server Actions make, the session, the content type and the file's first bytes, the size while streaming (20 MB for images, 95 MB for video), and three uploads at once per reader. It uploads only over https to the two bucket hosts it names. A `REDDIT_API_BASE` other than Reddit's (a test's mock) may also name itself.

The route answers with a sealed reference. A post names only references sealed for its own reader, never an address from the browser.

## Consequences

- The file is never held whole in memory or written to disk. Keep the route off the proxy's matcher, and don't read the body with `formData()` or `arrayBuffer()`.
- The proxy doesn't refresh the token for the route. The form calls the `prepareUpload` action first, which does.
- File names, upload addresses and lease fields are never logged, and the reader's file name is not sent to Reddit.
- Video stops at 95 MB because requests come through a proxy with a 100 MB body limit.
- Node gives a whole request 5 minutes by default, so `npm start` preloads `scripts/request-timeout.cjs`, which makes it 10. A file that takes longer to arrive can't be uploaded.
- The limit on uploads at once is kept in one server's memory.
- A new bucket host from Reddit fails with a clear message until it is added to the list.
