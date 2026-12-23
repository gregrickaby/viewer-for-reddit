# Shipping notes

The short rules are under Review and Commits in `AGENTS.md`. This page holds the rules for grouping commits, and the steps you need now and then.

## The GitHub review

The review (`.github/workflows/claude-code-review.yml`) runs on Opus when a PR opens, gets a push, reopens or leaves draft, and follows `docs/review.md`. It skips drafts, Dependabot and forks. Docs-only PRs are reviewed too. Its check fails when no review was posted, as on a PR that edits that workflow. `.github/workflows/claude.yml` answers `@claude` in issues and PR comments from owners, members, and collaborators; comment `@claude review` for another pass. Both sign in with the `CLAUDE_CODE_OAUTH_TOKEN` secret. Answer the review's comments like any other.

## CI and merging

CI runs on each PR and each push to `main`, with all the E2E specs and stories. It skips either one when the files that can affect it already passed (`.github/scripts/inputs-hash.sh`). `main` needs the checks and an approval.

## Grouping commits

- Tests go with their code, including e2e specs and `e2e/mock-reddit`. `lib/reddit/schemas/generated.ts` and its `tests/fixtures/reddit/things` inputs go with the code needing them.
- Dependency changes in `package.json` and the lockfile get their own commit, unless added for a feature in the change. Other `package.json` edits go with the change needing them.

## Split a file with two changes

A file with two changes gets split: write a version with only the first change to the scratchpad, stage it with `git update-index --add --cacheinfo 100644,$(git hash-object -w /path/to/partial),path/in/repo`, commit, then `git add` the real file. For more than a few such files, group by feature and list the mixed files.

## Deploy

Coolify (Railpack) builds `main` and runs `npm start` on port 3000, with a health check on `/api/health`. `npm start` preloads `dd-trace` ([ADR 0003](adr/0003-observability.md)). Requests reach the origin only through a Cloudflare Tunnel.

## Tags

Tags are `10.0.0` (no `v`), made with `git tag -s`. Moving a tag that has a release needs a force push, which the settings deny: ask the maintainer to run `git push origin +refs/tags/X:refs/tags/X`. Deleting the tag drafts the release.
