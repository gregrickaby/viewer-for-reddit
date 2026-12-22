# Shipping notes

The rules are under Review and Commits in `AGENTS.md`. This page holds the steps you need now and then.

## The GitHub review

The review (`.github/workflows/claude-code-review.yml`) runs on Opus when a PR opens, gets a push, reopens or leaves draft, and follows `docs/review.md`. It skips drafts, Dependabot and forks. Docs-only PRs are reviewed too. Its check fails when no review was posted, as on a PR that edits that workflow. `.github/workflows/claude.yml` answers `@claude` in issues and PR comments from owners, members, and collaborators; comment `@claude review` for another pass. Both sign in with the `CLAUDE_CODE_OAUTH_TOKEN` secret. Answer the review's comments like any other.

## Split a file with two changes

A file with two changes gets split: write a version with only the first change to the scratchpad, stage it with `git update-index --add --cacheinfo 100644,$(git hash-object -w /path/to/partial),path/in/repo`, commit, then `git add` the real file. For more than a few such files, group by feature and list the mixed files.

## Tags

Tags are `10.0.0` (no `v`), made with `git tag -s`. Moving a tag that has a release needs a force push, which the settings deny: ask the maintainer to run `git push origin +refs/tags/X:refs/tags/X`. Deleting the tag drafts the release.
