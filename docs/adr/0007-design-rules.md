# 0007. Design components only display, reddit.com decides the look, and looks are reviewed in Storybook

- Date: 2026-12-21, updated 2026-12-22
- Status: Accepted

## Context

The design is built as components with stories, separate from the pages that read Reddit. A component that fetches can't be shown in a story, and a look that nobody approved can change without anyone noticing.

## Decision

- Files in `components/design/` only display. They take data and slots as props, and never read Reddit, fetch, or call an action. Lint enforces it.
- The look follows reddit.com first, then Reddit's brand guidelines for anything reddit.com doesn't answer. Approved values live in `app/styles/design-tokens.css` and Storybook.
- The owner reviews looks in Storybook. Stories don't compare screenshots.

## Consequences

- A page or an island reads the data and passes it in.
- A value that neither reddit.com nor the guidelines answer is a question for the owner, and an approved value doesn't change without one, for contrast or any other reason.
- Each story runs once, in Chromium at desktop size in light, and a few also run in WebKit at phone size. A visual break that shows only in dark, on a phone or in WebKit is easier to miss, so check those by eye when a look changes.
