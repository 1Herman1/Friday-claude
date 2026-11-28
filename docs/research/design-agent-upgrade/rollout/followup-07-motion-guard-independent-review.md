# R5 — independent guard-repair admission

## Verdict: PASS (bounded R5 repair admission)

**R5-IR-01 and R5-IR-02 are closed for the exact revision below.** No additional blocking finding. This supersedes the prior review's open guard findings, not its historical observations or coverage limits. Admission permits the coordinator to close this bounded stage and proceed to the separately scoped Figma step; it is not deployment, client, native-input or owner-design acceptance.

Reviewer: one actual independent Hermes subagent, `R5finalguardclosureONLY`, applying six review lenses under the same identity. Not six separate specialists and not native Codex IDE execution. Full current CODEX/review-loop, code/TypeScript/QA/secrets/silent-failure/design roles and motion-curator context were loaded; all seven registered TOML developer-instruction bodies were compared with the actual MD bodies and matched. TypeScript rules and TypeScript/security anti-patterns were read. No source fixes or Git writes were performed.

Base/current HEAD: `4d1396bbe5d7f32ef89ff9be239067f5cf620631`. Shared dirty checkout remains shared and dirty. Repository write scope: this new report only. Private reviewer evidence: `/Users/germanbryzgalov/.hermes/cache/scratch/r5-guard-independent-5mjkqse3/`.

## Exact revision / independently recomputed hashes

Implementer evidence prefix `S=/Users/germanbryzgalov/.hermes/cache/scratch/r5-motion-guard-repair`.

- Packet: `$S/review-packet.json`, SHA-256 `37dbd349b1f67559faec86bc70e76c127a04d42abe29c0259993323f074c1c49`.
- Eight-payload manifest: `$S/owned-source-manifest.json`, SHA-256 **`b86bae9b86b4f56da019d06e0b610c2b7fb0698e286ee8c12d18458728531521`**.
- All eight live payloads match the packet and manifest. All **23 source-alias entries** match actual disk bytes: seven sources across live/strict/browser exports, plus two unchanged wrapper aliases. All **22 packet artifact hashes** match actual files, including receipt, traces, PNGs, bundle, command records, patch and retained RED evidence.

Seven files below are under `docs/research/design-agent-upgrade/rollout/motion-product-pilot/`; the repair report is under its parent rollout directory.

| Payload | SHA-256 |
|---|---|
| guard.test.mjs | `11c1ade61e9e53d3a2ad8275d3d13a97d20692158fa935b75ca915b9ec586b97` |
| output-guard.mjs | `42b299931e4258fda50c163081510e8c2188522920d956ff4257d14cd2dbe123` |
| policy.test.mjs | `bff5452d698f37f54214dac81584c3247701da22f8190ce9e48f643723a3d1ee` |
| policy.ts | `65144c5a5434597a6de5db7c06e2eb8951cbbed5957b0b5aa8e97aa9225f80df` |
| reference.html | `3ae24b67ebd776640fe5e595e025dd0e3e5bf9d84415c57a583bbd6ec5a5aafe` |
| reference.ts | `d658eac0c942453c4a1fc542a8585fbc494e4fd32651932161dee31735bb2ebc` |
| verify.mjs | `2b922f5e94610d3bddeb38814b0aab8dfda5afb1291c29bf7c2e381ff3ff97ad` |
| followup-07-motion-product-repair.md | `983794c193e4294af3c3f99ba49bc1b63c52766aaecb90d91b054d6e150a8981` |

Full guard, offline tests, verifier, application/reference/policy files, complete repair report and prior independent review were inspected. Actual old verifier bytes hash to `6792f97239ba08b7585f6210de7acf36d0af53b24575635b8870da3933112130`; independently generated full old/new unified diff exactly matches `$S/verifier.patch` (`2aec6968197326efc9f02848e5e4f9d709b9dea1f013b72f4bb0f80be405b2ec`). The only verifier changes are guard import/reservation, removal of permissive recursive OUT creation/default-keyboard parsing, and explicit cancel/all branch selection. **Application and temporal assertions, thresholds, timing, three-gesture acquisition bound, attempt retention and engine paths are unchanged.** The four unchanged application/UI/policy hashes also match the actual prior independent review, not merely implementer narrative.

## Finding closure

### R5-IR-01 — closed: destination/freshness

`output-guard.mjs:12–36` validates before reservation; `verify.mjs:8–10` reserves before reference checks, nonstdlib dependency resolution, export/build, server or browser work. Invalid mode/destination causes no output reservation or downstream side effects. Built-in module loading is not dependency/browser work.

- Absolute HOME/OUT/DEPS required; OUT must be canonical with no dot components, strictly within canonical `$HOME/.hermes/cache/scratch`.
- Scratch may not be a symlink/alias. Output parent must already exist, be a directory and equal its realpath; aliases/symlink parents, including contained aliases, are rejected.
- Canonical repository/dependency overlap is checked in both ancestor/descendant directions. Missing dependency suffixes are canonicalized through existing ancestors.
- Existing output directory/file/symlink/broken symlink is rejected with lstat, without reading/deleting an old receipt.
- Exclusive, nonrecursive `mkdir` reserves only a new leaf with mode 0700; ordinary same-leaf competition cannot reuse it. A later dependency failure consumes that leaf but creates no receipt; the next launch refuses reuse.

The 18 real-CLI negative cases use disposable fake ROOT/HOME and missing reference/dummy dependencies, and compare complete fixture tree fingerprints including symlinks/canaries. The current-source test suite never launches unsafe old verifier code against live ROOT. No unsafe live-ROOT probe was performed in this review. The test fixtures contain explicitly labelled non-browser receipts, never promoted to PASS evidence.

Boundary: this is an author-controlled local runner safety guard, **not an OS sandbox against hostile concurrent replacement of an ancestor directory**, malicious dependencies, or a malicious process rewriting fresh artifacts. HOME and the repository/dependencies are trusted execution inputs. The private packet/aliases bind source and receipt artifacts externally; the receipt does not itself embed a cryptographic source/run identity. Exclusive fresh OUT plus readback/hash binding closes the reported stale-receipt problem within this threat model.

### R5-IR-02 — closed: exact phase/default

`output-guard.mjs:13–14` accepts only `keyboard`, `cancel`, `all`; undefined defaults to **all**. Empty/unknown values fail before writes/dependency work. Four default/valid parsing cases pass through read-only validation; unknown/empty cases are also exercised through the actual CLI. Partial modes remain partial, not comprehensive acceptance. The genuine final receipt explicitly states `phase: all` and contains exactly 42 rows, so admission does not infer completeness from exit code alone.

## Fresh independent deterministic execution

Exactly one execution each; all exit 0. No required test failed and no rerun-to-green occurred. No new comprehensive browser launch was made or required.

Python orchestration used actual Hermes `sys.executable` (Python 3.14.9); Node `/usr/local/bin/node`. Subprocess environment removed every `GIT_*`, `PYTHONPATH`, `NODEPATH`, `NODE_PATH`, and any inherited `MOTION_GUARD_SOURCE`; `TMPDIR=/Users/germanbryzgalov/.hermes/cache/scratch`. Commands were argv arrays with no shell evaluation, cwd in fresh private reviewer evidence. Read-only Git checks separately used `GIT_OPTIONAL_LOCKS=0`, never donated to tests. No package install or ambient live `.git` donation.

Actual argv, shown with exact absolute paths:

```sh
/usr/local/bin/node --test /Users/germanbryzgalov/Friday-claude/docs/research/design-agent-upgrade/rollout/motion-product-pilot/guard.test.mjs
/usr/local/bin/node /Users/germanbryzgalov/.hermes/cache/scratch/motion-stage04/node_modules/typescript/bin/tsc -p /Users/germanbryzgalov/.hermes/cache/scratch/r5-motion-guard-repair/strict-export/tsconfig.json
/usr/local/bin/node /Users/germanbryzgalov/.hermes/cache/scratch/r5-motion-guard-repair/strict-export/docs/research/design-agent-upgrade/rollout/motion-product-pilot/policy.test.mjs
```

| Check | Fresh reviewer result |
|---|---|
| Offline guard tests | 28 PASS, 0 FAIL, 0 cancelled/skipped/todo; exit 0 |
| Strict TypeScript, hash-matched isolated export | exit 0, no diagnostics |
| Pure lifecycle decisions | 6 PASS; exit 0; not native visibility coverage |
| Eight-payload secret signature/literal scan + source inspection | No findings in bounded scope |

Strict config was inspected: strict/noEmit, ES2022+DOM, ESNext/Bundler, skipLibCheck:false, explicit isolated node typeRoots/types, isolated animejs declarations mapping. The existing strict export was reused only after all source and wrapper alias hashes matched; no source was copied over or modified by reviewer. These logs and command/exit metadata are under reviewer evidence. `execution.json` SHA-256: `28ff0917d1e38bdd21555137f786feeb355d90d89efba41a2ecc2f16f2686eab`.

Historical old-source 18 FAIL and scratch-alias 27 PASS/1 FAIL evidence remains retained and hash-checked; it was not rerun or counted as a new failure. Original 102 Python/76 Node totals and old technical integration are historical, not fresh executions in this review.

## Genuine repaired-revision browser evidence readback

Read the actual final JSON, recalculated every inventory, inspected raw values, and checked both trace ZIPs for integrity and parsed trace/network JSON. This is readback of implementer's **one** fresh repaired-revision comprehensive attempt, not a new reviewer browser run or synthetic test result. The private launcher was inspected: it does not precreate OUT. No destination was deleted/reused to obtain admission.

- `$S/one-comprehensive/receipt.json`: SHA-256 **`267f3f095c58141d03f64043787e749d6d45c8d0eefe3f4c20a4303de142bc79`**.
- Exactly **40 PASS / 0 FAIL / 2 NOT COVERED**, 42 rows; each actual engine 20 PASS / 1 NOT COVERED.
- Chromium `159.0.8154.6`; cached WebKit `27.2` / `webkit-2336`. Explicit executable paths are preserved in actual JSON. Not installed Safari.
- Eight actual inertia prerequisites: normal/dynamic-reduced/offscreen/regrab for each engine; **all first attempt**, each successful mid has active inertia and >1px progress over release. No dependent assertion retried or weakened.
- Chromium trace SHA-256 `96cae71774b2e0d5dd3e8281a8121de0a2ada6c3555eb6dff48f7e805edf36dd`: 1719 trace/network records, 373 before/373 after, 111 input, 645 frame snapshots, 109 screencast frames, zero errored after records.
- WebKit trace SHA-256 `3b1f25e3cc2095f42bf9672fc94c837b84c39ea137490a798bc4d0a291c435cf`: 1626 records, 372 before/372 after, 111 input, 633 frame snapshots, 30 screencast frames, zero errored after records.

Raw nonvacuity examples: Chromium offscreen prerequisite x93.0027 with live inertia → paused/offscreen x107.9398 → same x after wait; WebKit x102.3437 live → x111.8612 paused/offscreen → stable. Same-native-event regrab: Chromium x98.3969 → x98.3969; WebKit x98.5233 → x98.5233, both before active/after grabbed. Both reduced-startup rows retain 15 identical x100 samples after real x100 held drag. Dynamic reduced positions remain stable (Chromium x110.3067, WebKit x98.5099), with no replay. Escape rollback/repeat/semantic commit and cleanup rows retain their actual values. Uncaught page errors are empty in both engines.

Reviewer `receipt-analysis.json` SHA-256 `0ca08f24e082489d633e7d2c64468433d9aafcd818698db47ce46dd396a5bae9` retains recalculated counts, all eight preparations and trace inventories. The source diff confirms no new policy/temporal assertion weakening.

## Six bounded role verdicts — one actual reviewer identity

| Lens | Verdict | Evidence / limit |
|---|---|---|
| code-reviewer | PASS | Full guard/verifier/tests/report inspection; R5-IR-01/02 closed; no new blocking logic finding |
| typescript-reviewer | PASS | Unchanged application/policy hashes; fresh strict real declarations; guard stdlib JS logic inspected |
| qa-engineer | PASS | Fresh 28 offline + 6 policy, strict; actual 40/2 receipt and eight first-attempt prerequisites independently read back |
| security-secrets-scanner | PASS, bounded eight payloads | No secret signature/literal findings; no auth/payment/provider added; no utility-specific security profile or repository-wide history/CVE audit claimed |
| silent-failure-hunter | PASS for repaired evidence safety | Early dependency failure has no receipt; reuse rejected; invalid modes fail closed; observed FAIL propagation remains unchanged |
| design-reviewer | PASS carried only for unchanged desktop utility surface | Four exact application/UI/policy hashes match prior independent review; no new visual review or owner acceptance claimed |

Prior design verdict is explicitly carried from `followup-07-motion-product-independent-review.md` by actual unchanged hashes, not inferred from source appearance. No new layout, typography, image, brand or motion preference was introduced. Previous unchanged runner limits remain: acquisition catch does not classify all observation errors; abnormal browser-close/server cleanup is not unconditionally certified. Neither is newly introduced by this guard repair, and neither produces a claimed positive result here.

## Preservation / limits / handoff

Recomputed against original `r5-motion-reference/before.json`: HEAD and full semantic index unchanged; **103/103 protected hashes match**, including `.git/config`, wrapper/core, old fixture/integration runner, **25 Stroymat files**, and Simba BannerCarousel. All eight admitted payloads also match reviewer entry hashes after deterministic execution. Wrapper SHA-256 remains `a803bcfaf1d2e66eea7bddb9d56707e94e66b22d98b4a95145534b499b8b0bb3`. This bounded protected-path inventory does not attribute every foreign dirty path, object cache or concurrent parent metadata change. No foreign work was reverted.

Both **native hidden-page lifecycle rows remain NOT COVERED**. Chromium reports unsupported `Emulation.setPageVisibilityState`; cached WebKit has no established supported native hidden headless control. Synthetic visibilitychange ran with hidden=false and proves listener wiring/removal only; pure hidden policy decisions are not browser transitions. Physical touch/pen/OS cancellation, screen readers, mobile layout, installed Safari, deployed clients and actual Simba acceptance remain uncertified. Static accepted Stroymat B was not redesigned or required to drag. No browser windows, native IDE, credentials/authentication, provider calls, Git publication, installation or deployment occurred.

This closes the specific local guard blockers without inventing broader product acceptance. Coordinator may proceed to the next authorized Figma stage without another generic confirmation; subsequent source changes require their own revision-bound verification. The prior historical review/report/receipts remain unchanged.
