#!/usr/bin/env bash
# Usage: retry-with-timeout.sh <seconds> <command> [args...]
# Runs the command with a time limit, and once more if it fails or times out.
# `timeout` signals the command's process group, but not the root apt that Playwright starts
# through sudo; the cleanup before the retry kills that. --kill-after ends anything that ignores SIGTERM.
set -u

limit="$1"
shift

attempt() {
  timeout --kill-after=15 "$limit" "$@"
}

if attempt "$@"; then
  exit 0
fi

echo "::warning::'$*' failed or timed out after ${limit}s; trying once more"

# On a runner, an apt or dpkg left over from the first attempt would hold the package lock
# and fail the second one: stop it, then wait for the processes to exit. apt and dpkg lock
# with fcntl, which flock can't see, so waiting on the lock file would return at once.
if [ -n "${CI:-}" ] && command -v sudo > /dev/null; then
  sudo pkill -KILL -x 'apt|apt-get|dpkg' || true
  timeout 60 sh -c 'while pgrep -x "apt|apt-get|dpkg" > /dev/null; do sleep 1; done' || true
  sudo timeout --kill-after=15 60 dpkg --configure -a || true
fi

attempt "$@"
