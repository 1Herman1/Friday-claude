# Follow-up 08 — Remotion r7 evaluation

## Outcome

**Implemented and locally output-verified. Independent review, coordinator acceptance and publication are still pending.** Gate `design-followup-08-remotion-evaluation` remains the parent's responsibility; this leaf did not close it. This work is independent of the blocked Figma/Canva connections and does not change their status, the R5 partial/native-hidden coverage or IDE Restricted Mode.

A real React composition was bundled and rendered through **@remotion/renderer 4.0.547 `renderMedia`** into H.264 MP4. It was not substituted by an FFmpeg-only animation. Original technical lesson: «Из кода — в видео», one left-aligned Decide / Learn surface with Бриф → Композиция → Рендер → Проверка.

**Private MP4:**
`/Users/germanbryzgalov/.hermes/cache/scratch/r7-remotion-f7h3u_2e/render-verified-final/evaluation.mp4`

- 353631 bytes; SHA-256 `58e042eb087f783a75aeb2e72de2f6fa5c9388e220d8e1e6348e8d4e6dffeaa4`.
- ffprobe counted **180 decoded frames**, 1280×720, average/rate **30/1**, stream/container duration **6.000000 s**, exactly one H.264 video stream and **zero audio streams**.
- Complete `ffmpeg -v error -xerror … -c:v rawvideo -f null -` decode exited 0. Silence is in the downloadable file, not just the player mute setting.
- Actual cached Chromium headless shell **159.0.8154.6**, not a newly downloaded browser. Remotion and playback process argv prove headless launch and profile containment under the private launch tmp. No studio/UI/focus operation.

## Verification evidence

Private packet: `/Users/germanbryzgalov/.hermes/cache/scratch/r7-remotion-f7h3u_2e/`.

| Requirement | Observed result / receipt |
|---|---|
| TDD missing render | `red-missing.log` → `green-missing.log`; missing/empty output cannot be accepted |
| TDD invalid metadata | `red-metadata.log` → `green-metadata.log`; rejects wrong dimensions/rates/frames/duration/codec, extra audio and invalid bounded spec |
| TDD progression | `red-progression.log` → `green-progression.log`; ordered four beats, frame bounds, exact endpoints and pure state |
| Output/failure runner | `red-runner.log` → `green-runner.log`; final expanded matrix in `clean-final-check-1.log` |
| Full final suite | **8 tests PASS, 0 failed/skipped** on clean private lockfile install; includes native ffprobe/full decode against the actual clip |
| Strict types | `clean-final-check-0.log`, exit 0; actual React/Remotion types, no skipLibCheck/fake declarations |
| Design lint | `design-lint.json`, exactly 1 explicit TSX target scanned, 0 errors/warnings; private cwd, no client MASTER applicability |
| Missing type-prefix negative | `missing-types-negative.log`, expected exit 2; no borrowing checkout ambient types |
| Exact install | `clean-npm-ci.log`: `npm ci --ignore-scripts --no-audit --no-fund`, 176 packages, private prefix/cache only |
| Real native render | `render-verified-final.log`; `render-verified-final/render-receipt.json` and `probe.json` |
| Determinism | `render-verified-final/determinism.json`: frame 102 rendered twice, PNG SHA-256 both `e4f51961b9bc8f4d45972941bebf401b7d627f5ea6624f7f155ea179ba037fd3` |
| Playback | `render-verified-final/playback.json`: reached ended=true/currentTime=duration=6, 1280×720; zero page errors / external page requests |
| Visual inspection | 12 boundary/hold frames, decoded MP4 contact sheet and full-resolution decoded frame 102 were actually loaded through vision; native final frame also inspected |
| Preserved source | `render-source-carry-readback.json`; rendered composition/renderer/dependency lock unchanged while tests/review helpers were completed |
| Working-tree safety | `protection-readback.json`: HEAD, Git config and semantic index unchanged. Known coordinator `FOLLOWUP-PLAN.md` update; a late unrelated foreign `trade-performance/journal/TZ.md` prose edit was read-only classified and preserved, not adopted or changed by this leaf |

The canonical private output is exclusively reserved before SDK import/build/browser. Negative launches cover noncanonical/relative paths, missing parent, existing/broken symlink, alias parents/scratch roots, repository/dependency overlap in both directions and invalid phase/home. All use disposable fake HOME/ROOT/dependency trees with before/after fingerprints. Dependency failure leaves no success receipt and consumes the destination, so reuse is refused. No negative control targeted the live repository.

Exact executed commands and selected environment values are recorded in `final-render-command.json`, `clean-check-commands.json`, and `review-frames-existing-ffmpeg-command.json`. All suite/build/npm children scrub GIT_*, PYTHONPATH, NODE_PATH and NODEPATH; TMPDIR/TMP/TEMP were set **before** startup. The actual Hermes environment Python is 3.14.9; the existing Hermes venv Python was used for Pillow, without PYTHONPATH donation.

## Visual self-review (not independent acceptance)

Read as an educational motion specimen for internal tool evaluation, not client branding. The actual decoded contact sheet is:
`/Users/germanbryzgalov/.hermes/cache/scratch/r7-remotion-f7h3u_2e/render-verified-final/decoded-contact-sheet.png`.

Frames 0/45/90/135 introduce the next beat at reduced opacity; 12/57/102/147 show its fully readable hold; 44/89/134/179 show the endpoints. Observed Cyrillic is correct and uncut; headline/body/code/footer do not collide; margins and text hierarchy are consistent; active step and progress advance in order and the final bar completes. No centered marketing stack, grid of feature cards, ornamental icons, gradients, client identity or fabricated metrics. Slop self-audit: **0/10** for this deliberately selected utility-font specimen; this is not a score of production design quality or independent reviewer approval.

Local Georgia/Helvetica/Menlo are intentionally utility typography, not font adoption. No font binary redistribution or remote font requests. Video is fixed resolution; mobile layout, player a11y/reduced-motion integration and client acceptance are not certified. Entry fade temporarily lowers contrast; those transitional frames are not presented as static accessible document states. Four 1.5-second beats demonstrate the pipeline, not a finished long-form lesson.

**Playback limit:** headless software playback decoded/reached the end but reported **57 dropped frames / 180 total**, with 114 requestVideoFrameCallback samples. Do not claim smooth 30 Hz presentation, a hardware-accelerated result, Safari/mobile support or a performance advantage. Encoded 30 fps / exact-frame acceptance is separate from real-time presentation. No favorable rerun was substituted for this measurement.

## Failures retained and narrow corrections

1. Strict compilation initially found the SDK's public undeclared `Timer`; installed real pinned `@types/bun@1.3.3`, not a fake declaration, type suppression or runtime change. Original strict log retained.
2. First real render produced 180 frames/stills but post-render ffprobe failed on macOS dylib discovery. Added a real regression RED/GREEN and child-local DYLD_LIBRARY_PATH to the compositor directory, following the SDK's explicit-environment pattern.
3. Second real render's probe passed, but the stripped bundled FFmpeg lacked the null muxer's default wrapped_avframe encoder. A native regression and explicit rawvideo decode fixed that verifier. Third/final render and full decode passed. All three videos, logs and frozen source aliases remain private; the composition bytes never changed between renders.
4. Review extraction first hit filter-expression quoting, then the stripped bundled filter set. Both failure logs retained. The already existing full FFmpeg 7.1 successfully decoded the selected actual-MP4 PNGs; it did **not** create the video. The first review Python command lacked Pillow; the already installed Hermes venv Python 3.14.9 supplied it without installing anything.
5. An expanded containment fixture accidentally normalized its intended `x/../leaf` input with path.join; the resulting non-guard failure is preserved in `clean-check-1.log`. Corrected the fixture to pass the literal noncanonical token, then all 8 clean-prefix tests passed. No guard weakening or live-tree rollback.

## License, source closure and scope

All **28 Remotion-family lock entries** and **22 actually installed Remotion-family packages** are exactly **4.0.547**, official tag commit `4955ebc1ba196dd186446153cc5060e229386bcc`. Verbatim `REMOTION-LICENSE.md` matches the official pinned license and actual npm renderer bytes. Current v4 terms are https://www.remotion.dev/docs/terms-4-0 ; the software license prevails. This independent non-commercial fit evaluation uses the explicit evaluation eligibility. No account, licenseKey, purchase, paid provider call or expense. Company staff count remains unknown: future commercial use needs its own license check, not a blanket free-production claim.

Owned implementation, lock, tests, source/license aliases, reproduction notes and evidence hash inventory are under `remotion-pilot/`. Only that folder and this report are leaf-owned repository writes. No root dependency/global config install, client assets/source, roles, production integration, CI, Git write/commit/push/dispatch, authentication retry or public binary output. Existing foreign dirty work is preserved. All large dependencies/video/PNG/failed outputs are private. The parent may independently review this frozen payload and decide publication; no stage beyond r7 is claimed complete here.
