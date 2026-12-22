# 0003. Observability

- Date: 2026-09-30
- Status: Accepted

## Context

The app sends logs, errors, and browser sessions to Datadog. Server logs go to the Logs Intake API by plain `fetch`, so they work in the proxy and the Node runtime. Every level ships to Datadog. No reason for sending every level was recorded.

APM tracing was added with the Datadog work, removed the same day (Vercel functions cannot run the Datadog Agent), and restored on 2026-10-11 for Coolify, where the Agent runs beside the app.

## Decision

The app uses the `@gregrickaby/next-datadog` package for Datadog. Server code logs through `lib/logger.ts`, which builds a logger from the package. It posts to the Logs Intake API in production and writes to the console otherwise. `instrumentation.ts` logs request errors through the package, with query strings stripped from request paths. `lib/logger.ts` takes usernames and searched words out of each message and field before the package sends it, request errors included. Browser code logs through `datadogLogs.logger` from `@datadog/browser-logs`. `instrumentation-client.ts` starts browser monitoring through `lib/logging/datadog-client.ts`, only when `DD_APPLICATION_ID` and `DD_CLIENT_TOKEN` are set. It calls the two SDKs itself, with the package's noise filters, because the package's `initDatadog` takes no privacy options. It stays off for bots and headless browsers. Before sending, it drops console errors (the error boundaries report them), cancelled RSC prefetches, the ResizeObserver loop notice, Chrome intervention reports, failed requests to blocked trackers (browser logs only), and uncaught errors with no stack frame from the site's origin. Each document load sets a `page_load` global context (`lib/browser/page-load.ts`): the navigation type and how the page before it in the tab ended, so a crash or a full page load can be told apart without a log per navigation.

`npm start` preloads `dd-trace` with `NODE_OPTIONS="$NODE_OPTIONS --require dd-trace/init"`, because it must patch Node's module loader before Next loads. Traces go to the Datadog Agent beside the app. Log entries carry the active span's `dd.trace_id` and `dd.span_id`. The server also logs a heartbeat at `info` in production, at startup and every 15 minutes, so a monitor can tell a dead intake key from a quiet site.

What a reader types, and the usernames in addresses, stay out of Datadog. Community names, post ids and title slugs in addresses do reach it.

- Click names are masked (`defaultPrivacyLevel: 'mask'`). A control is named only by `data-dd-action-name`, on the Join and Follow buttons, Save on a post, and Sort. Datadog sends that attribute as it is, and element ids and class names too.
- `lib/logging/scrub-private.ts` replaces usernames in addresses (`/user/<name>`, `/u/<name>`, `u_<name>`), custom feeds' names (`/m/<name>`, `/multis/<name>`), and the value of every `q` parameter, plain or encoded inside another address. It runs on every RUM event, browser log, and server log before it is sent. Route patterns such as `/user/[username]` stay, so RUM views still group.
- An error whose cause holds either is dropped from RUM, which can't edit causes. Causes rarely hold a page address (stack frames point at the site's scripts), so few errors are lost.
- A failed request's response body is removed from its browser log.
- `npm start` sets `DD_TRACE_OBFUSCATION_QUERY_STRING_REGEXP='.*'`, so APM spans carry no query strings.
- `register()` in `instrumentation.ts` installs `lib/logging/trace-scrub.ts` as the `request` hook of dd-trace's `http`, `next`, `fetch`, and `undici` plugins. It takes usernames out of every tag of a finishing span, addresses and error text alike.

Names outside an address, such as `u/spez doesn't exist` in a message, are not recognized. Never put one in a log or an error message.

## Consequences

- Never use `console`, except as the fallback inside the package.
- Log at `info` only for explicit user actions (sign-in, sign-out), the heartbeat, and real warnings or errors.
- Delete per-request or per-navigation logs rather than downgrading them, even if docs call them intentional.
- Keep the `dd-trace` preload and the query-string setting in `npm start`.
- A new dd-trace plugin whose spans hold addresses gets the hook in `lib/logging/trace-scrub.ts`.
- Never put a username, post title, or typed text in `data-dd-action-name`, an element id, or a class name.
- A new parameter that holds typed text, or a new address form that holds a username, goes in `lib/logging/scrub-private.ts`.
