# Offline CI integration (candidate; source/fixture coverage only)

The mandatory `Design regression` step is after the exact locked fixture `npm ci`
and **before** runner-only Chromium provisioning. It needs no installed browser.
It does not replace the existing functional Node suites, TypeScript/SSR or real
headless motion replay that follow it in CI.

From the repository root, with the reviewed motion fixture dependencies already
installed from `motion-pilot/dependencies.package.json` and `dependencies.lock.json`:

```bash
# MOTION_DEPS must be an absolute existing dependency prefix; SDK is independent
# and explicitly required. TMPDIR, TMP and TEMP must be existing owned directories.
SDK="$MOTION_DEPS/node_modules/playwright-core" python -I -B docs/research/design-agent-upgrade/rollout/remotion-pilot/verifier-v2/tests/run-offline.py
```

The entrypoint records actual Python/Node versions, requires Playwright Core
1.65.1 and `coreBundle.js`, and fails rather than skips missing prerequisites.
It scrubs all `GIT_*`, `PYTHONPATH`, `NODE_PATH`, `NODEPATH`, inherited
`NODE_OPTIONS` and runtime selector variables before children; each invocation
creates a fresh fixture HOME, `.hermes/cache/scratch` parent and matching actual
TMPDIR/TMP/TEMP. Only fresh task-owned prefixes receive fixture writes.

Selected Node suites (50 reported TAP tests): R5 native-hidden 9, output guard 28,
policy 1 file-level TAP test containing 6 explicit lifecycle assertions;
Remotion observer + independent observer 6; historical pure contract/runner
preflight guards 6. The runner/render CLI rejection probes deliberately stop at
invalid-output or missing-dependency boundaries, never render or launch.

Selected Python modules run separately under `-I`, `-I -O`, `-I -OO`:
`test_portability.py` (12), `test_offline_helpers.py` (28 executed, including 12
imported base cases and 12 inherited duplicates, only 4 additional contracts),
`test_regression.py` (15 adopted QA-C1 methods). Across these three modules there
are 31 unique behavioral methods, not 55; the three optimization modes yield
165 executed Python cases. Together with Node this is 215 executed TAP/unittest
cases / 81 unique reported test identities per entrypoint, not 215 distinct
requirements. Policy's six decisions are assertions within its one file-level
TAP case; they must not inflate the reported Node test count.

QA-C1 coverage now published in `tests/test_regression.py` and its explicit
`tests/regression-hook.mjs`: direct F1 both-selector/arm/missing-selector and arm,
alias/cross-binding and actual-temp prewrite negatives; F2 genuine original-media
pin rejection (both helpers/arms), supplied-hash mismatch and launcher prewrite
rejection; F3 successful spaced profiles/executables for both helpers/arms plus
malformed prefix/suffix/headless/root/profile boundaries. Additional adopted
checks cover cleanup aggregation, late errors, readiness and all six source
bindings. No dependency on private review-driver locations exists.

All external server/browser/page/CDP/process boundaries in successful helper
controls are mocks. `TEST_ONLY_SYNTHETIC_MEDIA=1` is an explicit **positive fixture
only** in-memory substitution; `TEST_ONLY_REAL_MEDIA_PIN=1` disables it for genuine
media negatives. Actual production files retain original media SHA
`58e042eb087f783a75aeb2e72de2f6fa5c9388e220d8e1e6348e8d4e6dffeaa4`.
Approval reads may be mocked in memory; no JSON with true runtime approval flags
is written. Nothing here certifies native playback, rendering, process isolation
against hostile races, smooth presentation, browser compatibility, rights or
owner visual acceptance, or renews the exhausted A/B allowance.

Workflow contracts are `python -I -B .codex/scripts/test_design_ci.py` (15 methods;
mutation tables are subtests, not additional methods). They guard mandatory
invocation/order/explicit SDK, exact suite inventory, environment scrubbing,
isolation and failure propagation flags. YAML/Bash checks and an Actions-aware
validator remain separate admission checks; source contracts alone do not prove
Actions acceptance. Existing historical gates stay blocked until their own
criteria and independent review are actually admitted.
