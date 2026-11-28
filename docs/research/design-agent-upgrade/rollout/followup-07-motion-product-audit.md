# R5 — bounded actual motion/product audit (read-only)

## Verdict

**Технический drag-примитив работает в проверенном контракте; готовая доступная product integration не найдена и не сертифицирована.** Accepted Stroymat B — статический каталог, не drag-приложение. Добавлять ему drag ради теста не требуется. Существующий pointer pilot даёт реальные RED по отсутствующим application-level controls, а не PASS по CSS-словам.

- Revision: `4d1396bbe5d7f32ef89ff9be239067f5cf620631` в общем dirty checkout. Hermes runtime, не native IDE. Restricted Mode / отозванное native input approval не обходились; существующее IDE-окно не трогалось.
- Только этот Markdown создан в репозитории. Ни production source, ни config, зависимости, Git index/refs не изменялись; install / paid / deploy / новая feature не выполнялись.
- Два реально запущенных **headless** engine: Chromium `159.0.8154.6`; cached Playwright WebKit `27.2` (revision directory `webkit-2336`). Это не тест установленного Safari и не физического iPhone.
- B+pilot matrix: **26 записей = 12 PASS + 8 FAIL + 4 N/A + 2 NOT COVERED**. Восемь FAIL — четыре различных отсутствующих поведения, повторённые в двух engines. Это readiness gaps технической fixture, не восемь deployed client bugs.
- Отдельно исходный неизменённый strict TS / SSR / real-engine temporal runner завершился PASS. Общие прежние 102 Python / 76 Node assertions здесь не перезапускались и не переобъявляются новым результатом.

## Scope, provenance, brand boundaries

Прочитаны `.codex/CODEX.md`, полные роли `design/motion-curator.md`, `quality/qa-engineer.md`, `docs/core/{design-principles,motion,motion-engine,apple-patterns}.md`, Stroymat project/brand/MASTER, Simba project/brand, текущие wrapper, fixture и runner, полный `BannerCarousel.tsx`.

Stroymat: B2B-каталог, Manrope/Golos Text, dials 5/3/3, разрешённая сдержанная luxury-ветка, без новой физики жестов. Simba: обычный pet ecommerce, dials 4/3/5, **не luxury**. Стиль B к Simba не переносится. Документ Simba всё ещё описывает прежнее расположение кода в корне; фактический компонент найден в `projects/simba/…`.

Точный accepted private artifact:
`~/.hermes/cache/scratch/stroymat-r3-repair-v1/preview-v4-frozen-exact/B.html`

SHA-256: `f238fad45b1d478abaede8120d3910eff4f842ea1166f569f05350dc63319245`.

Это сам B, не owner-view wrapper и не реконструированный HTML. Сервер отдавал его исходные bytes по loopback. Исходный `projects/stroymat/index.html` и собранный production HTML не запускались как замена принятому B.

## Inventory: реальные поверхности, не node_modules

Сохранённый `inventory.json`: **838 source-кандидатов** в `projects/`, `docs/core/templates/`, существующем `motion-pilot/`; расширения ts/tsx/js/jsx/mjs/html/css/py. Исключены node_modules, .git, dist, build, .next, coverage. Искомые маркеры: `createDraggable|animejs|templates/motion|from …motion`, отдельно `DragState|onPointerDown|onDragStart|onTouchStart|pointercancel|setPointerCapture`. Это bounded repository inventory, не доказательство отсутствия любых жестов вне этих расширений/маркеров.

| Фактическая поверхность | Что найдено | Граница вывода |
|---|---|---|
| `docs/core/templates/motion.ts:13–17,138–175` | Единственная найденная animejs wrapper/template; `createDraggable` | Template прямо говорит, что сам не входит в product bundle |
| `docs/research/design-agent-upgrade/rollout/motion-pilot/fixture.ts:1,38` | Единственный найденный consumer этого wrapper | Test-only pointer target, не клиентский интерфейс |
| `projects/simba/client/src/components/home/BannerCarousel.tsx` | Собственный DragState / pointer tracking / manual autoplay | Не использует wrapper; static audit ниже |
| `projects/perfect-skin/client/src/components/home/VideoReviewsSection.tsx:229,266` | Pointer interaction candidate | Inventory only, runtime не запускался |
| `projects/perfect-skin/client/src/components/home/ProSection.tsx:261,304,363` | Touch / pointer / settling candidate | Inventory only, runtime не запускался |
| `projects/perfect-skin/client/src/components/home/CategoryAccordion.tsx:65` | Touch selection candidate | Не объявляется draggable без отдельного аудита |
| Simba `lib/button-press.ts`, Perfect Skin `lib/press.ts` | Press/cancel lifecycle, не product dragging | Не считать consumer `createDraggable` |
| Stroymat `index.html`, `obnovlenie-assortimenta.html`; private B | CSS/IntersectionObserver reveal, anchors | Не drag consumer |

Дополнительный `motion-surface-inventory.json` содержит **43 файла** с requestAnimationFrame / IntersectionObserver / prefers-reduced-motion / scrollReveal / createDraggable / animejs. Группы: hb-landing global CSS; Simba CountUp/LottieScene/useReveal/useOnScreen, drawer/search/quiz/catalog/scroll/press surfaces; Stroymat 2 HTML; Perfect Skin hero/bestseller/pro/video/FAQ/catalog roll/crossfade/product chips/dialog/count/scroll surfaces; hb-learning static CSS. Маркеры — discovery, **не runtime acceptance**. Во всём scoped `projects/` не найден `createDraggable`/animejs или импорт wrapper; ни одной клиентской интеграции этого примитива не сертифицировано.

## Actual headless matrix

Desktop viewport `1200×750`, реальные mouse/keyboard события Playwright; без API/provider запросов. Все не-loopback requests заблокированы. Существующая fixture компилировалась esbuild из копии в private scratch; единственная адаптация — относительный импорт `motion` в копии. Engine и приложение не мокались, source не исправлялся. Изначальные отсутствующие controls не добавлялись.

| Проверка | Chromium | cached WebKit | Реальное наблюдение |
|---|---|---|---|
| B catalogue boundary | PASS | PASS | 11 anchors в DOM, 20 reveal nodes, 0 скрытых reveal, 0 running animations, 0 draggable=true |
| B keyboard focus | PASS | PASS* | 9 layout-visible anchors пройдены по порядку; solid outline 2px, opacity 1, браузер прокручивает focus в viewport |
| B Enter → materials | PASS | PASS | Hash `#materials`, scrollY 645; фактический focus на `section#materials[tabindex=-1]` |
| B reduced motion | PASS | PASS | matchMedia true; html scrollBehavior auto; все 20 reveal opacity 1 и transform none; animations 0 |
| B drag Escape/pointercancel | N/A | N/A | В принятом каталоге нет drag operation; не выдавать отсутствие drag за cancel PASS |
| B hidden/offscreen animation pause | N/A | N/A | Frozen B не имеет постоянного motion; reveal override уже делает контент статичным. Не является тестом infinite animations |
| Pilot keyboard equivalent | **FAIL** | **FAIL** | Tab/ArrowRight не перемещают tile: x=40; focus BODY; button/input/role slider/button controls = 0 |
| Pilot Escape while grabbed | **FAIL** | **FAIL** | После настоящего drag x=150, engineX=110, grabbed остаётся true после Escape |
| Pilot DOM pointercancel signal | **FAIL** | **FAIL** | После dispatch pointercancel на actual tile grabbed остаётся true; последующий mouseup требуется для завершения |
| Pilot reduced release | PASS | PASS | 20 samples через 20ms: x=150 во всех; spread 0px, порог строго <1px |
| Pilot offscreen release suspension | **FAIL** | **FAIL** | После настоящего release tile помещён top=2000px; через 120ms inertiaPaused=false; x продолжает меняться |
| Pilot native hidden-page lifecycle | NOT COVERED | NOT COVERED | Chromium protocol method отсутствует; WebKit native hidden transition не форсировался |
| Uncaught page errors | PASS | PASS | Пустой список pageerror; не эквивалент проверки всех console/network предупреждений |

\* WebKit на macOS: обычный Tab в default policy не обходил links, поэтому реальный link traversal выполнен **Alt+Tab**. Системные настройки не менялись. Первичный Chromium probe ошибочно обходил все 11 DOM anchors, включая 2 CSS-hidden, и попал в BODY после полного цикла. Это ошибка ожидания probe, не дефект B: исправлен только scratch harness на 9 `a:visible`, повторный реальный прогон зелёный. Исходный receipt сохранён как `initial-probe-receipt.json`. Нельзя заявлять одинаковую plain-Tab policy двух платформ.

Для native visibility вызов `Emulation.setPageVisibilityState` вернул точный protocol error `wasn't found`. Ни document.hidden getter, ни matchMedia, ни IntersectionObserver не подменялись. Dispatch одного visibilitychange не был бы тестом hidden tab и не объявляется PASS. Firefox expected executable metadata указывает `firefox-1572/…/firefox`, файла нет; engine не установлен и не запускался. Metadata текущего Playwright ожидает WebKit-2388, которого нет, но существующий **2336 реально стартовал** через явный executablePath. Это ограниченная совместимость конкретного cached build, не весь Safari support matrix.

Просмотрены private Chromium full-page B screenshot и original temporal pilot `mid.png`: B показывает hero → все 8 материалов → поставку → запрос прайса без пустых reveal-секций; pilot показывает только заголовок, пояснение и tile, никаких product controls. Это bounded visual sanity, не новая дизайнерская приёмка/contrast/mobile/screen-reader certification.

## RED findings: exact ownership and minimum repair

### R5-01 — нет accessible application integration (ВАЖНО для будущего consumer)

`fixture.html:3–4`, `fixture.ts:34–49`, `motion.ts:125–138`.
Fixture намеренно представляет pointer-only div. Реальный Tab/ArrowRight оставляет BODY/x40; controls=0 в обоих engines. Wrapper documentation `motion-engine.md:130–140` уже честно исключает tabindex/role/keyboard/ARIA/escape из примитива. Это **FAIL product-readiness criterion**, не нарушение заявленного low-level контракта и не deployed Stroymat bug.

Минимум следующего этапа: отдельная доступная application-level reference integration, **не замена технической fixture и не добавление функции клиенту**. Выбрать существующее конкретное действие/семантическую модель, дать native кнопочный эквивалент, visible focus, подходящие accessible name/state и keyboard updates без анимации. Не выдавать один tabindex или произвольный role за APG pattern. Существующие технические assertions оставить неизменными.

### R5-02 — Escape не завершает drag (ВАЖНО для reference application)

`fixture.ts:34–49`, `motion.ts:143–156`: нет application cancellation handler. В обоих engines после Escape x150/grabbed=true/releases0. Минимум: определить commit/cancel policy (rollback к началу или freeze текущей позиции) на уровне application и реализовать Escape без ложного release/commit; проверить повторный gesture, callbacks, focus и keyboard equivalent. Не использовать destroy как обычный cancel: destroy восстанавливает inline styles и окончательно удаляет handle.

### R5-03 — pointercancel не является cancellation path этого mouse pilot (ВАЖНО, ограниченный RED)

`motion.ts:143–156`, fixture: actual DOM pointercancel не завершает native mouse drag. Это **реальная отсутствующая реакция на данный DOM signal**, но signal сгенерирован программно; тест не доказывает поведение OS touchcancel, pen/pointer capture loss. Animejs 4.5 primitive использует mouse/touch listeners; нельзя объявить его Pointer Events implementation. Минимум: application cancellation adapter к корректному native event model, плюс focused tests настоящего поддерживаемого input и synthetic signal отдельно. Не обещать hardware touch/pen сертификацию headless mouse прогоном.

### R5-04 — offscreen lifecycle policy не реализована (КАЧЕСТВО / explicit readiness gap)

`motion.ts:143–156`, `fixture.ts:34–49`: нет IntersectionObserver/visibility owner для release. В финальном receipt Chromium x150→167.36959838867188, WebKit x150→191.6221923828125 при tile y2000; inertiaPaused=false. Это проверка предлагаемого **расширенного** lifecycle criterion: текущий documented drag-контракт offscreen suspension не обещает; общая доктрина прямо требует pause для **бесконечных**, а здесь конечная release inertia. Не переименовывать этот gap в regression или блокер принятого B.

Минимум: для будущей reference integration явно выбрать stop/freeze-on-hide/offscreen и no replay on return, отключать observer/listeners при destroy; не останавливать необходимое pointer following посреди live gesture без согласованной cancel policy. Native visibility пока остаётся отдельным незакрытым acceptance case, не синтетической зелёной галочкой.

## Simba — только bounded static audit

Файл `projects/simba/client/src/components/home/BannerCarousel.tsx` прочитан целиком (613 строк). Он зависит от React Router, icons, `bannersApi` и useMediaQuery; данные приходят через API (`168–173`). Без изменения dependency/API boundaries полноценный product runtime здесь не изолирован. **Live Simba results отсутствуют**, фиктивные banners и mock-component вместо него не создавались.

- Реальные положительные paths в исходнике: native button alternatives prev/next/dots (`566–607`), accessible labels, active-link tabIndex (`113–116,130–133`); `setPointerCapture` (`253`); document pointerup/pointercancel cleanup (`214–235`); autoplay pause on focus/hover (`490–493`); reduced preference проверяется при setup autoplay (`237–245`) и render (`337,397`). Это static observations, не PASS receipts.
- `228 → 221–224 → 281–314`: **pointercancel трактуется как pointerup**, поэтому достигнутый dx/velocity может перелистнуть баннер вместо отмены. Нужна явная cancel policy с отдельным handler и тестом active slide/repeat/capture cleanup.
- `237–245`: нет media-query change subscription, document.visibilityState или IntersectionObserver gate. Начавшийся interval не отменяется при одном лишь изменении system reduced preference; hidden/offscreen pause не реализован на application level. Браузерный throttling не равен гарантии остановки. Не измерялось в live runtime.
- `325–333,594–596` вместе с `397,506`: keyboard-activated buttons включают `isAnimating` и могут получить 300ms transform transition при no-preference. Требование `motion.md:23–24` о мгновенной keyboard navigation отдельно не обработано.
- Отдельной Escape-drag ветки и явной пользовательской stop/start autoplay control в этом файле нет. По одному этому файлу нельзя заключать отсутствие global keyboard handling или полную WCAG failure всего приложения.

Не мигрировать Simba на wrapper автоматически: он уже имеет product-specific infinite clones, API, native mobile scroll, capture, кнопочные альтернативы. Сначала отдельный разрешённый consumer audit с настоящими данными и существующей сборкой; затем минимальные fixes только доказанных paths, сохраняя pet-brand и действующие API.

## Existing technical baseline — unchanged

Actual command (cwd: private scratch, не live ROOT):

```sh
env -u GIT_DIR -u GIT_WORK_TREE -u GIT_INDEX_FILE \
  TMPDIR="$HOME/.hermes/cache/scratch" \
  MOTION_DEPS="$HOME/.hermes/cache/scratch/motion-stage04" \
  MOTION_BROWSER="$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell" \
  /usr/local/bin/node "$HOME/Friday-claude/.codex/scripts/test-motion-template.mjs" --integration
```

Exit 0. Actual output groups: export contract PASS; strict TypeScript PASS; real-engine SSR import/creation/subscription PASS; real headless normal/reduced/dynamic/interrupt/repeat/destroy PASS. Versions: Node v24.21.0, animejs 4.5.0, TypeScript 5.9.3, esbuild 0.28.2, playwright-core 1.65.1. Bundles before 53304 bytes / 20541 gzip; after 76780 / 27077 gzip. Original strict `<1px` and other assertions untouched.

Receipt: `~/.hermes/cache/scratch/motion-run-v7QmRo/receipt.json`; captured stdout `r5-motion-audit/technical-baseline.log`. Этот temporal PASS **не заменяет** RED missing-keyboard/cancel checks выше.

## Reproducible evidence / commands

Все следующие пути приватные, относительно `~/.hermes/cache/scratch/r5-motion-audit/`:

- `inventory.py`, `inventory.json`: source scan + до-аудита guards.
- `motion-surface-inventory.json`: 43 discovered files (не acceptance).
- `audit.mjs`: actual app/fixture bounded runner, no installs, loopback only, headless true; server/browser закрываются.
- `receipt.json`: final 26 results + version/executable/source hash + raw coordinates.
- `initial-probe-receipt.json`: исходные negative probes, включая объяснённые harness/platform focus observations; не замаскированы.
- `run.log`: stdout final run.
- `chromium-trace.zip`, `webkit-cached-2336-trace.zip`: actual interaction traces.
- `chromium-B.png`, `webkit-cached-2336-B.png`: full-page accepted B.
- `chromium-pilot.png`, `webkit-cached-2336-pilot.png`: pilot после offscreen probe; target вне кадра намеренно. Для видимого real temporal tile — `../motion-run-v7QmRo/{before,mid,settled}.png`.
- `before.json`, `guards.json`: before hashes and comparison.

Actual audit invocation:

```sh
cd "$HOME/.hermes/cache/scratch/r5-motion-audit"
python3 inventory.py
env -u GIT_DIR -u GIT_WORK_TREE -u GIT_INDEX_FILE \
  TMPDIR="$HOME/.hermes/cache/scratch" /usr/local/bin/node audit.mjs > run.log 2>&1
```

`inventory.py` при повторном запуске перезаписывает before snapshot: для независимого повторения сначала сохранить имеющийся `before.json`. Это private audit helper, не новый repository test runner. Финальный JSON count агрегирован кодом, не подсчитан вручную.

## Guards and remaining gates

После тестов: HEAD unchanged; semantic `git ls-files --stage` unchanged; **29 protected file hashes unchanged**, включая `.git/config`, wrapper, fixture.ts, Simba component и **все 25 Stroymat source/assets files**. Git subprocess environment очищен от GIT_* и установлен `GIT_OPTIONAL_LOCKS=0`. Git writes не выполнялись. Чужие refs/funding/parallel coordinator metadata не отменялись и не присваивались этому аудиту. Guard scope не равен полной атрибуции всех foreign dirty files.

Следующий минимальный пакет, **ещё не реализован**: (1) сохранить эти RED как baseline; (2) отдельная application-level accessible reference integration без client deployment; (3) согласованные keyboard/cancel/lifecycle semantics + actual browser RED→GREEN; (4) original technical suite unchanged; (5) native hidden-page test в поддерживаемом headless automation mechanism, при невозможности оставить NOT COVERED; (6) отдельный разрешённый Simba runtime audit перед его исправлениями. Не расширять это в redesign B, новую клиентскую drag-feature, install engine, native IDE retry или deploy.
