# Error triage

What's specific to reddit-viewer.com when triaging production errors.

## The site

- Datadog service: `reddit-viewer`, set by `DD_SERVICE` in Coolify (the code falls back to `viewer-for-reddit`). Filter every query to this service.
- Coolify app: `viewer-for-reddit`.
- Datadog has browser RUM and logs, server logs over HTTP intake (through `@gregrickaby/next-datadog`, plus an `info` heartbeat every 15 minutes that is not an error), APM traces (`dd-trace` preloaded by `npm start`, sent to the "Datadog Agent" Coolify service), and one synthetics uptime monitor.

## Cloudflare

A browser `Fetch error POST` whose stack is HTML titled `502: Bad gateway` and matches no deploy points at the origin or the path to it: the app, or the Cloudflare Tunnel in front of it.

## Unexpected reloads

A crash or a full page load shows in RUM as a new `initial_load` view with no error. Each load carries `@context.page_load` from `lib/browser/page-load.ts`:

- `navigation`: `navigate`, `reload`, or `back_forward`.
- `previous.end`, how the page before it in the tab ended:
  - `pagehide`: it unloaded normally (a link, a script, a reload).
  - `hidden`: it was in the background and never unloaded.
  - `visible`: it was on screen and never unloaded.
- `hidden` or `visible` points to the browser killing the page and loading it again: discarded in the background, or crashed on screen. Read it with any `navigation` type. Mobile Safari reports `navigate`, and loads the URL the page was showing when it died, which can be a post the page had just started to open. `previous.posts` and `previous.height` show how big it was when the note was last written: up to 10 seconds before for `visible`, or when it went to the background for `hidden`. `previous.secondsAgo` gives that age. A note over 10 seconds old on `visible` means the page missed its timer, so the main thread was stuck before it died. A Next.js full page load sets `location.href`, which writes `pagehide` (`tools/check-page-load.ts` checks this in WebKit).
- A duplicated tab copies the note and also loads as `navigate`, so a `visible` note with `navigate` can be one. A `previous.path` that differs from the loaded path, with APM showing an RSC request (`?_rsc=`) for that path just before the full `GET`, rules it out: the page had started to open that path in the app.
- A signed-in `GET /` redirected to `/home` shows in APM as a `GET` with status 307 (WebKit's timing hides the redirect).

## Behaviors that can look like errors

- **Self-update** ([ADR 0005](adr/0005-install-and-self-update.md)). Coming back to a tab after a deploy can reload it. It shows as an `initial_load` with `navigation: reload` and `previous.end: pagehide`, and it isn't a crash.
- **Offline screen.** When a page load fails on the network, the service worker shows "You're offline" with "Try again". The screen has no script, so it sends nothing. A 404 or 500 from the server passes through as itself. `SERVICE_WORKER=off` removes the worker.
- **Pull to refresh** ([ADR 0006](adr/0006-pull-to-refresh.md)). A pull is a Server Action (`loadPulled`). A refused, failed or dropped read keeps the screen and says why in a pop-up. Look for the server's log of the same request: `[action] unexpected failure`, or the browser's fetch error.
- **Sign-out confirm.** A link to the sign-out address with a working session lands on `/signout`, which asks first. A redirect there is expected.

## Log tags

Browser logs:

- `[media:player_load_failed]`: a part of the video player failed to load. `name` is the error's name. It is tried again on a press, a play, or when the browser is back online.
- `[media:video_error]`: a Reddit video couldn't play its stream. `reason` names the step. Sent once for a player.
- `[translate:failed]`: translating in the browser failed. `name` is the error's name, `source` the language.
- `[thread:summary_error]`: summarizing a thread in the browser failed. `reason` is the error.
- `[sw:register-failed]`: the browser refused to register the service worker. The site works without it, but has no offline screen there.

Server logs:

- `[action] unexpected failure`: a Server Action threw something it has no message for. The reader saw "Something went wrong. Try again."
- `[auth] ...`: sign-in, sign-out and token refresh. `app token request failed` is the app's own token, so shared posts show the general card.
- `[card] drawing failed`: a shared post's card picture couldn't be drawn, so it shows the general one.
- `[card] font download failed`: Google Fonts didn't give a font for a shared post's title, so the title may be cut to its Latin text for a minute. `family` is the font.
- `[card] emoji download failed`: jsDelivr didn't give an emoji in a shared post's title, so for a minute the card leaves it out, or draws a flag as its two letters.
- `[reddit:schema]`: Reddit sent a shape the schema refused. The item or replies are dropped.
- `[reddit:rate-limit] read drawn as rate limited`: a reader saw the rate-limit panel. `resetSeconds` is the wait.
- `[reddit:reply-targets] lookup failed`: comment cards show without who they reply to.
- `[reddit:link-card] read failed`: a shared post couldn't be read, so its link shows the general card. `error` is the error's name. A missing or private post isn't logged.
- `[reddit:avatars] read failed`: comments show without commenters' pictures.
- `[reddit:reader-cache] refresh failed`: a background refresh of one reader's cached copy failed.
- `[reddit:<label>] read failed`: an optional read, such as a sidebar part, failed. The page shows without it. `error` is the error's name.
- `[reddit:upload] failed`: a file didn't reach Reddit's storage bucket. `status` and `code` are the bucket's answer; both are absent when it couldn't be reached.

## Posting and uploads

A file goes from the browser to `/api/upload`, then to Reddit's bucket ([ADR 0008](adr/0008-uploads-go-through-this-server.md)). The post is then sent by a Server Action (`createPost`). The reader sees why either one failed. The route's own refusals (type, size, too many at once) aren't logged; a failure at the bucket is `[reddit:upload] failed`. "Reddit couldn't process that file" comes from Reddit after the upload.

## Known non-issues

- `Uncaught "Script error."` with no stack, from the Instagram iOS in-app browser or Mobile Safari (injected scripts).
- `Can't find variable: EmptyRanges` from `syncControl` or `endTimeForBufferedRangeContainingCurrentTime` (WebKit's own media controls).
- `XHR error` on `v.redd.it` and `Fetch error` on `preview.redd.it` in one session (Reddit media or a dropped connection).
- View transition aborts: "Viewport size changed", "Prepaint layout check failed".
- "Transition was aborted because of invalid state. Document hidden" (a backgrounded dev tab).
- A single `UnrecognizedActionError` within minutes of a deploy (a tab left open across it).
- A lone `Minified React error #419` from one device. It's a watch item unless it repeats or a server error matches.
- `Fetch error HEAD https://reddit-viewer.com/...` with `status_code: 0` (Next.js offline connectivity check while a tab is offline or backgrounded).
- `XHR error POST https://reddit-viewer.com/cdn-cgi/rum?` with `status_code: 0` (Cloudflare Web Analytics beacon blocked or aborted on unload or offline).
