# Follow-up 07 — shared native-inertia prerequisites

Status: **implemented; local legacy regression GREEN; independent admission and matching Linux CI pending**.
Base: `d9be0547777202a73a6a72c533510a0e63f94daa`. Parent owns critical task gate `design-followup-07-shared-inertia-prerequisites`; this worker did not close it or publish anything.

## Actual incident and bounded RED

Read the downloaded current-run packet at `~/.hermes/cache/scratch/r7-publication-03515jwa/ci-46158627504/`: run metadata, failed log, artifact inventory, ZIP and decoded payloads. Actual artifact **15268897121**, ZIP SHA-256 `a28404c9327c61e581c09d29a7835bd22f3585e7b9c2814639d3c0ab016fd001`, contains `motion-run-iXsS36/receipt.json` and diagnostics. This is downloaded native evidence, not an ephemeral runner path.

Current run **46158627504**, exact HEAD d9be054, finished **84 PASS / 1 FAIL (85 Node tests)**, controlled observation-latency80 case at canonical runner line225: restored-preference release followed by the unchanged800ms progress wait. At actual public consumer onRelease entry1209.9ms: reduced=false, x267.9533996582031, engine/destination227.9534, velocity0, stack[0,0,0], inertia already paused, duration1e-11. Native mouseup was already zero before that callback; the late state remained unchanged. The earlier dynamic release was live (velocity0.66667), then reduce stopped it; restoration did not replay it. This is **current restored-phase zero-inertia prerequisite failure**, not final-destroy failure and not the1px grab-continuity assertion. The final-only repair did not cover the other release assumptions.

Historical **46148496572** attribution remains UNKNOWN/PARTIAL: its original native receipt is unavailable. Do not assign this current receipt or this worker's local timings to that historical run. Prior causal report `~/.hermes/cache/scratch/ci46148-causal-4lmerw2g/REPORT.md` was read. The pinned native engine's held ticker and release computation can consume its three velocity slots. No production engine or wrapper repair is made here.

Before implementation, **one disposable old-source restored-pref RED** retained the complete same-page dynamic release → reduce → stopped stability → restore → no-replay stability → new gesture sequence. Only caller completion of the restored gesture's final real move was delayed180ms; the original18ms spacing, strict progress assertion and800ms wait were unchanged. It failed at that wait with `Timeout800ms exceeded`. Receipt: `motion-run-q4LyCn/receipt.json`; full log `restored-original-red.log`. This focused RED omits unrelated earlier scenarios, not the preference history under test.

## Shared acquisition contract

One `releaseLive()` driver and `acquireInertia()` serve **normal**, **dynamic**, **restored**, and **final-destroy** phases. Held-only/reduced startup/repeat gestures retain their original separate behavior; reduced mode is not required to produce inertia.

- Maximum **three preparation gestures**, all on the same page and wrapper within the phase. There is no load/reset/create inside preparation. Final-destroy loads its distinct original scenario once, outside acquisition.
- Every preparation start is retained before protocol work. Actual releases, unsuccessful acquisitions, native events, release-entry engine state, rAF frames, page identity and preference history are logged. A failed protocol/target/trust/event-ID/grab assertion throws immediately. Dependent assertions are outside the preparation loop and never retried.
- Only recognized non-live preparation results with genuine trusted native release evidence may retry. Missing release evidence, unexpected reasons and transport errors fail closed.
- Arm the browser observer before the final move/release pair. Queue the public calls without awaiting the final move's caller completion. This is **not atomic native delivery**; observed move/up delivery may differ from public invocation order.
- Anchor progress to the **exact snapshot captured at the actual public onRelease entry**, not a later sampled release value. Require that release to be live, and rAF displacement **>1px while still live**, within the existing **800ms/120-frame** bound.
- Observe mode returns actual release and live-progress frames without stopping or destroying anything. Only final-destroy invokes the actual public `pilot.destroy()` synchronously in that same live-progress callback.
- A raw diagnostic media query records actual browser preference-change events separately from the fixture's counted production subscription. The production wrapper's adds/removes/release/update counts remain tested unchanged. The diagnostic listener is removed at final observed destroy, otherwise with its page.
- The restored phase is bound to the dynamic phase's original random document ID, preference history `[false,true,false]`, and unchanged adds/removes counters. A fresh page, lost history or wrapper recreation cannot substitute for restoration. Actual media-event trust and continuing semantic release counters are also checked by the browser regression.

The original runner has33 assertion lines: **32 retained verbatim**, the remaining `assert.equal(value.id,id)` retains equality with a stronger provenance message. All original normal/reduced/dynamic/restore/repeat/interruption/held-preference/destroy/cleanup assertions remain; actual live-at-normal-regrab is additionally required. Existing1px grab and held-stability limits,800ms progress waits,200ms preference stop wait and all other timers remain. No workflow, concurrency, engine, dependency lock or threshold changed.

## TDD and actual execution

Private evidence packet: `/Users/germanbryzgalov/.hermes/cache/scratch/shared-inertia-_pdmr6ir`.

| Check | Actual outcome |
|---|---|
| Old-source restored-history180 RED | Expected underlying FAIL at unchanged800ms wait; `restored-original-red.log` |
| Shared observe RED → GREEN | Original destroy-only observer failed “observe must not destroy”; shared observe returned actual anchored progress without disposal |
| Unexpected protocol/history RED → GREEN | Unknown failure originally retried three times; phase contract absent. New fail-closed protocol and same-page/history guards pass |
| Missing-release/bound RED → GREEN | Missing trusted release previously retried; progress could authorize after801ms. Both new tests failed before strengthening, then passed |
| Unit protocol controls | **13/13 PASS**, including zero/settled rejection, exact scheduling, dependent assertion and thrown native-input errors never retried |
| History-bypass mutant RED | Disposable no-op history guard let the fresh-page replacement complete with runner PASS; new regression failed `0 !== 1`. This is a caught mutant, not candidate acceptance |
| One final full normal replay | PASS; `final-full-normal.log`; native receipt `motion-run-2DL36Q` |
| One final full restored180 completion-delay replay | PASS; `final-restored-controlled180.log`; `motion-inertia-regression-xfZQTe` |
| Genuine zero negative | Correct underlying FAIL after exactly3 real preparations, all actual velocity0/paused release, same document, no destroy. Outer negative test PASS; `motion-inertia-regression-n69LLw` |
| Fresh-page-reset negative | Correct underlying FAIL on original page-ID mismatch before any restored gesture. Outer negative test PASS; `motion-inertia-regression-o2428K` |
| One full clean Python suite | **104/104 PASS**; `python-full.log` |
| One exact existing CI Node suite command | **93/93 PASS**, zero failed/skipped: original85 + **8 new** (6 unit,2 browser); `node-full.log` |

The full Node command retains the original suites, native latency80/default/queued controls, DOM12px discontinuity rejection, final180 control and genuine-zero control, adding restored180 and restored-page-reset cases. Each positive browser runner also executes strict TypeScript and real-engine SSR. No required **legacy motion** positive failed in the final bounded batch or full suite; none was rerun after failure.

The full-suite latency case genuinely needed bounded preparation: final-destroy attempt1 had actual velocity0/paused release and was logged; attempt2 on the **same document** acquired1.874298095703125px live progress and destroyed in-frame. This is an explicitly permitted prerequisite retry, not a dependent assertion retry or rerun of a failed suite. Other full-suite successful phases acquired on their first gesture. Expected-negative zero, page-reset and DOM-jump receipts remain `result: FAIL`; do not count them as ordinary motion PASS. `full-browser-summary.json` enumerates all8 full-suite browser outcomes.

### Concrete same-page proof

Final normal replay dynamic and restored share document `54549253-da1f-46f4-83e9-f48a1f07c41e`; restored history is `[false,true,false]`, semantic releases1→2, release velocity0.44, live progress6.5078125px. Controlled restored180 shares document `bef91c84-5fd3-4e6a-915f-f51261ee5bf0`, has both actual trusted media changes, releases1→2, release velocity0.47826, live progress12.952301025390625px. Both release-entry and moving snapshots are unpaused. Observe does not destroy. Final-destroy alone has `destroyedInFrame:true`.

### Execution issues retained, not hidden

1. During incremental helper development, an overly broad Node test-name expression unexpectedly selected the old browser cases before the new diagnostic-media interface had been wired into the runner. Both stopped at observer installation (`media.matches` undefined), **before native input**, and were retained in `shared-unit-green.log` / its referenced receipts. The explicit positive-name unit selector then isolated the intended tests. These are failed developmental preflights, not final required-positive results.
2. After the successful required legacy suites, this worker **mistakenly executed the separate R7 eight-test command with the legacy `motion-stage04` dependency prefix**, without the R7 video environment. Result **6 PASS/2 FAIL** (`ENOENT` for Remotion ffmpeg/ffprobe; missing video input). `r7-eight-unchanged.log` is preserved. **No retry, install, render, payload edit or claimed fresh R7 PASS followed.** R7 was required to be carried by unchanged hash, not recertified with the legacy dependencies. Its earlier accepted8-test result remains historical evidence, not this execution's outcome. Parent must keep this extra erroneous invocation separate from actual shared-harness acceptance.

## Isolation, preservation and privacy

Tests execute a **Gitless `git archive HEAD` export plus only the four owned executable deltas**, never main's dirty/untracked sources or live Git metadata. Actual executable `/usr/local/bin/node`24.21.0; children use `process.execPath`. Python uses the actual Hermes `sys.executable` captured in private `context.json`, not a guessed PATH interpreter. All launcher environments scrub `GIT_*`, `PYTHONPATH`, `NODE_PATH`, `NODEPATH`; changed browser-suite subprocesses explicitly scrub them too. Existing private animejs4.5.0 / TypeScript5.9.3 / esbuild0.28.2 / Playwright1.65.1 and cached Chromium159 were reused. No installation/download/GC occurred.

`TMPDIR`, `TMP`, `TEMP` were set before Node/browser startup to canonical `/Users/germanbryzgalov/.hermes/cache/scratch/shared-inertia-_pdmr6ir/tmp`. All **15 captured actual browser profile argv** have `--headless` and profiles below that directory. Headless remains unconditional; no bring-to-front/native IDE/UI/service/provider/auth/CI operation occurred.

`source-guards.json` binds initial **4610 tracked hashes**, exact d9be054 HEAD/ref, config and semantic mode/stage/OID/path index entries. All **102 unowned entries** in the prior103-file protection inventory match the current task's initial bytes. The only protected owned change is the runner. Production wrapper, original fixtures, workflow and all19 published R7 pilot paths remain byte-identical; `r7-carried-hashes.json` carries the complete pilot inventory, including the source/tests behind the accepted eight checks. No R7 imports enter the legacy CI execution closure.

An independent journal session changed `trade-performance/journal/DEVLOG.md` during verification (capture progress prose, no motion dependencies). It was inspected read-only and preserved; other initial foreign role/config/client/journal work was neither copied nor reverted. Main HEAD/ref/config/semantic index remain unchanged. Parent progress metadata remains parent-owned.

Evidence is private scratch. Logs, receipts and diagnostics are copied into `browser-evidence/` with hashes so runner-local pointers are not the only retained evidence. No media, raw environment, credentials or private config is added to the repository. Existing CI upload remains restricted to its reviewed bounded receipt/diagnostic JSON paths with unchanged retention and permission policy.

## Executable input hashes and admission

| Owned executable | SHA-256 |
|---|---|
| `.codex/scripts/test-motion-template.mjs` | `15865a1cc7ab1d939b1d31a7e742f54eda3aad363952fec0b7bb0be6dad2897c` |
| `.codex/scripts/lib/motion-inertia.mjs` | `750c28d0239473b5fad64c0c6f686b94397f93ffd501535296d418fda2212042` |
| `.codex/scripts/test-motion-inertia.mjs` | `95710d5ce87a12b8462db9c44cbf41bdc59abf4766b5d74118fba87f4b0dbfb2` |
| `.codex/scripts/test-motion-observation.mjs` | `a4d4a194a3e570dee320e8740971746bf1fee4502141a29ccf806b8817acf127` |

Private evidence manifest SHA-256: `f7a15a85111bb1b54c4efe5e91e8b43071092aba6a118e20a5dcc186e17a58a4`. `owned-source.diff`, `frozen-source.json`, `verification-summary.json`, execution argv records and source guards bind actual tested bytes. The implementation worker applied coder/QA/motion-curator instructions; these are not independent reviewer identities. Parent must conduct fresh exact-candidate admission and separately authorized publication/matching Linux CI. This worker did not modify the task gate, Git, workflow, production payloads, R7 sources, provider state or global configuration.
