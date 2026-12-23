# 0009. Shared posts get a card read with the app's own token

- Date: 2026-12-23
- Status: Accepted

## Context

Messages, Slack and similar apps read a shared link without signing in. Post pages need a session, so those apps were sent to the landing page and showed the general site card. Reddit answers no request without a token ([ADR 0001](0001-one-reddit-client.md)), and there is no reader to act for.

Reddit gives the app a token of its own (`client_credentials`). Tested on 2026-12-23: it read a public post, with 999 requests left in the window.

## Decision

The server keeps one app-only token in memory (`lib/reddit/app-token.ts`) and uses it only to read posts for cards (`lib/reddit/link-card.ts`), through `redditFetch()`.

A signed-out visitor to a post still goes to `/?next=<post>`. For a post, the proxy rewrites that request to `/shared-post/<id>`, which shows the same sign-in screen and carries the card in its metadata. The address and the sign-in flow don't change, and `/` stays as it was.

`/api/card/<id>` draws the picture with `ImageResponse`: square by default, 1200x630 with `?shape=wide`. It downloads the post's picture and the community's icon from Reddit's media hosts with its own `fetch`.

The server saves each drawn picture, by post and shape, for 30 minutes, or 1 minute when a picture, font or emoji didn't download or the drawing failed, and holds at most 200 pictures or 64 MiB. Every request still reads the card first, and a saved picture is served only for the card it was drawn from.

A card holds public fields only and is shared by everyone for 30 minutes. A failed read is kept for 1 minute. The page and the picture share one read, and at most 60 posts that aren't saved are read a minute.

## Consequences

- The app-only token never reads for a signed-in reader, and a reader's token never reads for a card. Never pass the app-only token to `noteReader`.
- NSFW, private, quarantined, removed and deleted posts get the general card, with nothing from the post. So does a post whose state Reddit doesn't give, a failed read, one that takes over 2 seconds, and one over the limit.
- A spoiler shows its title and community, never its picture.
- The picture route takes a post id, never an address. Downloads pass `safeMediaUrl()`, follow no redirects, and have a time and size limit.
- The token is never logged.
- A post removed or marked NSFW after its card was saved can show for 30 more minutes here, and longer in apps that keep their own copy.
- Saved cards, the limit and the token live in one server's memory.
- `robots.txt` lets named preview bots read post links. Posts stay `noindex`.
- Titles are drawn in Reddit Sans, from `assets/fonts/`. The image library draws boxes for a character it has no font for, so `lib/reddit/card-fonts.ts` proves a glyph for each one first, and downloads Noto fonts from Google Fonts for the rest, within 3 seconds for the whole title. Google receives those characters of the public title. No reader data is sent, and the fonts aren't kept.
- Latin, Cyrillic, Greek, Chinese, Japanese, Korean, Georgian and Armenian titles are drawn. The library reorders, joins and stacks no letters, so a title with any other script is cut to its Latin text, as is one with a character no font has. When nothing is left, the card is the general one.
- The library fetches emoji from `cdn.jsdelivr.net`, keeps each in memory until a restart, and takes an error page for the picture. So up to 20 emoji are checked before drawing, within the same 3 seconds, and the rest, and any that can't be fetched, are left out (a checked pair of flag letters that can't be fetched, as when it makes no flag, is drawn as letters). If drawing a title card fails, it is drawn again without emoji, then with Latin text only.
