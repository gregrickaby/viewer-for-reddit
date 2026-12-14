# Techniques

One row per approach tried on a non-routine problem: what was tried, where, who judged it, and what happened. Read this before working on the same kind of problem.

| Case | Approach | Commit or branch | Judged by | Status | Result |
| --- | --- | --- | --- | --- | --- |
| Swipe back from a post lands at the top of the feed in Safari on iPhone (#836) | Reproduce with `history.back()` in Playwright WebKit (iPhone and desktop) and Chromium against `next dev` and `e2e/mock-reddit`: one trip, six round trips, 45 seconds on the post | branch `issue-836` | Claude, scripted | Open | Restored the spot in every run. At `popstate` the feed was already full height, so WebKit did not restore early. |
| Same | Datadog RUM, iOS views, 7 days: feed views that follow a post view with no tap before them | branch `issue-836` | Claude | Open | 20 of 22 kept the spot; 2 landed near the top as in-app route changes with the feed still tall, so neither a reload nor route eviction. Next step: Safari Web Inspector on the device, or the iOS Simulator. |
