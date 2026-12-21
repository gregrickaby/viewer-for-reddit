# 0003. Observability

- Date: 2026-09-30
- Status: Accepted

## Context

The app sends logs, errors, and browser sessions to Datadog. Server logs go to the Logs Intake API by plain `fetch`, so they work in the proxy and the Node runtime. Every level ships to Datadog. No reason for sending every level was recorded.

APM tracing was added with the Datadog work, removed the same day (Vercel functions cannot run the Datadog Agent), and restored on 2026-10-11 for Coolify, where the Agent runs beside the app.

## Decision

The app uses the `@gregrickaby/next-datadog` package for Datadog. Server code logs through `lib/logger.ts`, which builds a logger from the package. It posts to the Logs Intake API in production and writes to the console otherwise. `instrumentation.ts` logs request errors through the package, with query strings stripped from request paths. Browser code logs through `datadogLogs.logger` from `@datadog/browser-logs`. `instrumentation-client.ts` starts browser monitoring through `lib/datadog-client.ts`, only when `DD_APPLICATION_ID` and `DD_CLIENT_TOKEN` are set. It calls the two SDKs itself, with the package's noise filters, because the package's `initDatadog` takes no privacy options. It stays off for bots and headless browsers. Before sending, it drops console errors (the error boundaries report them), cancelled RSC prefetches, the ResizeObserver loop notice, Chrome intervention reports, and uncaught errors with no stack frame from the site's origin. Each document load sets a `page_load` global context (`lib/page-load.ts`): the navigation type and how the page before it in the tab ended, so a crash or a full page load can be told apart without a log per navigation.

`npm start` preloads `dd-trace` with `NODE_OPTIONS="$NODE_OPTIONS --require dd-trace/init"`, because it must patch Node's module loader before Next loads. Traces go to the Datadog Agent beside the app. Log entries carry the active span's `dd.trace_id` and `dd.span_id`. The server also logs a heartbeat at `info` in production, at startup and every 15 minutes, so a monitor can tell a dead intake key from a quiet site.

What a reader types and reads stays out of Datadog:

- Click names are masked (`defaultPrivacyLevel: 'mask'`). A control is named only by `data-dd-action-name`, on Join, Save, and Sort. Datadog sends that attribute as it is, and element ids and class names too.
- `lib/scrub-search.ts` replaces the value of every `q` parameter, plain or encoded inside another address, in every RUM event and browser log before it is sent.
- An error whose cause holds such a value is dropped from RUM, which can't edit causes.
- A failed request's response body is removed from its browser log.
- `npm start` sets `DD_TRACE_OBFUSCATION_QUERY_STRING_REGEXP='.*'`, so APM spans carry no query strings.

Usernames in page paths (`/user/<name>`) still reach Datadog in page and request addresses.

## Consequences

- Never use `console`, except as the fallback inside the package.
- Log at `info` only for explicit user actions (sign-in, sign-out), the heartbeat, and real warnings or errors.
- Delete per-request or per-navigation logs rather than downgrading them, even if docs call them intentional.
- Keep the `dd-trace` preload and the query-string setting in `npm start`.
- Never put a username, post title, or typed text in `data-dd-action-name`, an element id, or a class name.
- A new parameter that holds typed text goes in `lib/scrub-search.ts`.
