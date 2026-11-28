# R7 exact-candidate independent admission — PASS

Один реальный независимый reviewer: **Hermes / r7-independent-7x24dkgb**, с семью загруженными профильными lenses (source/QA/TS/secrets/silent/visual/DevOps), не семь человек и не native Codex execution.

## Привязка и полнота

Base `04e0ef7df22c4233820ee185a22738150a526bc9`, tree `ae4e4fe066bd4ecb8ae427cc245527228908f4e3`. Все **24** SHA-256 из `candidate.json` проверены; `owned.diff` в точности равен Git delta; все **4610** экспортированных blob соответствуют tree. Полностью прочитаны authored R7 source/tests/helpers/README/license/report и четыре metadata payload. Lock и evidence JSON проверены структурно программно, не выданы за построчное ручное чтение. Проверены **20 payload / 19 source entries / 90 evidence entries**, включая размеры и хеши. Сам evidence manifest не включён в собственные source hashes: это корректное различие счётчиков.

28 Remotion-family lock entries и22 установленных пакета —4.0.547. Все225 dependency lock entries содержат npm registry provenance и sha512 integrity. Использована полная частная копия уже завершённого locked ci-deps prefix, не новая установка:12709 файлов/symlink entries равны исходному prefix после выполнения. Нет borrowing root node_modules. Guard совпадает с опубликованным R5; verbatim license совпадает с фактическим npm SDK и сохранённым official v4 license. SDK/source/binaries не публикуются.

## Свежая проверка exact bytes

- Strict TypeScript exit0, реальные TS5.9.3/React19/Remotion4.0.547/@types/bun1.3.3; без skipLibCheck/фиктивных declarations.
- **8/8 tests PASS**,0fail/0skip. Все guard-negative paths используют только disposable fake ROOT/HOME. Дополнительная независимая exclusive-reservation race: один winner/один ожидаемый nonzero; canary цел. Обрезанная частная копия MP4 ожидаемо отвергнута full decoder (exit1), log сохранён.
- **Один заранее объявленный native render**, exit0: exact candidate `render.mjs` реально вызывает SDK bundle/openBrowser/selectComposition/renderMedia/renderStill. Никакой FFmpeg-only подмены. Свежий MP4:353631bytes, SHA256 `58e042eb087f783a75aeb2e72de2f6fa5c9388e220d8e1e6348e8d4e6dffeaa4`;180frames,6s,1280×720,30/1fps,H.264,zero audio. ffprobe и полный rawvideo decode PASS. Реальный pix_fmt=yuvj420p/full-range; narrow-range/color-fidelity не обещаны.
- Frame102 дважды: `e4f51961b9bc8f4d45972941bebf401b7d627f5ea6624f7f155ea179ba037fd3`. Свежий MP4 также фактически совпал с worker MP4 на этом host; это наблюдение, не межхостовая гарантия.
- **Один headless playback**, ended=true/currentTime=duration=6, errors=[]/external=[]. **83 dropped /180 total**,86callbacks. Worker measurement57/180 и114callbacks сохранено отдельно. Ни один замер не подменён благоприятным повтором; **smooth30Hz НЕ сертифицировано**.
- Fresh design lint:1explicitTSX,0errors/0warnings. Реально просмотрены newly decoded12boundary/hold frames и full-resolution frame102: кириллица без обрезки, наложений нет; иерархия и отступы сохранены, beats идут по порядку, progress завершается. Это внутренний технический этюд с utility fonts, не клиентская бренд-приёмка. Низкая entry opacity не выдаётся за доступное статичное состояние.

## CI carry и metadata

Самостоятельно разобраны сохранённые **actual run46153417220/jobs/log/ZIP15265819898**: exact04 SHA success,1job/все17steps success,104Python/85Node PASS; strictTS/SSR/integration шаг success. ZIP digest совпадает, CRC исправен;14JSON/7receipts=5PASS+2expectedFAIL. В actual negative DOM jump12px; zero-inertia имеет3реальные preparations, release velocity0 и без authorized destroy. Пять positive live deltas>1px, same-frame destroy. Исторический FAIL сохранён.

Полный104/85 не запускался заново: **все прежние executable/workflow/test blobs неизменны**, точный24-path delta — только rollout docs и отдельный незарегистрированный pilot. Старый CI не объявляется R7/Linux certification и не исполнял R5 application40-row matrix. R4 BLOCKED/R5 PARTIAL/R6 BLOCKED не стали COMPLETE; поздние роли/Herdr остаются pending. Figma/Canva timeout/not_connected и withdrawn native input — явные parent observations, не повторно запрошенные права. History lookup нашёл documentary confirmation, но direct same-lineage scroll недоступен; повторного tool/access/IDE PASS не заявляю.

## Реальные границы безопасности

Блокирующих findings в текущем private owner-controlled scope нет. Bounded scan всех24text payload и фактических14artifact JSON не нашёл credentials/injection signatures; actual video/frame metadata и визуалы не содержат клиентских данных. Это не полный CVE/OS/network-process audit.

1. `playback.mjs`/`review-frames.py` доверяют существующему owner-controlled evidence folder: не recompute receipt SHA и не защищают отдельно каждый leaf/annotation от заранее помещённых symlinks. Не являются универсальными authenticated/stale-evidence validators. Здесь freshness/hash closure проверена отдельно и leaf создан новым. Для shared/untrusted reuse нужны hash/regular-file/no-follow проверки.
2. Playback проверяет errors до awaited screenshot, не непосредственно перед JSON save. Нынешний статичный локальный player вернул пустые errors; это не general late-error-safe web verifier. Дополнительного browser rerun с инъекцией не делалось (один playback по контракту).
3. SDK require в render выполняется после output reservation, но до внутренней TMP/env validation. В реальных launchers private TEMP и scrub установлены **до Node**, поэтому это trusted-launch contract, не sandbox от злонамеренного исходного процесса/SDK/ancestor replacement. MOTION_ROOT — явно доверенный input.

## Scope и handoff

Evidence: `/Users/germanbryzgalov/.hermes/cache/scratch/r7-independent-7x24dkgb`. Review files размещены в текущем R7 publication packet, не поверх исторического CI review. Никаких source fixes, installs, Git writes, gate closure, UI/auth/provider calls, publication или deployment. HEAD04/config соответствуют snapshot; staged delta пуст. Raw index отличается от старого raw hash, семантического staged изменения нет; rollback не выполнялся. Все24candidate bytes и частные source bytes повторно совпадают.

Лицензия допускает именно noncommercial fit evaluation. Коммерческая применимость/staff count неизвестны; нет blanket free production. Owner visual acceptance, deploy, physical/mobile/Safari/a11y и smooth presentation вне этого PASS. Gate `design-followup-08-remotion-evaluation` остаётся у родителя.
