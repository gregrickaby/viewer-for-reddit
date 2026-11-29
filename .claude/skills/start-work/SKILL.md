---
name: start-work
description: Read a GitHub issue and start working on it on `main`. Use when the user pastes an issue URL or number, or says "start work on #123" or "/start-work".
---

# Start work

Take an issue from read to a finished, checked change. Runs in this session. Invoking it is approval to ship: once the checks pass, run `code-review`, then `commit`.

## Steps

1. **Read the issue:** `gh issue view <number> --json title,body,labels,comments`. Pull out what's broken or wanted, the "done when" checks, and anything marked unknown. If `gh` fails, report the error and stop.
2. **Check the tree:** `git status --short`. If it's dirty, say what's uncommitted and stop.
3. **Update:** `git switch main && git pull`.
4. **Plan:** read the code the issue names, plus each file you'll change and its tests. Read `docs/code-standards.md` once per session. Write a short numbered plan in chat: files and why, assumptions, open questions. Answer the issue's unknowns from the code before guessing. Proceed without waiting, unless the requirements conflict or the fix needs a dependency, a design call, or a change to UI copy; then ask.
5. **Implement:** the plan and the tests that pin it, including any E2E checks the issue asks for. Note out-of-scope problems for the report; don't fix them.
6. **Validate:** `npm run format && npm run check 2>&1 | tail -40`. Fix failures and re-run until clean, with coverage at or above the 95% threshold in `vitest.config.ts`. Never run `npm run build` or `npm run test:e2e`; CI runs them.

## Report

- What changed and why, mapped to the issue's "done when".
- Files changed.
- What CI will check: the E2E specs it runs on the push.
- Assumptions and open questions.

Then run `code-review`, and `commit` once it ends with `Ready to commit: yes`. Put `Fixes #<number>` in the body of the main commit.
