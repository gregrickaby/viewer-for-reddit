#!/usr/bin/env bash
# Usage: retry-with-timeout.sh <seconds> <command> [args...]
# Runs the command with a time limit, and once more if it fails or times out.
# `timeout` signals the whole process group, so the command's children stop too;
# --kill-after ends anything that ignores SIGTERM.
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
# and fail the second one: stop it and wait for the lock to clear.
if [ -n "${CI:-}" ] && command -v sudo > /dev/null; then
  sudo pkill -KILL -x 'apt|apt-get|dpkg' || true
  sudo flock --wait 60 /var/lib/dpkg/lock-frontend true || true
  sudo dpkg --configure -a || true
fi

attempt "$@"
