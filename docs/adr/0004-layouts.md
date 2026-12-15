# 0004. Three layouts from one set of components

- Date: 2026-12-14
- Status: Accepted

## Context

Readers pick one of three layouts in Settings: Full Bleed (the default), Grouped, or Compact. The choice is per device, like the theme. The signed-in shell prerenders as static HTML, so reading cookies in the layout would make every route dynamic. Compact shows a 72px thumbnail where the other layouts show full media, and hiding full media with CSS would still download it.

## Decision

- The `rv_layout` cookie holds the choice (`lib/settings.ts`, `setLayout` in `app/actions/settings.ts`). It is not httpOnly: the head script in `app/layout.tsx` copies it to `data-layout` on `<html>` before first paint, like `data-theme`. The server renders `data-layout="full-bleed"`.
- Each layout is a block of token overrides in `app/styles/tokens.css`. The base `:root` is Full Bleed; `:root[data-layout='grouped']` and `:root[data-layout='compact']` override surfaces, type, shape, feed structure (`--card-*`, `--post-*`, `--bleed`, `--list-bleed`, `--feed-pill`), and the tab bar (`--tab-bar-*`). Modules read the tokens and rarely name a layout.
- Where structure differs and a token can't express it, a module uses `:global(:root[data-layout='…'])`, allowed only in the files listed in `stylelint.config.ts`.
- Compact's post rows are different markup, so the server renders them: pages pass `layout` from `getSettings()` to `PostCard`, which renders `CompactCard` with `PostThumb` (the smallest rendition, or the blurred one behind a reveal). The row's shape comes from its own classes, so it holds without JavaScript, when the head script never runs. The post page always renders full media.
- `setLayout` calls `refresh()`, and `InfiniteFeed` keys include the layout, so appended pages re-render in the new markup.

## Consequences

- New UI reads the layout tokens (`--radius-card`, `--radius-media`, `--pill`, `--tap`, and the rest) instead of fixed values, and is checked in all three layouts: `npx tsx tools/qa/layouts.ts shots` and `rows`.
- A new token a layout overrides must exist in the base `:root`; `tests/unit/tokens.test.ts` checks contrast per layout and theme.
- New feed media in Compact goes through `PostThumb`, never full media hidden by CSS. `npx tsx tools/qa/layouts.ts compact` checks the requests.
- Controls are at least `--tap` (44px) square; `tools/qa/layouts.ts native` checks it in WebKit.
- Compact's action counts line up through fixed column widths, not subgrid: `content-visibility: auto` on feed posts applies layout containment, which stops a post from being a subgrid (see `docs/techniques.md`).
