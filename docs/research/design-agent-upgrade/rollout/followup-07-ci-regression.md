# R5 publication — actual Linux regression, investigation open

## Published revision

- Commit: `658dcc123fc835da20f3eb2674e8fc3cf03ef495`; tree `430f4a609d7aed807b7fdaf0537907e2cf4c9205`.
- Exact 14-path candidate independently admitted; GitHub API commit/tree and remote branch read back by coordinator. Other dirty project changes preserved.
- Fresh clean candidate: 102 Python, 76 Node, 28 guard and 6 policy PASS; strict TypeScript, selftest and role sync PASS. R5 application reference browser receipt: 40 PASS / 0 FAIL / 2 NOT COVERED, carried by exact hashes and independent readback. This is not Linux acceptance.

## New actual CI failure

Dedicated [run 46148496572](https://github.com/1Herman1/Friday-claude/actions/runs/46148496572) on that exact commit concluded **failure**. Selftest/role sync and full Python step succeeded. Node returned **75 PASS / 1 FAIL**; the following strict TypeScript/SSR/full integration step was **skipped**, not PASS.

Failing test: `default input samples geometry after observer arming during live inertia` in `.codex/scripts/test-motion-observation.mjs`. Instrumented runner line 231 asserts `true !== false`. The disposable default-input copy inserts ten lines: this maps to canonical `.codex/scripts/test-motion-template.mjs:221`, `assert.equal(moving.inertiaPaused, false)` after the final `destroy-inertia-before` sample. This is an unmet live-inertia prerequisite; it is not evidence of a >1px jump or an ACK-order regression. Actual controlled-latency, DOM-jump negative and queued-input scenarios passed in the same run.

Actual runner: Node24.22.3, Python3.12.16, Chromium1255. Versions alone do not establish causality. Published changes did not modify the old runner, fixture, wrapper or workflow.

No failed-run receipt/trace was uploaded by the existing workflow. Its logged `/home/runner/.../motion-run-Ty7Inm/receipt.json` is a runner-local path, not a retrieved artifact. Do not invent release velocity, timestamps, natural-settlement cause or a replay of this failure from that path.

Raw run metadata and failed-step logs retained privately at `/Users/germanbryzgalov/.hermes/cache/scratch/r5-publication-k0xaj1m6/ci-46148496572/`. One GitHub readback hit an EOF; a subsequent read succeeded. This was retrieval retry, not a workflow rerun.

## Next bounded action

Readonly-root causal investigation dispatched as `deleg_26c0e44a` / `sa-0-f44807a4`. Read pinned release/velocity lifecycle and isolate the unmet prerequisite with a predeclared small real-engine timing matrix in private scratch. Preserve all failures and guards. No source fix before causal investigation; no threshold relaxation, settled-motion acceptance, engine mocking/stopping, or unchanged rerun until green. R5 remains PARTIAL; overall current CI is not green.

## Causal investigation result and current repair

Private investigation `ci46148-causal-4lmerw2g/REPORT.md` demonstrated a real prerequisite vulnerability, not conclusive historical CI attribution. Exactly three preregistered native-input cases, one gesture each: control PASS with velocity0.1746 and23.6855px live progress; final-move completion delayed180ms produced the strict prerequisite FAIL, native release velocity0 and no subsequent motion; mouseup completion delayed1200ms remained live and passed. The native held ticker writes zeros and handleUp itself can overwrite the last nonzero velocity-stack slot. A nonzero pre-release velocity read is therefore not enough. Natural settlement and full-suite preference/cancellation remain unproven explanations for the historical CI incident, whose receipt is unavailable. Five deterministic protocol/evidence checks passed without repairing the runner.

No root/Git edits were made by that investigation. A containment deviation was disclosed: inherited TMPDIR placed transient Playwright profiles outside fresh scratch. No further runs occurred after discovery. Future launch environments must explicitly set TMPDIR/TMP/TEMP to a fresh canonical private directory and verify browser profile argv; a private script/export path alone is insufficient.

Repair dispatched as `deleg_55e8dc8c` / `sa-0-c4da29bb`, critical task gate `design-followup-07-ci-inertia-repair`. Scope: final destroy-inertia prerequisite acquisition and retained failure diagnostics/CI artifacts, not wrapper/engine/client changes. RED must retain the genuine delayed-release prerequisite failure. GREEN must show actual live >1px release progress and a still-live snapshot in the same browser callback as public destroy, plus unchanged cleanup checks; all bounded preparation attempts remain recorded, dependent assertions are not retried. Fresh independent review and exact-SHA CI remain required before acceptance.

## Independent next-stage access

Figma install proposed through the official card remains timeout/not_connected; no automatic repeat. No Figma draft, write/readback or export exists. Local Hermes and native Codex each reported no configured MCP servers; documentation/catalog availability is not runtime access. Canva hosted connector `canva_mcp` reports `connected=false`; its pilot has not run. Native Codex IDE remains separately BLOCKED by Restricted Mode and withdrawn native-input approval; no bypass is authorised. Broader browser/device limits remain unchanged. This report is a current working ledger, not a claim that the repair is implemented or CI is green.
