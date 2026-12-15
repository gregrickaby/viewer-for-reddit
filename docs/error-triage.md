# Error triage

The global `triage-errors` skill reads this file. It holds what's specific to reddit-viewer.com.

## The site

- Datadog service: `reddit-viewer`, set by `DD_SERVICE` in Coolify (the code falls back to `viewer-for-reddit`). The org also holds gregrickaby, so filter every query to this service.
- Coolify app: `viewer-for-reddit`. Find its UUID with `search_resources`.
- Datadog has browser RUM and logs, server logs over HTTP intake (through `@gregrickaby/next-datadog`, plus an `info` heartbeat every 15 minutes that is not an error), APM traces (`dd-trace` preloaded by `npm start`, sent to the "Datadog Agent" Coolify service), and one synthetics uptime monitor.

## Cloudflare

A browser `Fetch error POST` whose stack is HTML titled `502: Bad gateway` and matches no deploy points at the origin or the path to it: the app, or the Cloudflare Tunnel in front of it.

## Unexpected reloads

A crash or a full page load shows in RUM as a new `initial_load` view with no error. Each load carries `@context.page_load` from `lib/page-load.ts`:

- `navigation`: `navigate`, `reload`, or `back_forward`.
- `previous.end`, how the page before it in the tab ended:
  - `pagehide`: it unloaded normally (a link, a script, a reload).
  - `hidden`: it was in the background and never unloaded.
  - `visible`: it was on screen and never unloaded.
- `hidden` or `visible` points to the browser killing the page and loading it again: discarded in the background, or crashed on screen. Read it with any `navigation` type. Mobile Safari reports `navigate`, and loads the URL the page was showing when it died, which can be a post the page had just started to open. `previous.posts` and `previous.height` show how big it was when the note was last written: up to 10 seconds before for `visible`, or when it went to the background for `hidden`. `previous.secondsAgo` gives that age. A note over 10 seconds old on `visible` means the page missed its timer, so the main thread was stuck before it died. A Next.js full page load sets `location.href`, which writes `pagehide` (`tools/check-page-load.ts` checks this in WebKit).
- A duplicated tab copies the note and also loads as `navigate`, so a `visible` note with `navigate` can be one. A `previous.path` that differs from the loaded path, with APM showing an RSC request (`?_rsc=`) for that path just before the full `GET`, rules it out: the page had started to open that path in the app.
- A signed-in `GET /` redirected to `/home` shows in APM as a `GET` with status 307 (WebKit's timing hides the redirect).

## Known non-issues

- `Uncaught "Script error."` with no stack, from the Instagram iOS in-app browser or Mobile Safari (injected scripts).
- `Can't find variable: EmptyRanges` from `syncControl` or `endTimeForBufferedRangeContainingCurrentTime` (WebKit's own media controls).
- `XHR error` on `v.redd.it` and `Fetch error` on `preview.redd.it` in one session (Reddit media or a dropped connection).
- View transition aborts: "Viewport size changed", "Prepaint layout check failed".
- "Transition was aborted because of invalid state. Document hidden" (a backgrounded dev tab).
- A single `UnrecognizedActionError` within minutes of a deploy (a tab left open across it).
- A lone `Minified React error #419` from one device. It's a watch item unless it repeats or a server error matches.
