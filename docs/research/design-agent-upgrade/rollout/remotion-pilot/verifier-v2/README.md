# Remotion verifier-v2 — source/offline integration candidate

Current route: `docs/core/code-video-handoff.md` → this README. This separate
versioned verifier is authoritative for new playback checks, subject to future
independent review and external runtime permission. It does not replace any
historical source, render, receipt or evidence-manifest.

## Status and provenance

`accepted-review.json` is the exact independently reviewed six-file source verdict
PASS_SOURCE_OFFLINE, SHA256
`b3b588c6c93ca6c0cb7d19fb4b7727342401939a32eb1b66a671cd6fdccb5222`.
That review says runtimeApproval=false. Its approval applies to the original six
hashes in `source-manifest.json:accepted6`, NOT automatically to the portability
delta here. Current source hashes and explicit changes are separately versioned.
Historical A reached first play, B was rejected; validPairs=0, retries=0;
the prior A/B permission is exhausted and is not renewed by this recipe.
No runtime admission file is supplied. No native browser, render, playback or A/B
was run for this integration. Missing diagnostic result means UNKNOWN, not
performance attribution. No smoothness, hardware/backend, Safari, brand, native
Codex IDE, commercial eligibility or client acceptance claim.

[Original README](../README.md) is historical render/context only. Its old
`playback.mjs` recipe is **not approved for future verifier use**. All original18
basename sources, including that README, and `../evidence-manifest.json` remain
byte-identical. [Pinned SDK licence](../REMOTION-LICENSE.md) remains unchanged;
non-commercial evaluation is not blanket commercial permission. Review the
original context, lock and license without executing the historical playback.

## Offline verification only (no dependencies installed)

Use explicit existing Python ≥3.11 and Node executables. Before starting either,
scrub every GIT_* plus PYTHONPATH, NODE_PATH, NODEPATH and set TMPDIR=TMP=TEMP to
an existing canonical private scratch directory. From this folder, run:

```text
<PYTHON> -I -B tests/test_portability.py
<PYTHON> -I -B tests/test_offline_helpers.py
<NODE> --test tests/observer.test.mjs tests/independent-observer.test.mjs
<PYTHON> -I -B <repository>/.codex/scripts/test_code_video_routing.py
```

Python CLI negatives are exercised under -I, -I -O and -I -OO. Mock helper
controls replace filesystem admission reads with TEST_ONLY in-memory values and
stop before any page/CDP/play, using fake media, dependencies and browser paths.
There is never an approved runtime JSON fixture on disk. They are NOT native
coverage. The exact HEAD + owned export, strict patch and real offline receipts
belong to the frozen integration packet, not historical18.

## Future interface — blocked without a new external decision

This documents parameters, not authorization or an instruction to run now:

```text
<PYTHON> -I -B run-ab.py --config <PRIVATE-RUNTIME.json> --admission <EXTERNAL-ADMISSION.json> --output <FRESH-ABSOLUTE-OUTPUT>
```

Config has exactly these required keys (no historical absolute defaults):

- `input`: existing canonical private directory with unchanged `evaluation.mp4`
  and genuine PASS `render-receipt.json`.
- `deps`: existing canonical private dependency prefix matching the unchanged
  original `../package-lock.json`; no install/import occurs before admission.
- `repository`: actual protected checkout, explicit, not inferred from cwd.
- `tmp`: existing canonical private temp directory supplied as TMPDIR/TMP/TEMP
  before Python startup; separate from source/input/deps/repository/output.
- `lock`: existing private coordinator-owned semaphore file, outside protected
  trees. Launcher opens it without creating or replacing it.
- `node`, `shell`, `full`: explicit existing cached executables (A then B),
  bound by SHA256; headless is unconditional regardless of alternate arguments.
- `readiness`: private JSON file with `status: READY`, separately hash-bound;
  it records prerequisites only and is NOT runtime authorization.
- `hashes`: exact SHA256 map `node`, `shell`, `full`, `readiness`, `media`,
  `receipt`, `lockfile` for those files (`deps/package-lock.json`). The original
  fixed media SHA `58e042eb087f783a75aeb2e72de2f6fa5c9388e220d8e1e6348e8d4e6dffeaa4`
  remains enforced in both the launcher and the shared direct-helper pre-write
  guard, in addition to the supplied hash binding; it is never configurable away.

External admission must have boolean `independentApproval: true` AND boolean
`runtimeApproval: true`, nonblank `reviewer`, scope
`EXACTLY_TWO_SEQUENTIAL_FIRST_PLAY_AB`, `configSHA256` for exact config bytes,
and `hashes` for ALL six current source files, including candidate-playback.
An owner-controlled JSON is not authenticated reviewer identity. No admission is
created here; the existing source review with runtimeApproval=false cannot serve
as runtime admission. A new review must bind this revision and exact prerequisites.

Paths must be absolute/canonical; input/deps/tmp/lock/readiness/output are private
under `$HOME/.hermes/cache/scratch`. Fresh output needs an existing canonical
parent and exclusive nonrecursive leaf reservation, cannot alias/overlap source,
repository, input, deps, temp, readiness or lock, in either direction. Reuse,
broken symlinks and symlink parents fail before writes/dependency/browser work.
No existing receipt is read/deleted to repair freshness. A consumed output is
never reused after a partial failure. Guards are not an OS sandbox against a
hostile concurrent ancestor swap.

## Executable closure and unchanged semantics

`candidate-playback.mjs` remains the R1/R2/R4 functional helper, NOT the diagnostic
observer. `diagnostic-playback.mjs` remains diagnostic-only, with
`smoothPresentationCertified:false`; it uses `diagnostic-observer.mjs`.
The observer's exact immediate-play/20-second, callbacks, dropped-frame, CDP and
UNKNOWN logic is unchanged; only explicit executable selection replaces obsolete
cache paths. `process-attestation.mjs` retains the one-root-versus-helper,
executable and headless checks, but now compares the complete known profile,
including spaces. It is a versioned F3 correction, NOT a byte-exact accepted
alias. Only candidate-playback and diagnostic-playback remain accepted byte
aliases; original accepted6 hashes and review bytes are preserved separately.
Both helpers retain early cleanup handles, aggregate cleanup failures and final
late-error inventories, and share `fresh-output.mjs` pre-write admission/freshness.

The launcher uses current source ROOT and explicit config, fixed media binding,
source/config admission rechecks per arm, existing exclusive semaphore, ≤2
sequential A→B first plays, no warm-up/readiness wait/buffering/replay/retry,
per-arm temp/profile, watchdog, host samples and leftover checks. It records
only diagnostic results, never a smoothness claim. Direct helper execution also
requires MOTION_CONFIG/MOTION_ADMISSION and matching MOTION_INPUT/MOTION_DEPS,
MOTION_BROWSER, MOTION_SHELL and MOTION_FULL. Both effective selectors must equal
the canonical, hash-bound config paths (symlink aliases are rejected). Both direct
helpers require an explicit DIAGNOSTIC_ARM (A-shell1255 or B-fullChromium1255),
DIAGNOSTIC_ROOT and its derived per-arm temp; MOTION_BROWSER must equal that
arm's config executable before any output reservation. The launcher supplies
these bindings. Canonical private output/profile and browser executable paths
may contain spaces. These environment values are not a bypass of external
admission. No optional test mode exists in production. Offline positive hooks
only substitute the fixed media sentinel in memory for labelled fake media;
real-pin negatives do not substitute it, and no true-flag approval is written.
