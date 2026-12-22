#!/usr/bin/env bash
# Usage: inputs-hash.sh e2e|storybook
# Prints one hash of every committed file that can affect the job. It lists what to leave
# out, so a file nothing here foresaw makes the job run.
set -euo pipefail

usage() {
  echo "Usage: inputs-hash.sh e2e|storybook" >&2
  exit 2
}

[ "$#" -eq 1 ] || usage

left_out=('*.md' docs .claude .agents .vscode '.github/workflows/claude*')

case "$1" in
  e2e)
    # Not all of tests/: the mock Reddit serves tests/fixtures.
    left_out+=(tests/unit tests/stubs tests/setup-env.ts)
    left_out+=(.storybook components/design/story '*.stories.tsx' '*.mdx')
    ;;
  storybook)
    # Not all of tests/: vitest.config.ts aliases `server-only` to tests/stubs for every project.
    left_out+=(tests/unit tests/helpers tests/fixtures tests/media tests/setup-env.ts)
    left_out+=(e2e playwright.config.ts proxy.ts 'instrumentation*.ts')
    # No story imports app code, only its CSS.
    left_out+=('app/*.ts' 'app/*.tsx')
    ;;
  *) usage ;;
esac

cd "$(git rev-parse --show-toplevel)"
files=$(git ls-files --stage -- "${left_out[@]/#/:(exclude)}")

if [ -z "$files" ]; then
  echo "inputs-hash.sh: no files to hash" >&2
  exit 1
fi

git hash-object --stdin <<< "$files"
