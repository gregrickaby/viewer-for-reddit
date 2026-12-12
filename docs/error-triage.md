# Error triage

The global `triage-errors` skill reads this file. It holds what's specific to reddit-viewer.com.

## The site

- Datadog service: `reddit-viewer`, set by `DD_SERVICE` in Coolify (the code falls back to `viewer-for-reddit`). The org also holds gregrickaby, so filter every query to this service.
- Coolify app: `viewer-for-reddit`. Find its UUID with `search_resources`.
- Datadog has browser RUM and logs, server logs over HTTP intake (through `@gregrickaby/next-datadog`, plus an `info` heartbeat every 15 minutes that is not an error), APM traces (`dd-trace` preloaded by `npm start`, sent to the "Datadog Agent" Coolify service), and one synthetics uptime monitor.

## Cloudflare

A browser `Fetch error POST` whose stack is HTML titled `502: Bad gateway` and matches no deploy points at the origin or the path to it: the app, or the Cloudflare Tunnel in front of it.

## Known non-issues

- `Uncaught "Script error."` with no stack, from the Instagram iOS in-app browser or Mobile Safari (injected scripts).
- `Can't find variable: EmptyRanges` from `syncControl` or `endTimeForBufferedRangeContainingCurrentTime` (WebKit's own media controls).
- `XHR error` on `v.redd.it` and `Fetch error` on `preview.redd.it` in one session (Reddit media or a dropped connection).
- View transition aborts: "Viewport size changed", "Prepaint layout check failed".
- "Transition was aborted because of invalid state. Document hidden" (a backgrounded dev tab).
- A single `UnrecognizedActionError` within minutes of a deploy (a tab left open across it).
- A lone `Minified React error #419` from one device. It's a watch item unless it repeats or a server error matches.
