# R5 — bounded accessible motion application reference

## Verdict / scope

**Implemented and exercised; candidate for fresh independent review, not shipping approval.**
A separate horizontal-position preview now composes the existing wrapper with native controls, application cancellation and finite-motion lifecycle policy. No client, production wrapper, old fixture, CI config or deployment was changed. The original audit and its RED receipts remain authoritative for the original pointer-only fixture.

- Base HEAD: `4d1396bbe5d7f32ef89ff9be239067f5cf620631`, shared dirty checkout preserved.
- Actual headless Chromium `159.0.8154.6` and cached WebKit `27.2` (`webkit-2336`). Not installed Safari, iOS, physical touch/pen or native IDE input.
- Final current-source run **42 rows: 40 PASS, 0 FAIL, 0 N/A, 2 NOT COVERED**. A second unchanged-source run returned the same inventory. Pure policy unit: 6 decisions PASS; strict TypeScript PASS. Original technical integration rerun unchanged, PASS.
- Native hidden-page transition remains **NOT COVERED** in both engines. A unit decision and an explicitly synthetic visibility-event wiring control are not hidden-tab certification.

## Owned files (all new)

Under `docs/research/design-agent-upgrade/rollout/motion-product-pilot/`:

| File | SHA-256 | Purpose |
|---|---|---|
| `reference.html` | `3ae24b67ebd776640fe5e595e025dd0e3e5bf9d84415c57a583bbd6ec5a5aafe` | Utility-reference UI, native range/buttons, visible focus, instructions, polite status |
| `reference.ts` | `d658eac0c942453c4a1fc542a8585fbc494e4fd32651932161dee31735bb2ebc` | Real wrapper integration; semantic commit/cancel, observer/listener ownership, destroy |
| `policy.ts` | `65144c5a5434597a6de5db7c06e2eb8951cbbed5957b0b5aa8e97aa9225f80df` | Pure lifecycle decision, not a browser substitute |
| `policy.test.mjs` | `bff5452d698f37f54214dac81584c3247701da22f8190ce9e48f643723a3d1ee` | Six explicit pure-policy decisions |
| `verify.mjs` | `6792f97239ba08b7585f6210de7acf36d0af53b24575635b8870da3933112130` | Authored headless real-engine integration tests; isolated export, loopback only |

Also owned: this new `followup-07-motion-product-repair.md`. Its own hash is deliberately not recursive. Exact source manifest is additionally saved privately as `r5-motion-reference/owned-source-manifest.json`. Generated JS, browser screenshots, traces, exports and JSON receipts stay in Hermes scratch.

## Concrete semantic model

Position is bounded to 0–400 horizontal pixels. The native `<input type="range">` supplies Arrow/Home/End behavior; ordinary Move left/right buttons change position by 20, clamped at bounds. Both paths stop old release motion and set the same engine position immediately, with no keyboard animation. The pointer marker is a visual direct-manipulation affordance (`aria-hidden`), not a fake ARIA slider or button. The native range is the accessible equivalent.

The label/output expose current rounded position. Instructions describe alternatives and Escape; the polite atomic status announces explicit updates, accepted releases, settling, cancellation and freezing, rather than every animation frame. A commit counter means accepted input/release, **not the planned `destX` or a promise that settling finished**. Release commits once at the actual position; later coasting updates presentation. Cancellation rolls back to grab-start without a semantic release/commit. Escape and DOM cancellation return focus to the range without scrolling; lifecycle suspension never moves focus to an offscreen/hidden control.

Application policy: active drag leaving the observed preview or becoming hidden → cancel/rollback; released motion → stop/freeze at current position. Return to visibility does not restart anything. `destroy()` is only unmount, idempotent, disconnects the application observer and removes input/button/key/cancel/visibility handlers, then invokes the unchanged wrapper's cleanup.

This is a desktop utility reference, not a Stroymat redesign. No photos/fonts/assets were copied or generated, no business metrics or product submission were invented. Mobile layout, screen-reader announcements and physical-input usability still require separate review.

## Pinned lifecycle inspection and legitimate composition

Read actual installed animejs **4.5.0** declarations/source, especially `dist/modules/draggable/draggable.js`:

- `setX` 450–460 applies a zero-duration position; its disabled check is the per-axis `disabled[0]`, not the `enabled` lifecycle flag.
- `stop` 748–759 pauses ticker/release/overshoot animations and removes active scroll animation.
- `handleMove` 945–965 installs trigger touch preventers and updates native mouse/touch tracking.
- `handleUp` 970–1099 pauses live tracking, schedules release, calls release callback, removes trigger touch preventers and document tracking.
- `disable` 1144–1178 resets flags/styles and removes engine input handlers, but does **not** remove the trigger `preventDefault` handlers installed during movement. `enable` 1130–1142 restores registration/touch action; `revert` is final teardown.

Therefore cancel uses a synchronous, application-owned `cancelling` guard around **`handleUp → stop → disable → setX(grabStart, true) → enable`**. The real technical `onRelease` can occur during handleUp, but the application callback explicitly does not publish a semantic commit while cancelling. `handleUp` performs the necessary native cleanup; stop cancels the just-scheduled release before a frame; disable clears pending state/styles; setX restores the rollback position; enable permits a fresh gesture. No callback monkey-patching, nonexistent cancel API, engine patch or destroy-on-cancel is used. `onSettle` is guarded too. Actual repeat gestures and subsequent physical mouseup are tested.

The application imports only `../../../../core/templates/motion`; it does not import animejs directly. The raw handle is used only for this explicitly pinned composition and immediate position control.

## TDD and preserved negative evidence

Private evidence root: `~/.hermes/cache/scratch/r5-motion-reference/`.

1. `red-missing.log`: actual assertion failure before reference existed: “Missing application reference: native keyboard operation has no implementation”.
2. Minimal native-control slice passed in `green-keyboard-fixed/receipt.json`: 8 PASS. The first keyboard run's WebKit plain-Tab assumption failed and remains in `green-keyboard/receipt.json`; corrected harness uses actual **Alt+Tab** for cached macOS WebKit, plain Tab for Chromium. No OS preference change.
3. `red-cancel/receipt.json`: **8 PASS / 8 FAIL**, with real held mouse gesture, native Escape and separate synthetic DOM pointercancel. Missing cancellation left grabbed=true and later mouseup committed. `green-cancel/receipt.json`: 16 PASS after the cancellation slice.
4. `red-policy/receipt.json`: missing lifecycle integration timed out waiting for actual offscreen state in both engines; 24 prior checks PASS / 2 FAIL. Pure unit test also actually failed with missing `policy.ts` before implementation (terminal execution receipt); no mocked engine was substituted.
5. Final `final-temporal/receipt.json` and unchanged-source `repeat-temporal/receipt.json`: each **40 PASS / 2 NOT COVERED**.

Intermediate browser failures are retained, not renamed as product acceptance. `green-policy`, `green-comprehensive`, `final`, `final-v2`, `final-v3`, `final-v4`, `final-isolated`, `final-event-boundary` contain failed diagnostic runs. They exposed an unsafe destroyed-handle snapshot, a wrong capture→microtask assumption (microtasks can run before the engine's target handler), and temporal input/observation problems. Snapshot now tolerates the engine's emptied animation map after destroy; regrab measures native target capture-before/target-after in the **same event**, not a microtask or aged protocol samples. The strict regrab threshold is `<1px`.

`probe/native-events.json` records real trusted WebKit input and actual timing/velocity. Long protocol/trace gaps can age flick velocity to zero; a fixed 35ms observation can miss visible progress even while release is active. Final tests use an 800ms rAF-driven temporal observation, require **both measured >1px progress and active inertia**, and never stop/replace the engine to prepare interruption. Native final move/release are queued without an intervening observation round trip. Preparation is bounded to three real gestures, all attempts retained in `inertiaPreparations`; this is a prerequisite acquisition, not three chances for an assertion to pass. Dependent assertions do not run without live inertia. Final run needed at most two preparations; repeat needed at most two. These results do not claim transport determinism or a zero-miss physical-input guarantee.

## Actual matrix (same 21 rows per engine)

| Case | Chromium | cached WebKit |
|---|---|---|
| Native range ArrowRight, immediate same-engine position and visible focus | PASS | PASS (Alt+Tab traversal) |
| Native range End bounded at 400 | PASS | PASS |
| Button activated by keyboard, immediate 20px | PASS | PASS |
| Native Escape during real active mouse grab: rollback, no commit, range focus | PASS | PASS |
| Later mousemove/mouseup after cancel: no replay/commit | PASS | PASS |
| Fresh real gesture after cancel commits once | PASS | PASS |
| Synthetic DOM pointercancel cancels real mouse grab | PASS | PASS |
| Real normal release shows temporal inertia | PASS | PASS |
| Reduced startup: necessary following remains; 15 release samples spread strictly <1px | PASS | PASS |
| Dynamic reduction interrupts already-live inertia, strictly <1px stability | PASS | PASS |
| Preference restoration does not replay | PASS | PASS |
| Dynamic reduction during held drag preserves live following | PASS | PASS |
| Actual scroll + real IntersectionObserver freezes already-live finite inertia, <1px | PASS | PASS |
| Actual scroll back has no replay | PASS | PASS |
| Actual DOM position change out of viewport cancels a live gesture | PASS | PASS |
| Live regrab, same native event before/after, <1px discontinuity | PASS | PASS |
| Synthetic visibility event reaches listener while visible (wiring control only) | PASS | PASS |
| Idempotent unmount: no later input/cancel/visibility/observer effects | PASS | PASS |
| Unmount during real active gesture: no semantic release/cancel, animations stopped | PASS | PASS |
| Native hidden-page transition | NOT COVERED | NOT COVERED |
| Uncaught page errors | PASS (empty) | PASS (empty) |

Chromium actual probe still returns `Emulation.setPageVisibilityState wasn't found`. Installed protocol types offer `Page.setWebLifecycleState` only `frozen|active`, not hidden; freezing alone would not test `document.hidden`. No headed window, bringToFront, getter override, fake IntersectionObserver or event-only hidden PASS was used. WebKit native hidden transition remains unsupported in this bounded headless harness. Hidden decision is separately unit-tested; actual listener delivery/removal is separately synthetic-tested. OS touchcancel/pen/pointer capture loss and assistive technology are **not certified**.

Actual Chromium and cached WebKit screenshots were visually inspected: utility-only label, readable instructions, native controls, clear range focus ring and cancellation message; no clipped controls at 1100×750. Footer reaches the viewport edge with normal page scrolling. This is bounded visual sanity, not new owner design acceptance or contrast/mobile/AT certification.

## Reproduction / isolated export / strict types

Actual commands from private scratch, via subprocess environment removing every `GIT_*`, `PYTHONPATH`, `NODE_PATH`, `NODEPATH`; `TMPDIR=$HOME/.hermes/cache/scratch`. No installs, Git writes, native IDE action, public requests or external assets.

```sh
S="$HOME/.hermes/cache/scratch/r5-motion-reference"
python3 "$S/run.py" final-temporal all
python3 "$S/run.py" repeat-temporal all
python3 "$S/validate.py"
python3 "$S/guard.py"
```

`run.py` invokes the authored `verify.mjs` using `/usr/local/bin/node` **v24.21.0** with explicit `MOTION_PHASE=all`, `MOTION_DEPS=$HOME/.hermes/cache/scratch/motion-stage04`, distinct `MOTION_OUT`, and the two actual executable paths recorded in receipts. `verify.mjs` exports only the owned text directory and unchanged wrapper to `$MOTION_OUT/export/`, preserving relative imports; bundles resolve dependencies via the isolated pinned node_modules, not ambient repository packages. Fresh pages isolate independent cases; dynamic preference and scroll-return checks remain on the same mounted page. All launch sites are `headless:true`, only loopback requests are allowed, and browser/server close at the end. PNGs and tracing ZIPs are private.

`validate.py` creates `strict-export/` with the same authored source and unchanged wrapper; actual strict command:

```sh
/usr/local/bin/node "$HOME/.hermes/cache/scratch/motion-stage04/node_modules/typescript/bin/tsc" \
  -p "$S/strict-export/tsconfig.json"
/usr/local/bin/node "$S/strict-export/docs/research/design-agent-upgrade/rollout/motion-product-pilot/policy.test.mjs"
```

Compiler settings: strict/noEmit, ES2022+DOM, ESNext/Bundler, `skipLibCheck:false`, explicit isolated `typeRoots`, `types:["node"]` (required by animejs declarations), isolated `baseUrl` and `animejs/*` declarations mapping. No root ambient types. Strict result: exit 0. Unit: exit 0 / 6 decisions. Pinned tools: animejs 4.5.0, TS 5.9.3, esbuild 0.28.2, playwright-core 1.65.1. Unminified reference bundle: **158545 bytes / 33591 gzip**, diagnostic instrumentation included, not a production size target or like-for-like delta against the minified old fixture.

Original unchanged technical command is also executed by `validate.py`:

```sh
MOTION_DEPS="$HOME/.hermes/cache/scratch/motion-stage04" \
MOTION_BROWSER="$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell" \
/usr/local/bin/node "$HOME/Friday-claude/.codex/scripts/test-motion-template.mjs" --integration
```

Actual latest receipt: `~/.hermes/cache/scratch/motion-run-BXosRC/receipt.json`, log `r5-motion-reference/old-integration.log`: export contract / strict TS / SSR / normal/reduced/dynamic/interrupt/repeat/destroy PASS. Bundle baselines unchanged: 53304/20541 gzip before; 76780/27077 after. Existing `<1px` assertions untouched. An earlier rerun also passed at `motion-run-Y680t6`.

The historical **102 Python / 76 Node** suite totals were not rerun here and are not added to the new PASS total. Parent may carry its separately validated unaffected baseline with its own source-alias evidence; this report does not invent that validation.

## Evidence and remaining gates

- `final-temporal/` and `repeat-temporal/`: exact JSON inventory/raw positions, engine versions/executables, preparation attempts, JS bundle, isolated export, both PNGs and both actual tracing ZIPs.
- `strict-export/tsconfig.json`, `strict.log`, `unit.log`, `old-integration.log`: actual commands/results; private `validate.py` contains scrubbed subprocess argv.
- `before.json`, `guards.json`, `guard.py`: HEAD and semantic index unchanged; **103 protected file hashes unchanged**, including `.git/config`, all docs/core files, old motion fixture directory, old integration runner, Stroymat source/assets and Simba BannerCarousel. Source guard does not attribute unrelated foreign dirty metadata or object-cache changes to this task.
- `owned-source-manifest.json`: hashes of the five new authored executable/UI sources above; this report is the sixth owned file. No changes to `.codex`, client projects, dependencies or existing audit/fixture.

Next gate: fresh independent code/security/QA/visual review of these exact owned hashes and final receipts. Self-checks are not independent review. Native hidden-page, installed Safari/mobile, physical touch/pen, AT announcements and owner acceptance remain separate honest coverage limits. Simba static findings remain unmodified and unaudited at runtime. No deployment or client consumer certification is implied.

## R5-IR-01 / R5-IR-02 verifier-only repair — current revision

This section supersedes the historical verifier hash and reproduction assumptions above, not the original observations or the independent review's historical REQUEST_CHANGES verdict. Implementer self-check only; fresh independent admission remains a parent gate.

**Actual new result: one fresh comprehensive attempt, 40 PASS / 0 FAIL / 2 NOT COVERED (42 rows).** Chromium 159.0.8154.6 and cached WebKit 27.2 each produced 20 PASS / 1 NOT COVERED. No browser diagnostic loop, unchanged-source repeat or positive-failure rerun was performed. Both native hidden-page rows remain NOT COVERED with the same actual unsupported-control reasons. All eight bounded live-inertia prerequisites succeeded on their first gesture; dependent thresholds and retained-attempt semantics are unchanged.

### Exact repair scope

- Modified only `motion-product-pilot/verify.mjs` and appended this report.
- Added `motion-product-pilot/output-guard.mjs` (stdlib-only, read-only validation plus exclusive output reservation) and `motion-product-pilot/guard.test.mjs` (offline tests).
- `verify.mjs` now calls the guard before reference checks, dependency lookup/import, export/build, output writes or browser launch. The diff changes only guard wiring and makes the cancel branch explicitly `cancel || all`; no safety/temporal assertion, engine path, timeout or prerequisite retry changed.
- `MOTION_PHASE` is an exact allowlist: `keyboard`, `cancel`, `all`; **unset defaults to comprehensive `all`**. Empty or unknown values fail closed. `keyboard` and `cancel` remain explicitly partial modes (historical inventory: 8 and 16 rows), never comprehensive acceptance. Default and all three valid selections were exercised through the read-only helper without browsers; the single browser attempt explicitly selected `all`.
- OUT must be absolute, canonical, nonexistent, a strict descendant of absolute `$HOME/.hermes/cache/scratch`, with an already-existing canonical directory parent. Dot components, scratch root, aliases/symlink parents, existing directory/file/symlink/broken symlink, repository overlap and dependency overlap are rejected. Private scratch itself cannot be redirected by a symlink. No recursive creation of user-supplied parents. Reservation uses exclusive nonrecursive `mkdir` with mode 0700, not recursive/exist-ok creation; the existing receipt is never read, removed or overwritten by rejection. This is a local author-controlled runner boundary, not an OS sandbox against concurrent hostile replacement of ancestors.

### TDD / failures retained / offline isolation

Evidence prefix: `$S=$HOME/.hermes/cache/scratch/r5-motion-guard-repair`.

1. Before production edits, copied the original unsafe verifier into `$S/old-source/`. `red-offline.tap`: actual **0 PASS / 18 FAIL**, exit 1, against that old source. Every probe copied the verifier into a disposable fake repository at the same relative hierarchy, with disposable HOME, TMPDIR, canaries and a clearly labelled fixture receipt. All destinations, including fake ROOT and escape targets, stayed inside actual Hermes scratch. No unsafe old source was launched with live repository OUT. Some failures prove absent guard diagnostics; others additionally prove unwanted output creation. A fixture receipt is never claimed as a real PASS.
2. Minimal guard slice: `green-offline-initial.tap`, **18 PASS / 0 FAIL**.
3. Added a private-scratch alias regression: `red-scratch-alias.tap`, **27 PASS / 1 FAIL** (expected missing rejection), then rejected scratch aliases.
4. Final `green-offline.log`: **28 PASS / 0 FAIL**, including 18 real-CLI negative cases, read-only default/valid modes, private exclusive reservation/reuse, invalid HOME/deps, scratch alias, and a real early dependency failure followed by reuse rejection. Tree fingerprints/symlink targets and canaries stay unchanged on invalid launches. Missing reference and dummy invalid dependency fixtures ensure invalid CLI launches reject before either prerequisite, not merely because browsers are unavailable. The early dependency failure test produces no receipt and does not claim browser coverage.
5. Strict isolated TypeScript: exit 0, original strict/noEmit/skipLibCheck:false settings and real pinned declarations. Pure policy unit: exit 0 / **6 decisions PASS**, not added to browser counts. No application, policy, HTML, wrapper, old fixture, CI or project source was edited.

### Actual commands / fresh output contract

Commands, exit codes and launcher environment are retained in `$S/execution.json`, `$S/run.py`, logs and original launch history. Orchestration used actual Hermes Python 3.14.9 (`sys.executable`), Node `/usr/local/bin/node` v24.21.0, pre-existing `$HOME/.hermes/cache/scratch/motion-stage04` dependencies, and the same explicit cached browser executables recorded in the new receipt. Every subprocess scrubbed all `GIT_*`, `PYTHONPATH`, `NODE_PATH`, `NODEPATH`; TMPDIR was Hermes scratch. No install, Git write/push, provider, native IDE, deployment or service change.

```sh
/usr/local/bin/node --test "$HOME/Friday-claude/docs/research/design-agent-upgrade/rollout/motion-product-pilot/guard.test.mjs"
/usr/local/bin/node "$HOME/.hermes/cache/scratch/motion-stage04/node_modules/typescript/bin/tsc" -p "$S/strict-export/tsconfig.json"
/usr/local/bin/node "$S/strict-export/docs/research/design-agent-upgrade/rollout/motion-product-pilot/policy.test.mjs"
# Executed with the actual Hermes Python sys.executable, not the older system python3:
"$HERMES_PYTHON" "$S/run.py" one-comprehensive all
```

The inspected original private `r5-motion-reference/run.py` did **not** precreate OUT. A private copy at `$S/run.py` preserves that behavior; the original launcher/receipts were not modified. `$S` (parent) existed, but `$S/one-comprehensive` did not exist immediately before launch. Do not `mkdir "$MOTION_OUT"` before invoking the verifier. For another authorized run, create only a parent inside canonical private scratch and choose a new leaf; never reuse `one-comprehensive`. Successful reservation followed by dependency failure intentionally leaves a consumed empty directory, so failure cannot inherit an old PASS.

### Frozen packet / preserved baseline

Current executable/UI source hashes (full report hash is external to avoid recursion):

| File | SHA-256 |
|---|---|
| `verify.mjs` | `2b922f5e94610d3bddeb38814b0aab8dfda5afb1291c29bf7c2e381ff3ff97ad` |
| `output-guard.mjs` | `42b299931e4258fda50c163081510e8c2188522920d956ff4257d14cd2dbe123` |
| `guard.test.mjs` | `11c1ade61e9e53d3a2ad8275d3d13a97d20692158fa935b75ca915b9ec586b97` |

The four untouched reference/policy sources retain their hashes in the historical table. `$S/frozen-before-browser.json` was written before the sole browser attempt; `$S/owned-source-manifest.json` freezes the final seven sources plus this report. `$S/source-aliases.json` checks all seven source files against both strict and browser exports and checks both unchanged wrapper aliases (**23 alias checks**, all matching). `$S/review-packet.json` links the exact manifest, aliases, source diff, commands and genuine browser receipt. Browser JSON is not synthesized by offline tests.

`$S/one-comprehensive/` contains the genuine receipt, JS bundle, export, both PNGs and tracing ZIPs. `$S/evidence-validation.json` recomputes row counts, per-engine counts and all live prerequisite attempts; both trace ZIPs passed integrity checks. `$S/verifier.patch` retains the exact minimal diff. `$S/preservation.json`: HEAD and semantic index unchanged, **103/103 protected hashes unchanged**, including `.git/config`, wrapper/core, old integration/fixture, **25 Stroymat files** and Simba BannerCarousel. Foreign dirty work and parent metadata were preserved. Old technical integration and historical large suites were not rerun or added to this repair's totals.

A preliminary attempt to locate Hermes Python at `~/.hermes/venv/bin/python` returned path-not-found; actual tool-kernel `sys.executable` was then used. This was an orchestration prerequisite error, not a hidden test failure or a browser attempt. All actual test failures remain retained above. No required-positive browser failure occurred; no stop-on-failure rule was exercised or bypassed.
