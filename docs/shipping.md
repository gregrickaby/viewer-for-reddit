# Shipping notes

The rules are under Review and Commits in `AGENTS.md`. This page holds the steps you need now and then.

## The GitHub review

GitHub runs the same review on Opus when a PR opens, reopens, or leaves draft (`.github/workflows/claude-code-review.yml`, skipped when CI would skip), and `.github/workflows/claude.yml` answers `@claude` in issues and PR comments from owners, members, and collaborators; comment `@claude review` for another pass. Both sign in with the `CLAUDE_CODE_OAUTH_TOKEN` secret. Answer the review's comments like any other.

## Split a file with two changes

A file with two changes gets split: write a version with only the first change to the scratchpad, stage it with `git update-index --add --cacheinfo 100644,$(git hash-object -w /path/to/partial),path/in/repo`, commit, then `git add` the real file. For more than a few such files, group by feature and list the mixed files.

## Tags

Tags are `10.0.0` (no `v`), made with `git tag -s`. Moving a tag that has a release needs a force push, which the settings deny: ask Greg to run `git push origin +refs/tags/X:refs/tags/X`. Deleting the tag drafts the release.
