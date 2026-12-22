# 0007. Design components only display, reddit.com decides the look, and pictures are approved

- Date: 2026-12-21
- Status: Accepted

## Context

The design is built as components with stories, separate from the pages that read Reddit. A component that fetches can't be shown in a story, and a look that nobody approved can change without anyone noticing.

## Decision

- Files in `components/design/` only display. They take data and slots as props, and never read Reddit, fetch, or call an action. Lint enforces it.
- The look follows reddit.com first, then Reddit's brand guidelines for anything reddit.com doesn't answer. Approved values live in `app/styles/design-tokens.css` and Storybook.
- The approved pictures that stories compare against change only after the owner approves the change.

## Consequences

- A page or an island reads the data and passes it in.
- A value that neither reddit.com nor the guidelines answer is a question for the owner, and an approved value doesn't change without one, for contrast or any other reason.
- The pictures are macOS baselines, so CI skips the comparison. A change to the look is checked on a Mac before it merges. `docs/design-components.md` has the commands.
