# Follow-up 07 — CI inertia prerequisite and failure observability repair

Status: **implemented and locally verified; independent admission/publication pending**.
Base: `658dcc123fc835da20f3eb2674e8fc3cf03ef495`.
Task gate: `design-followup-07-ci-inertia-repair`; coordinator owns closure. This worker did not close it, commit, push, dispatch CI or change the production wrapper/engine.

## Causal boundary

Historical Actions run `46148496572` failed 1 of 76 Node tests (75 passed); its standalone TypeScript/SSR/integration step was skipped. The instrumented `default-input` line 231 maps to original runner line 221, `assert.equal(moving.inertiaPaused, false)`, in the final destroy-inertia setup. It is not the 1px grab assertion. Historical Python passed 102 tests.

Historical incident attribution remains **PARTIAL**: the original browser receipt was not uploaded and native event/velocity values are unavailable. The causal report and raw native traces were read before implementation:

`~/.hermes/cache/scratch/ci46148-causal-4lmerw2g/REPORT.md`

The report demonstrates a real vulnerability: held-pointer delay can consume the native engine's three velocity slots; `handleUp()` can overwrite the last nonzero slot itself. Its controlled 180ms final-move completion delay produced release velocity zero and already-paused inertia. Its 1200ms mouseup-completion delay remained live and did **not** reproduce natural settlement. Local reduced-preference/cancellation negatives do not rule out historical full-suite races.

A **new actual RED** was obtained before the repair in a disposable original final-scenario runner, delaying only the fifth real move's caller completion by 180ms, retaining its original 18ms wait and strict `inertiaPaused === false` assertion. It exited 1 with `true !== false`. It was a focused final-scenario reproduction, not a full historical CI replay.

## Bounded repair

Only the final destroy-inertia prerequisite changes behavior. The original drag/grab helpers and all 31 original runner assertion lines remain. Normal, reduced, dynamic preference, interrupt, repeat, live-drag destroy, 1px held stability, update/listener/release counts and final cleanup assertions remain mandatory.

- Prepare at most **three** actual native gestures; keep every unsuccessful prerequisite receipt. Grab/input assertions and dependent cleanup assertions are never retried.
- Perform the first four native moves with the existing spacing. Arm the browser observer before the final move/release pair.
- Initiate the final public move and mouseup back-to-back through `Promise.all`, without awaiting the final move's aged caller completion.
- Observe actual release-start state, trusted native mouseup and rAF movement **greater than 1px while inertia is live**.
- Check `inertiaPaused !== false` inside the same synchronous rAF callback that invokes actual public `window.pilot.destroy()`. No sample→protocol round trip→destroy gap exists.
- A paused release, natural settlement or absent progress fails acquisition. There is no settling workaround, mock engine, native engine patch or production wrapper change.

Queued public calls are **not** an atomic native-input guarantee. The normal receipt actually contains native mouseup before the last mousemove's delivery; admission relies on the observed genuine release and live frame progress, not an invented transport-order guarantee. This bounded acquisition is not a universal no-miss guarantee under arbitrary host stalls.

Passive diagnostics are added only to the disposable compiled fixture: readonly velocity/stack, destination, animation duration/currentTime, preference, native event timestamps and existing public snapshots. The original fixture file is unchanged; no engine methods are replaced. Collection is bounded to 128 recent native events per page and at most 120 rAF samples/800ms per prerequisite. Actual final-release consumer state is retained, not merely a pre-mouseup velocity read.

## TDD and actual execution

Private evidence packet:

`~/.hermes/cache/scratch/ci-inertia-repair-4m3jeamq/`

The clean candidate was exported with read-only `git archive HEAD`, plus only the allowlisted worker delta. It has no live Git metadata and no foreign dirty/untracked tests. Existing dependencies were reused; no installation/download occurred.

| Check | Actual result / evidence |
|---|---|
| Original final-scenario 180ms RED | Exit 1; `original-red.log`; original strict false assertion failed; browser receipt `motion-run-5KhNTU/receipt.json` |
| Actual queued helper protocol RED → GREEN | Sequential implementation failed `release must not await aged final move ACK`; candidate-only RED stub discarded. Seven helper/protocol checks passed after implementation; `protocol-red.log`, `protocol-green.log` |
| CI contract RED before workflow delta | Five failures, including missing new Node command/artifact steps; `ci-contract-red.log` |
| One new full normal integration | PASS; `full-normal.log`; receipt `motion-run-YhHA6d/receipt.json`; first preparation succeeded; release x128 → live x136.60780334472656, velocity0.17054; same-callback destroy |
| One new controlled 180ms full regression | PASS; `motion-inertia-regression-743GZx/{output.log,receipt.json,diagnostics.json}`; first preparation succeeded; x128 → live x140.1138916015625, velocity0.23158; final move caller remained incomplete when mouseup was queued |
| Real zero-inertia negative | Correctly rejected; `motion-inertia-regression-99CtJ4/{output.log,receipt.json,diagnostics.json}`; three held-pointer preparations, each actual release velocity0/already paused; no public destroy authorized; underlying runner exits 1 |
| Explicit affected Node suites once | **85/85 PASS**, 0 failed/skipped: existing76 + new9; `node-full.log`. Includes existing latency/DOM-jump/default/queued regressions, isolated dependency rejection, new seven protocol checks and two real-browser cases |
| Full Python suite once | **104/104 PASS**; existing102 + two new contract tests; `python-full.log` |
| Final affected CI contract checks | **10/10 PASS**, `ci-contract-final.log`, after the later diagnostics-only missing-receipt warning refinement |
| Final actionlint / Bash | Existing cached actionlint1.7.12 PASS (`-shellcheck=`; ShellCheck not claimed); all **8** final Bash run blocks pass `/bin/bash -n`; collector also executed in disposable HOME |
| Actual collector scenarios | Fresh JSON only; stale/symlink/media/config excluded; diagnostics-only, no files and uninitialized paths warn; `artifact-collector-tests.json` |
| Selftest / readonly role sync | PASS; `selftest.log`, `role-sync.log` (`Drift: none`) |

The full Python run preceded a final two-file artifact-warning refinement; the final affected 10 contract tests, actionlint and Bash checks were rerun afterward. Motion executable bytes did not change after the normal/85-test executions. No required positive failed and no random positive browser reruns occurred. Expected-negative DOM-jump and zero-inertia receipts retain `result: FAIL`; that is the intended negative-control result, not evidence that ordinary motion passed in those cases.

All suite launch environments removed inherited `GIT_*`, `PYTHONPATH`, `NODE_PATH`, `NODEPATH`. Python canary Git variables target only its disposable fixture metadata, never the live repository. Node uses `/usr/local/bin/node`24.21.0 and children use `process.execPath`; actual Hermes Python executable is recorded in `context.json`. Existing animejs4.5.0 / TypeScript5.9.3 / esbuild0.28.2 / playwright-core1.65.1 and cached Chromium159 were used. No dependency lock or threshold changed.

`TMPDIR`, `TMP`, `TEMP` were explicitly set in the **parent launcher environment before Node/Playwright startup** to the canonical fresh private directory:

`~/.hermes/cache/scratch/ci-inertia-repair-4m3jeamq/tmp`

Actual newly launched Chromium profile argv and `--headless` were captured in `*-execution.json`. No headed alternative, bring-to-front, native IDE/UI, OS-service/cache cleanup, provider/auth/global-config action was used.

## CI failure evidence policy

Official upstream release/tag were freshly resolved through `api.github.com/repos/actions/upload-artifact/releases/latest` and its tag ref. Stable **v7.0.2** resolves to exact commit:

`cf430e030ddbb5b0abf93d22962f4752f3646cd9`

The exact revision's `action.yml`, MIT `LICENSE` (GitHub, Inc. and contributors), README and release/tag provenance are retained in the private packet (`upload-artifact-*`). Upstream manifest confirms Node24 and the selected input names. This is an action reference, not a vendored upstream implementation.

The existing contents-read-only permission and official checkout/setup-node/setup-python pins remain. No secrets, OAuth scope or additional permission is introduced; checkout still has `persist-credentials: false`.

An always-run collector copies only **newer-than-job-start**, regular non-symlink `motion-run-*/receipt.json` and `motion-run-*/diagnostics.json` into the explicitly `GITHUB_ENV`-exported owned `MOTION_EVIDENCE` directory. Upload paths are exactly:

```
${{ env.MOTION_EVIDENCE }}/motion-run-*/receipt.json
${{ env.MOTION_EVIDENCE }}/motion-run-*/diagnostics.json
```

Retention is **3 days**, `include-hidden-files: false`, `overwrite: false`, `if-no-files-found: warn`. No raw images, fonts, media, source export, config, token or environment dumps are selected. The collector/upload do not turn failed primary tests green. Early Python failure can yield no receipt: explicit warnings report this, including diagnostics-only cases; artifact existence is not claimed. No live Actions upload was executed by this worker.

## Preservation, hashes and handoff

`before.json` / `source-guards.json` bind HEAD/ref/config, semantic stage/mode/OID/path index entries, 4583 initial tracked-byte hashes and the earlier 103-file protected inventory. HEAD remains the new base658dcc1, not the obsolete historical guard HEAD. All **102 unowned protected files** match; the one protected changed input is the owned legacy runner. All **13 published HEAD paths excluding coordinator FOLLOWUP-PLAN metadata** match HEAD. The other allowlisted scripts/workflow retain their exact independent hashes below.

An unrelated concurrent edit appeared in `trade-performance/journal/review/ai_review.py` (trader salutation text). It is outside every tested design/motion dependency closure; it was inspected read-only, classified and preserved, not reverted or included. Coordinator PLAN metadata and other initial dirty/staged/foreign work were not changed. HEAD/ref/config/semantic index remain unchanged.

Executable-input SHA-256 manifest:

| Owned path | SHA-256 |
|---|---|
| `.codex/scripts/test-motion-template.mjs` | `b57d631938e9e2d93168cd04de36992e71635bdcc9080a9607faead04155590c` |
| `.codex/scripts/test-motion-observation.mjs` | `e0aadf034f4d1fe6ca864faa286fce5586b2fd6b598f37bf3e285ed5390e32ad` |
| `.codex/scripts/lib/motion-inertia.mjs` (new) | `6eda1eec0e52c7ce99caf96a4bec814817570aa02e99b54dda5e15c9ff045375` |
| `.codex/scripts/test-motion-inertia.mjs` (new) | `413b15382232cffe4938e0cf752309da8c9a3723be5c2ff1ce92f6024374cd15` |
| `.codex/scripts/test_design_ci.py` | `2cad746bd7c974733ec1fad36098c9cde558e56110a553460f0aa4beaa13927a` |
| `.github/workflows/design-regression.yml` | `13279532f39fe9c49b5f38047374db3a2b92a96ed00ae870b57b0572323148d9` |

The private final `owned-manifest.json` includes all seven allowlisted paths, including this ledger; `owned-complete.diff` includes the new files, and `evidence-manifest.json` hashes logs/receipts/guards. Disposable import closures explicitly include the new helper; the existing dependency-isolation test executes the clean candidate's actual runner rather than copying a partial hierarchy and passed unchanged.

This single implementation worker applied QA/coder/motion-curator/DevOps instructions; these are not independent reviewer identities. Parent must perform fresh independent admission, exact-candidate review and any separately authorized publication/remote CI. Local PASS does not establish historical causation, Linux CI success, product visual acceptance or physical-device coverage.
