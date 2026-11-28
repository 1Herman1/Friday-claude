# R5 — независимое critical admission review

## Verdict: REQUEST_CHANGES

**Наблюдаемое поведение application reference прошло единственный новый comprehensive run: 40 PASS / 0 FAIL / 2 NOT COVERED. Однако safety/freshness guard самого нового runner не обеспечивает заявленную private isolation.** Это не обнаруженный deployed client bug и не отмена реальных зелёных наблюдений. До admission требуется устранить R5-IR-01. Исходники reviewer не исправлял, тесты до зелёного не повторял.

Reviewer identity: один фактический Hermes subagent `R5freshindepreview` — независим от implementer; шесть перечисленных ниже областей выполнены им, не шестью вымышленными специалистами. Это адаптированное Hermes review, не запуск native Codex IDE roles.

Base HEAD: `4d1396bbe5d7f32ef89ff9be239067f5cf620631`. Scope — ровно шесть новых файлов; foreign dirty work сохранён. Единственная запись reviewer в repository — этот отчёт. Вспомогательные export/log/JSON находятся в `~/.hermes/cache/scratch/r5-motion-independent/`.

## Frozen revision

Пять файлов — под `docs/research/design-agent-upgrade/rollout/motion-product-pilot/`; repair report — соседний файл rollout. Полное содержимое всех шести прочитано до тестов. Хеши вычислены перед запуском и повторно сравнены после него; все совпали. Manifest: private `r5-motion-independent/frozen.json`.

| Файл | SHA-256 |
|---|---|
| reference.html | `3ae24b67ebd776640fe5e595e025dd0e3e5bf9d84415c57a583bbd6ec5a5aafe` |
| reference.ts | `d658eac0c942453c4a1fc542a8585fbc494e4fd32651932161dee31735bb2ebc` |
| policy.ts | `65144c5a5434597a6de5db7c06e2eb8951cbbed5957b0b5aa8e97aa9225f80df` |
| policy.test.mjs | `bff5452d698f37f54214dac81584c3247701da22f8190ce9e48f643723a3d1ee` |
| verify.mjs | `6792f97239ba08b7585f6210de7acf36d0af53b24575635b8870da3933112130` |
| followup-07-motion-product-repair.md | `cde922bbb0289cf94e2dd9fa08ae7aee6ddb91186b59a85e2194f892060c7feb` |

Загружены полные `.codex/CODEX.md`, `workflows/review-loop.md`, MD роли code-reviewer, typescript-reviewer, qa-engineer, security-secrets-scanner, silent-failure-hunter, design-reviewer и motion-curator. Parsed `developer_instructions` всех семи зарегистрированных TOML побайтно по тексту совпадают с прочитанными MD bodies после удаления заголовка/краевого whitespace. Прочитаны audit/repair, wrapper, старый integration runner, doctrine motion/motion-engine/apple-patterns, design-principles, TS rules/anti-patterns и security anti-patterns. Utility reference не получает Stroymat/Simba brand acceptance по ассоциации.

## Findings

### R5-IR-01 — ВАЖНО / blocking: output destination не защищён и допускает stale evidence

`motion-product-pilot/verify.mjs:7–17,21,53` — единственная проверка `MOTION_OUT` проверяет truthiness. Затем `mkdirSync(...,{recursive:true})`, `cpSync` и `writeFileSync` принимают существующий/произвольный путь. Нет canonical scratch-boundary check, запрета repository/dependency overlap, проверки symlink escape или exclusive fresh run directory. Пример конкретного пути по исходнику: при `MOTION_OUT=/Users/germanbryzgalov/Friday-claude` запись `OUT+'/reference.js'` направляется в live repository; `OUT+'/receipt.json'` тоже. Этот опасный пример **не исполнялся**.

При повторном использовании существующего OUT ранний сбой dependency/build до первого `check()` оставит предыдущий `receipt.json` на месте: текущий процесс завершится ошибкой, но положительный receipt по ожидаемому адресу будет старым. При успешном повторе старые artifacts перезаписываются без run identity. Значит fail-closed exit code есть, а гарантии свежести/приватности output нет. Это operational guard gap локального author-controlled runner, **не remote exploit или найденная утечка секрета**.

Исправление владельцу реализации: до любого write валидировать canonical private output parent, исключить repo/deps и их пересечения, создать новый уникальный/exclusive run directory; связать receipt с run ID и входными hashes. Проверить unsafe/reused/symlink destination и early failure только в disposable scratch. Не пытаться воспроизводить небезопасную запись в live checkout. Наш фактический запуск использовал новый проверенный private OUT, поэтому этот дефект не испортил его evidence.

### R5-IR-02 — КАЧЕСТВО / non-blocking: phase не fail-closed

`verify.mjs:7,32,37,53`: неизвестное непустое значение `MOTION_PHASE` выполняет keyboard+cancel, пропускает all-only lifecycle/motion checks и может завершиться exit 0. Inventory/allowed phase не валидируются. Например строка `al` по коду не означает comprehensive. Проверять enum и ожидание inventory до успеха. Это source-level finding; дополнительный browser run не выполнялся. Все три проверенных receipts имеют `phase: all` и точные 42 строки, поэтому их completeness этой находкой не опровергается.

Владельцем исправлений остаётся implementer/parent coordinator; оба finding открыты. Других подтверждённых application logic/security defects в bounded scope не найдено.

## Новое выполнение: ровно одна comprehensive попытка

Перед запуском объявлены strict TS + шесть policy decisions + одна two-engine all-phase попытка без rerun после required FAIL. Все subprocess env очищены от **каждого** `GIT_*`, `PYTHONPATH`, `NODE_PATH`, `NODEPATH`; `TMPDIR=$HOME/.hermes/cache/scratch`. Git read-only guard использовал отдельный env с `GIT_OPTIONAL_LOCKS=0`, не переданный тестам. Python orchestration — фактический Hermes Python 3.14.9, не системный Python старой версии. Node `/usr/local/bin/node` v24.21.0. Никаких install/provider/deploy/Git-write/browser-window действий.

Private prefix: `S=$HOME/.hermes/cache/scratch/r5-motion-independent`; dependency prefix `D=$HOME/.hermes/cache/scratch/motion-stage04`.

Фактически исполнены команды (полные argv/env/exit сохранены в `$S/execution.json`):

```sh
/usr/local/bin/node "$D/node_modules/typescript/bin/tsc" -p "$S/strict-export/tsconfig.json"
/usr/local/bin/node "$S/strict-export/docs/research/design-agent-upgrade/rollout/motion-product-pilot/policy.test.mjs"
/usr/local/bin/node "$HOME/Friday-claude/.codex/scripts/design-lint.mjs" \
  "$HOME/Friday-claude/docs/research/design-agent-upgrade/rollout/motion-product-pilot/reference.html" \
  "$HOME/Friday-claude/docs/research/design-agent-upgrade/rollout/motion-product-pilot/reference.ts"
MOTION_PHASE=all MOTION_OUT="$S/one-comprehensive" MOTION_DEPS="$D" \
MOTION_BROWSER="$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell" \
MOTION_WEBKIT="$HOME/Library/Caches/ms-playwright/webkit-2336/pw_run.sh" \
/usr/local/bin/node "$HOME/Friday-claude/docs/research/design-agent-upgrade/rollout/motion-product-pilot/verify.mjs"
```

| Проверка | Реальный результат |
|---|---|
| Strict TS isolated export, strict/noEmit, skipLibCheck:false, explicit types/typeRoots | exit 0 |
| Pure policy unit | exit 0, 6 decisions PASS |
| Design lint двух authored UI/source файлов | exit 0, «Проблем не обнаружено» |
| Единственный новый comprehensive | exit 0; 42 rows = 40 PASS, 0 FAIL, 2 NOT COVERED |
| Chromium 159.0.8154.6 | 21 rows: 20 PASS, 1 NOT COVERED |
| Cached WebKit 27.2 / webkit-2336 | 21 rows: 20 PASS, 1 NOT COVERED |

Нового required-positive FAIL не было; второй comprehensive reviewer не запускал. Все восемь `releaseWithInertia` prerequisites нового run приобретены **с первого** реального gesture; assertion retry отсутствует. Pure unit не прибавляется к browser row count.

## Проверка прежних evidence и невакуозности

Прочитаны JSON обоих implementer final runs; counts пересчитаны кодом, а не приняты из prose. `final-temporal/receipt.json` и `repeat-temporal/receipt.json` каждый содержат точно 42 rows, 40 PASS / 2 NOT COVERED, те же engines/versions/paths. Все пять экспортированных sources в каждом run совпадают с frozen hashes. Также сверены все пять sources нового export. Wrapper alias совпадает с неизменённым исходником.

| Run | Chromium preparation attempts: normal / dynamic / offscreen / regrab | WebKit attempts |
|---|---|---|
| final-temporal | 1 / 1 / 2 / 1 | 2 / 1 / 2 / 1 |
| repeat-temporal | 1 / 2 / 1 / 2 | 1 / 1 / 1 / 1 |
| independent one-comprehensive | 1 / 1 / 1 / 1 | 1 / 1 / 1 / 1 |

Архивы tracing ZIP обоих engines во всех трёх runs проверены на целостность и разобраны как trace JSON: реальные before/after protocol calls, input records, frame snapshots/screencasts. Saved final Chromium/WebKit — 1812/1830 trace records, repeat — 1935/1610. В saved final traces три timeout observations, в repeat два: соответствуют retained unsuccessful inertia preparation attempts; это не замаскированные assertion PASS. В новом run таких trace errors нет. Исторические failed diagnostic runs остаются на месте и не объявляются успешными.

Каждый successful prerequisite реально требует `mid.x > release.x + 1` **и** `inertiaPaused:false`; все retained успешные preparations удовлетворяют обоим условиям. Все offscreen rows всех трёх runs имеют живой `offPrerequisite.inertiaPaused:false`, затем реальный scroll/IntersectionObserver, paused state и стабильность. В новом run Chromium: x100.5792 live → x108.309 offscreen → x108.309 спустя наблюдение; WebKit: x86.2662 live → x90.5889 → x90.5889. Regrab измерен capture-before/target-after **одного mousedown**, не aged samples/microtask: новый Chromium x86.488 → x86.488, WebKit x117.6023 → x117.6023, перед событием active inertia, после grabbed=true. Threshold строго `<1px`.

Reduced-startup: в обоих engines held x100, затем все 15 release samples x100. Dynamic reduction приобретает уже движущийся engine, затем проверяет стабильность и no replay при restoration. В новом Chromium первый 60ms sample ещё имеет `inertiaPaused:false`, но x97.7617; следующий paused=true с тем же x. Поэтому результат означает проверенную позиционную стабильность, **не гарантированную обработку preference callback за 60ms**. Это сохранено как фактическое наблюдение, не стерто rerun.

## Actual API, semantic cancel и cleanup

Проверены установленные animejs 4.5.0 source/declarations через strict TS и чтение `draggable.js`: setX 450–460, stop 748–759, handleMove 945–965, handleUp 970–1099, enable/disable/revert 1130–1190. `setX` ограничивается axis-disabled, не lifecycle-enabled; handleUp действительно вызывает native onRelease **после** release scheduling и снимает trigger/document handlers. disable отдельно оставил бы touch preventers.

`reference.ts:26–32` законно композирует `handleUp → stop → disable → setX(grabStart,true) → enable` под synchronous application `cancelling` guard. Это suppress **semantic commit**, а не заявление «native callback не вызывался». Native onRelease может и должен сработать для cleanup; application onRelease/onSettle не публикуют commit во время cancel. Замены callbacks в новом cancel нет; старый wrapper destroy имеет свой прежний teardown, не изменённый этим пакетом. Cancel не уничтожает handle. Поздний mouseup/repeat actual gestures проверены.

Native range/обычные buttons дают keyboard equivalent без fake slider-role на drag div; новые keyboard значения устанавливаются немедленно. Escape возвращает range focus, lifecycle cancel не фокусирует offscreen content. Listener ownership/removal и observer.disconnect читаются явно в destroy; idempotent и active-unmount rows реально пройдены. Null engine x после destroy — результат revert/emptied animation map, не используемая рабочая позиция. Snapshot после destroy только diagnostic.

Runner check(false) сохраняет FAIL и в конце ставит exitCode=1; engine exception также добавляет FAIL. Successful path закрывает tracing/context/browser/server. Empty catch в preparation не делает exception PASS: затем проверяется реальное состояние, все failed acquisitions retained, exhaustion бросает с attempts. Но он не различает timeout от иной ошибки наблюдения; будущая доработка может сузить catch. Exceptional failure в самом browser.close не защищён внешним server-finally: cleanup гарантия уже слабее старого runner; в этом run cleanup exception не наблюдалось, unconditional abnormal-path cleanup не сертифицируется.

## Шесть bounded role verdicts под одной identity

| Область | Verdict | Основание |
|---|---|---|
| code-reviewer | REQUEST_CHANGES | R5-IR-01; application cancel/lifecycle соответствует прочитанным API |
| typescript-reviewer | PASS в bounded source scope | strict real declarations; нет any/casts для подавления errors; текущая HTML mount структура согласована |
| qa-engineer | REQUEST_CHANGES для harness admission | R5-IR-01; R5-IR-02 advisory; один новый all-phase run фактически PASS |
| security-secrets-scanner | PASS по шести owned files | signature/literal scan и чтение: секретов нет; auth/payment/storage не добавлены. Отдельного client security-profile у utility reference нет; CVE/history audit всего repo не заявляется |
| silent-failure-hunter | REQUEST_CHANGES для evidence safety | stale-output часть R5-IR-01; реальные observed failures не подавлены в финальном status |
| design-reviewer | PASS только desktop utility visual sanity | actual vision обоих saved final PNG, не owner acceptance |

Motion-curator context дополнительно применён: единственный импорт из wrapper, без прямого animejs import; keyboard не анимируется; pointer physics функциональна; finite-motion suspension — явная application policy, не новый приказ переделать accepted Stroymat B.

## Visual admission и непройденные границы

Читаю экран как desktop Operate utility reference для разработчика/проверяющего, спокойный технический интерфейс, без client identity redesign. Через actual vision tool открыты **оба** `r5-motion-reference/final-temporal/{chromium-reference,webkit-cached-2336-reference}.png` (1100×750). Видны: utility disclaimer, сильный h1, label/value, выраженный коричневый range focus outline, читаемые инструкции, зелёный marker, две текстовые кнопки и «Drag cancelled. Position 0 of 400». Контролы не перекрыты и не обрезаны; footer доходит до нижней границы viewport при нормальном page scrolling. Native slider appearance различается между engines допустимо. Новый бренд-шрифт, decoration, иные design preferences не требуются. Static PNG не доказывает motion: temporal evidence проверено отдельно.

**Native hidden-page остаётся NOT COVERED в обоих engines**, включая новый run. Chromium возвращает `Emulation.setPageVisibilityState wasn't found`; WebKit supported native headless hidden transition не установлен. Synthetic visibilitychange выполнен при hidden=false и доказывает только delivery/removal listener, pure decision — только policy. Ни getter override, ни fake observer, ни synthetic positive hidden PASS не применялись.

Не сертифицированы installed Safari, iOS/mobile layout, physical touch/pen, pointer capture loss, screen-reader announcements, measured contrast или owner design acceptance. Native Alt+Tab traversal cached macOS WebKit не объявляется plain-Tab parity. Клиентского createDraggable consumer не добавлено: это application reference, **не deployed client fix**, не actual Simba BannerCarousel acceptance. Accepted static Stroymat B не требует drag; его N/A/исторические RED исходной fixture не переименовываются в PASS.

## Старый technical baseline и preservation

Старый integration **не перезапускался reviewer**. Прочитан `r5-motion-reference/old-integration.log` и `motion-run-BXosRC/receipt.json`: result PASS, errors [], real-engine SSR/strict/normal/reduced/dynamic/interrupt/repeat/destroy groups. Receipt templateSHA, current wrapper и exported motion.ts совпадают: `a803bcfaf1d2e66eea7bddb9d56707e94e66b22d98b4a95145534b499b8b0bb3`; lock SHA совпадает с current pinned dependency lock. Fixture export в точности равен current fixture после единственной документированной import relocation `../../../../core/templates/motion` → `./motion`. Старый runner прочитан; его assertions не редактировались. Исторические 102 Python / 76 Node не запускались и не прибавлены к результатам.

Пересчитан current guard против implementer `before.json`: HEAD unchanged, semantic index unchanged, **103/103 protected hashes unchanged**, включая .git/config, docs/core, old pilot, old integration runner, **25 Stroymat files** и Simba BannerCarousel. Этот guard ограничен объявленными existing paths; он не доказывает атрибуцию всего чужого dirty checkout. Parent progress metadata и foreign media/funding work не отменялись.

Итог: новая runtime попытка зелёная в честно ограниченном scope; admission остаётся REQUEST_CHANGES из-за output isolation/freshness guard, не из-за invented product/design требований. Source fixes, Git publication и новый тестовый цикл — решение parent после этого отчёта.
