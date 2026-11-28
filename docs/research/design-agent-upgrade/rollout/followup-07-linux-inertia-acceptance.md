# R5 — exact-SHA Linux CI and artifact acceptance

## Verified result

Published repair: `04e0ef7df22c4233820ee185a22738150a526bc9`, tree `8c590c38d9d3b214b9cda56c84f9d1706891e469`.
Dedicated [Design regression run 46153417220](https://github.com/1Herman1/Friday-claude/actions/runs/46153417220) completed SUCCESS on this exact SHA. Coordinator read back the run, one job and every step; all steps succeeded, including strict TypeScript/SSR/real headless motion and collection/upload. This is not an unrelated maintenance workflow.

Actual Linux log: **104 Python / 85 Node PASS**. Browser receipts record Node24.22.3 and Chromium159.0.8154.6. Independent clean candidate review also passed104/85, ten CI contract checks, actionlint, eight Bash blocks, selftest/sync and one standalone integration. See `followup-07-ci-inertia-independent-review.md` and `followup-07-ci-inertia-repair.md`.

## Actual external artifact readback

Artifact ID `15265819898`, name `motion-json-evidence`, one artifact in the run. The coordinator downloaded the genuine ZIP, checked ZIP integrity, allowed filenames and parsed **14 JSON files / 7 receipts**. Result inventory: **5 PASS / 2 expected FAIL**. The two failures are genuine negative controls: an actual DOM jump and a zero-inertia release rejected after three native preparations without authorized destroy. They do not represent failing Node tests and were not relabelled as passing motion.

All five positive receipts prove >1px live progress and same-callback public destroy. Measured live progress ranged from7.63250732421875 to14.815902709960938px. Expected-negative raw observations were independently inspected. No source/media/config/environment files were present in the ZIP.

ZIP SHA-256: `c58a12b516e390efeb9f3cb670cca4204bd3d99fdd7667edc29bec30f89f98b7`.
Private durable snapshot: `/Users/germanbryzgalov/.hermes/cache/scratch/ci-inertia-publication-l3vx4c3r/linux-ci-46153417220/` contains actual run/jobs/artifact metadata, full run log, ZIP, parsed payloads and summary. GitHub artifact retention is3days; its availability is not permanent.

## What this closes, and what it does not

The narrow CI inertia-prerequisite/failure-observability repair is admitted and remotely verified. All31 original standalone assertion lines remain; production wrapper/engine/client files unchanged. The earlier failed run46148496572 is retained as historical FAIL; its exact native timing cause remains unknown because its receipt was not uploaded. A locally demonstrated causal mechanism is not retroactive proof of that incident.

R5 overall remains PARTIAL: the separate application reference has Chromium/cached WebKit40PASS/2NOT COVERED; real native hidden-page transitions, physical touch/pen, installed Safari, screen readers and deployed-client/Simba acceptance remain uncertified. This Linux run does not execute the new R5 application-reference40-row matrix or its28 output guards; those are separately verified local source-bound evidence. No fixture or artifact proves client deployment or owner visual approval.

R4 native Codex IDE remains BLOCKED. Figma and Canva authorization attempts timed out; no read/write/export pilot exists for either. The next independent stage is a private noncommercial Remotion evaluation, not an expansion of client/production rights.
