# 0005. Install, self-update and the offline screen

- Date: 2026-12-21
- Status: Accepted

## Context

The app installs to a home screen (`app/manifest.ts`), but a phone that opens it with no connection gets the browser's error page, and a tab left open across a deploy keeps running the old build until the person reloads it (#876). Next already stops a mixed build on navigation: the client sends the deployment id (`deploymentId` in `next.config.ts`, set from `SOURCE_COMMIT`) and does a full page load when the server's differs. It does nothing for a tab that is only read.

The goal is small: install, update on the next open with no prompt, a plain offline screen with a retry, and nothing stored. No offline reading and no push.

## Decision

A service worker at `/sw.js` (`app/sw.js/route.ts`, built by `lib/browser/service-worker.ts`).

What it does:

- It answers a page load (`GET`, `mode: navigate`) with the offline screen only when the network request fails. A response from the server, including a 404 or a 500, passes through untouched. It uses navigation preload where the browser has it.
- The offline screen is one page held in the script: inline styles, no script, no other file. It says "You're offline" and has a "Try again" link to the same address, which works without JavaScript. It follows the light or dark system setting and is `noindex`.
- It tells every open page which deployment it came from, on activation and when asked.
- A new worker takes over at once (`skipWaiting`) and does not claim pages on first install.

What it never does:

- It stores nothing. No Cache Storage, no IndexedDB. No signed-in page and no Reddit data is ever kept.
- It does not touch Server Actions, RSC requests, images, media or any other request: those get no `respondWith`.

Updating: the script carries the deployment id, so every deployment changes its bytes. `AppUpdater` (`components/islands/app-updater.tsx`, mounted by `app/(app)/layout.tsx`) registers the worker with `updateViaCache: 'none'`. When the person comes back to the tab (`visibilitychange` or `pageshow`) it calls `registration.update()` at most once a minute, or sooner when it already knows of a newer deployment it hasn't reloaded for, and asks the worker for its deployment id. If it differs from the page's own, the page reloads, but only:

- after `update()` succeeded on this return, which shows the server can be reached (`navigator.onLine` doesn't);
- within two seconds of the return, with the tab still visible, and before a tap, key, scroll or wheel event;
- with no text box or editor holding text that wasn't sent, no files chosen for a new post (uploading or uploaded), no open dialog or `auto` popover panel, no write being sent, no embedded player (an iframe, which only its own page knows the position of), and no video playing (a muted loop, such as a GIF, doesn't count);
- with the reader still on the first page of a list. A page loaded after the first (infinite scroll, or older live updates, marked `data-later-page`) that is in view or above it, or an address with `after` or `before`, keeps the page, however long they were away. The update then arrives when they open a page they haven't visited in the last 30 minutes (a visited page sends no request), which Next loads in full when the deployment differs;
- once per deployment id per tab (`sessionStorage`). Where storage is blocked this limit is lost, and a tab whose ids still differ can reload again on each later return.

Otherwise it waits for the next return. Both return events can fire together, so a return is checked once. There is no JSON fetch and no Reddit call: the check is the worker script request.

A write being sent, queued ones included, is counted by `trackWrite()` (`components/islands/writes-in-flight.ts`) until its Server Action settles. An island that awaits a write wraps it in `trackWrite()`; `useEnhancedForm` and `useToggleQueue` already do. `ActionForm` marks its form `aria-busy` instead, because wrapping its action would stop it posting without JavaScript.

Off switch: `SERVICE_WORKER=off` (validated in `lib/env.ts`, listed in `.env.example`). `/sw.js` reads it for each request (`connection()` keeps the handler out of the prerender), then serves a worker that has no fetch handler, deletes nothing, and unregisters itself. The page also unregisters instead of registering. `/sw.js` is outside the proxy matcher, so signed-out visitors and the browser's update check reach it with no redirect and no session work. `worker-src 'self' blob:` already allowed it.

## Consequences

- Switch the worker off and deploy that BEFORE rolling back to a version without it. A rolled-back server answers `/sw.js` with a 404, which leaves the old worker in every browser. Turn it on again once the new version is back.
- Never add Cache Storage, IndexedDB or any stored page to the worker, and never give it a handler for requests other than page loads, without a new decision. The first would keep one person's feed on a shared device after sign-out.
- A page loaded before a deploy can still send a comment after it. The server never reads the deployment id on an action, and action ids are salted with `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`, so they stay valid while the action keeps its file and export name. The comment is posted. Its `refresh()` then returns the new build's data, which the client discards, and it does a full page load. Text typed in another open reply box is lost then. A renamed or removed action instead fails with "Couldn't reach the server. Try again." until the page is reloaded; keep action names stable. Saving drafts was left out.
- The first visit after install is not controlled by the worker, so the offline screen shows from the second page load on.
- The deployment id comes from `SOURCE_COMMIT` (or Next's `NEXT_DEPLOYMENT_ID`). Without one, as in local runs, every page and worker carries an empty id and nothing reloads.
- Registration is skipped in development.
