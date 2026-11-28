# Remotion r7 — bounded independent evaluation

**Status: locally output-verified; independent review / acceptance / publication belong to the coordinator.** This folder is an isolated technical specimen, not a production dependency or client design proposal. The existing task gate `design-followup-08-remotion-evaluation` is not closed by this leaf.

## Brief and visual contract

Decide / Learn: one left-aligned educational progression, «Из кода — в видео»: Бриф → Композиция → Рендер → Проверка. One composition, 1280×720, 30 fps, 180 frames, 6 seconds. Four 45-frame beats; cubic ease-out reveal over 12 frames, then readable hold. Only transform/opacity animate. Frame state is pure; no wall clock, randomness, remote fonts/media, generated client imagery or invented analytics.

Typography is a deliberate **technical utility** exception, not a new approved brand font: existing macOS Georgia for editorial hierarchy, Helvetica for concise explanatory text, Menlo for the pipeline annotation. Local OS rendering only; no font files copied, uploaded, redistributed or added to a client. Cyrillic was visually inspected in both native stills and decoded MP4 frames. The warm neutral/ink/rust specimen palette is not an approved client token change. Existing typography pairs and motion doctrine were read; no protected client assets, Stroymat media or brand kits are borrowed. All text/layout is original for this evaluation.

This is a fixed video, not interactive web motion. No production autoplay or reduced-motion integration is shipped. Future use requires a player with pause controls / reduced-motion policy; static frames are available privately. The test player has native controls and is loopback-only, headless and closed after verification.

## Rights / exact versions

All installed `remotion` / `@remotion/*` entries are **4.0.547**, including transitive packages (28 lock entries). The npm lock retains integrity/resolved provenance. React 19.0.0; TypeScript 5.9.3; playwright-core 1.58.2. `@types/bun` 1.3.3 is a real explicit type dependency: this SDK exposes global `Timer` in its public declarations. It fixes strict compilation without skipLibCheck, casts, fake declarations or a Bun runtime.

`REMOTION-LICENSE.md` is the verbatim npm renderer license, byte-identical to official tag v4.0.547 / commit `4955ebc1ba196dd186446153cc5060e229386bcc` LICENSE.md. It explicitly permits evaluating fit before commercial use. Current work is only that independent non-commercial evaluation. No licenseKey, purchase, account, provider integration, paid generation or billing instrument is used. The company staff count is unknown; future commercial eligibility must be checked separately. Do not generalize this result into free production licensing.

Sources: https://github.com/remotion-dev/remotion/blob/v4.0.547/LICENSE.md ; https://www.remotion.dev/docs/terms-4-0 ; https://www.remotion.dev/docs/renderer . `/docs/terms` describes upcoming v5, not this v4 pilot. The v4 terms state that the software license prevails over conflicting terms. SDK source and binaries remain in private node_modules, not this repository.

## Containment and reproduction

Use macOS arm64, Node **/usr/local/bin/node v24.21.0**, a Python ≥3.11 with existing Pillow for the review sheet, an explicitly supplied existing cached headless shell, and an existing full FFmpeg for selected-frame extraction. The renderer itself uses its pinned compositor binaries. No installers download browsers; no studio UI, auto-open or bringToFront exists.

Create a fresh canonical folder under `$HOME/.hermes/cache/scratch`, then `tmp`, `deps`, and `deps/source` inside it (not the render output leaf). Copy this folder's text source into `deps/source`, and package.json / package-lock.json into `deps`. Before launching **every** npm/Node/Python child, remove `GIT_*`, `PYTHONPATH`, `NODE_PATH`, `NODEPATH`, and set TMPDIR=TMP=TEMP to that fresh private tmp. Set NPM_CONFIG_CACHE to the private cache and NPM_CONFIG_USERCONFIG to an empty private npmrc. Install only in that owned prefix:

```
/usr/local/bin/npm ci --ignore-scripts --no-audit --no-fund
```

Then, with cwd `deps/source` and environment `MOTION_DEPS=<private deps>`, `MOTION_ROOT=<actual protected repository>`, `MOTION_OUT=<fresh private leaf>`, `MOTION_BROWSER=<existing cached headless executable>`:

```
/usr/local/bin/node ../node_modules/typescript/bin/tsc -p tsconfig.json
/usr/local/bin/node --test contract.test.mjs runner.test.mjs
/usr/local/bin/node render.mjs
# The next test reads the freshly rendered actual clip, not fabricated media:
MOTION_TEST_VIDEO=<fresh output>/evaluation.mp4 /usr/local/bin/node --test native.test.mjs
/usr/local/bin/node playback.mjs
<existing Python with Pillow> review-frames.py <fresh output> <existing full ffmpeg>
```

Set those variables in the parent launch environment, not inside Node after startup. The actual executed commands/environment allowlist are in the private evidence packet named in the rollout report. `tsconfig.json` deliberately expects this private prefix layout and restricts typeRoots/types: do not install dependencies in this repository to appease editor diagnostics.

`output-guard.mjs` is a byte-identical source alias of the already published R5 guard (`../motion-product-pilot/output-guard.mjs`), included here so this folder's executable closure is self-contained. It validates absolute/canonical strict private containment, rejects symlink aliases, existing output, dependency/repository overlap and nonexisting parent, then exclusively reserves a nonrecursive leaf before SDK import/browser/build. It is a bounded local guard, not an OS sandbox against malicious concurrent ancestor replacement. The retained R5 phase enum is an implementation artifact, not extra render modes; r7 uses its default `all`.

All negative path/runner controls use disposable fake HOME/ROOT/dependency trees under private tmp. The dependency-failure control consumes its leaf, creates no success receipt, and rejects reuse. Tests never donate live .git metadata to fixtures. No root dependencies, roles, config, CI, client sources, Git refs/index/config or public media are changed by this pilot.

## Evidence and limits

See `../followup-08-remotion.md` and `evidence-manifest.json`. The private packet preserves real RED/GREEN logs, both failed render-verification attempts, actual render/ffprobe/decode receipts, hidden-browser argv, source hashes, 12 meaningful boundary/hold PNGs, actual-MP4 decoded frames/contact sheet and repeated-frame proof. No success receipt is written before successful full decode.

Browser playback reached the true six-second end with zero errors and zero external page requests, but recorded **57 dropped frames out of 180** in the software/headless run (114 video-frame callbacks). This is playback/decode coverage, **not smooth 30 Hz presentation certification**, hardware acceleration, Safari/mobile testing, accessibility certification or a performance advantage claim. Frame 102 was rendered twice to identical PNG SHA-256 under the same frozen bundle/host; no cross-host or bit-identical MP4 claim is made.
