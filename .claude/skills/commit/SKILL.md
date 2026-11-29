---
name: commit
description: Commit the working tree as small conventional commits, one per logical chunk of work. Use when the user says "commit", "micro commit", "commit this", or "/commit". Pushes to `main`.
context: fork
agent: committer
background: false
---

# Commit rules for reddit-viewer

Commit the uncommitted work on `main` and push it. CI runs the build and E2E on the push; Coolify deploys `main`.

- Branch: if it isn't `main`, stop and report.
- Types: `feat`, `fix`, `perf`, `refactor`, `test`, `docs`, `chore`. A plain dependency bump uses the subject `dependency bump`.
- Tests include e2e specs and `e2e/mock-reddit` changes.
- `lib/reddit/schemas/generated.ts` and its `fixtures/reddit/things` inputs go with the code that needed the regenerated schema.
- `package.json` and `package-lock.json` get their own commit unless the dependency was added for a feature in the same change.
- Order commits so each builds: schemas before the views that use them, tokens before the CSS that uses them.
- A file with two changes gets split: write a version with only the first change to the scratchpad, stage it with `git update-index --add --cacheinfo 100644,$(git hash-object -w /path/to/partial),path/in/repo`, commit, then `git add` the real file. If that would need partial versions of more than a few files, group by feature instead and list the mixed files and their commits in the report.
- Cite an outside reason when there is one: a Dependabot alert number, a Node security release, a Reddit API change.
- Follow the writing rules in `docs/code-standards.md`.
