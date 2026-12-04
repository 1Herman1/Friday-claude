# R5 native-hidden integration — текущая source/CI сверка

## Новый документ, не восстановленная история

2026-12-04; genuine base [07be5c7912f3b10ad2f71a238bdb06ca0832c1bf](https://github.com/1Herman1/Friday-claude/commit/07be5c7912f3b10ad2f71a238bdb06ca0832c1bf), tree `9debf0e69a108a196638ed44924081f2623b31f1`. Этот путь отсутствовал в published base и shared working tree перед подготовкой. Документ написан заново для связи уже принятых R5 runtime/source и теперь опубликованного mandatory CI; он не выдаётся за recovered historical bytes.

Read-only historical task `design-followup-11-native-hidden-integration` имеет ровно три criteria: `preserve-original-behavior`, `native-webkit-evidence`, `mandatory-offline-ci`; required checks: `clean-regression-and-schema`, `independent-exact-source-admission`. Его six-path scope — пять source files в таблице ниже плюс **этот новый документ**. Gate был blocked с причиной «нет restored workflow/schema/document delivery». Workflow/schema и actual CI теперь есть; этот новый документ завершает документальную часть source-сверки. **Gate state — отдельная запись:** координатор проверяет независимое semantic admission текущего exact six-path scope и фиксирует criteria/checks/reviews в `.codex/.runtime/tasks/design-followup-11-native-hidden-integration.json`. На базовом 07be этого документа ещё не было; данный текст сам не инициализирует, не меняет и не закрывает gate.

## Exact source bindings на 07be

SHA256 рассчитаны из genuine Git blobs; три R5 sources совпадают с immutable runtime admission. Здесь код/fixtures/workflow не меняются.

| Путь от корня repository | SHA256 |
|---|---|
| `docs/research/design-agent-upgrade/rollout/motion-product-pilot/verify.mjs` | `db177eea4627dd9e05d4c793b5c6fa50cf32ca508b3d1c7e5f35d845efb28f4b` |
| `docs/research/design-agent-upgrade/rollout/motion-product-pilot/native-hidden.mjs` | `fd0933f91afb303d0d6ac1c6a3e8b92617e7a0dd521e047365d3b656375faf57` |
| `docs/research/design-agent-upgrade/rollout/motion-product-pilot/native-hidden.test.mjs` | `0423519f904ac0614a78e6271df91844bb55e2607b1f438dd0213c3a92bddeb1` |
| `.github/workflows/design-regression.yml` | `e8eeb05b3554c781bcf3c55e839e2aa95e2ce4aa0819d8579254e867e4b755a5` |
| `.codex/scripts/test_design_ci.py` | `33770aa0844691bec34a4f03a4b442eae467943c48f596410a8299f75b395087` |

## Criteria → evidence → bounded state

| Исходный criterion/check | Evidence и статус |
|---|---|
| `preserve-original-behavior` | [Canonical acceptance](followup-11-motion-native-hidden.md): original40 assertions и production reference/wrapper сохранены; все40 behavioral checks PASS. Immutable reviewer471627 independently re-evaluated raw40 и code3 hashes. Этот verdict перенесён по совпадающим hashes, не новый replay. |
| `native-webkit-evidence` | Тот же fresh current-source canonical: **41 PASS / 0 FAIL / 1 NOT COVERED**, phase all, **1 invocation / 2 headless launches / 0 retries**. WebKit native-hidden PASS: 6 fresh trusted transitions, unchanged getter identity, trusted mouseup, live16.2851px before command/prehandler, hidden/return drift0px, same release/document, matched listener removal и отсутствие semantic replay после destroy. Chromium native-hidden NC остаётся NC. |
| `mandatory-offline-ci` | [Actual Design regression47392075033 SUCCESS](https://github.com/1Herman1/Friday-claude/actions/runs/47392075033) на exact07be. Mandatory step после locked dependencies, **до Chromium provisioning**, исполнил **215 cases = 50 Node TAP + 165 Python** (`12+28+15` в трёх modes), не215 уникальных contracts. В Node включены native-hidden9/outputguard28/policy6 assertions в1TAP-case; остальные suites и повторы раскрыты в [tests README](remotion-pilot/verifier-v2/tests/README.md). Это offline CI, не Linux native-WebKit replay. |
| `clean-regression-and-schema` | На exact07be full Python **155 PASS** (включает15 workflow contract methods), existing Node **93 PASS/0skip/0cancel/0fail**, strict TS (`skipLibCheck:false`), SSR и реальный headless motion PASS; все jobs/steps success. Actual runner Python3.12.16/Node24.22.3. Parent exact export full155+mandatory215 и independent full155 — отдельные actual executions. |
| `independent-exact-source-admission` | Historical code3+canonical runtime bounded admission есть; mandatory-CI и correction source review/CI есть. **Новое semantic admission всех шести paths с этим документом обязательно** и не подменяется суммой прежних verdicts. Координатор проверяет carried five source hashes/runtime+CI и эту prose revision, затем записывает фактическое решение исходного gate отдельно. |

Не превращать ограничения broader rollout в новые критерии этого bounded gate. Возможность переоценить gate не означает whole-R5 acceptance.

## Immutable runtime и fresh CI evidence — разные слои

Runtime packet `~/.hermes/artifacts/r5-canonical-run-b612vjch/`:
- `raw-output/receipt.json`: `44546f487d63591ce5404c212d2afe3e695a428c6d998ce13bf1f100a5bef756`;
- emitted `reference.js`: `bc15c8891b8d70ba6e4d53276f07230bcdb587004af1b1bc232043ad646f98fd`;
- final manifest: `05b5f4df6cf61bc2da23d21dc1677044b0606e41345348582b9acfc64f8554cf`.

Immutable independent `~/.hermes/artifacts/r5-runtime-admission-471627/review.json`, SHA256 `b2c3984b3163af5603912bd12b5b1955c6d7c2849b4c8de1fd4a399a364aad41`: **PASS_BOUNDED_PUBLICATION**, одна actual identity `20261203_221413_471627`, шесть загруженных MD/TOML lenses, не шесть людей/native Codex IDE. Reviewer проверил42 rows, traces/CRC/process/cleanup/source bindings без browser replay; compiler/9native/28guards/6policy были hash-carried, а не заново исполнены reviewer.

CI packet `~/.hermes/artifacts/offline-routing-parent-72cb8a9e/ci-validated.json` связан с exact07be и actual artifact15872295742. Проверены18JSON/9receipts:6PASS и3expected-negativeFAIL; 24 positive four-phase proofs, same-document restored history и same-frame destroy/cleanup. Они подтверждают existing real Chromium suite, не WK2336 native-hidden. Полная история routing FAIL0606→correction07be и source/offline Remotion limits — [followup12](followup-12-offline-ci-acceptance.md), действующий [versioned README](remotion-pilot/verifier-v2/README.md).

## Сохранённые границы

Cached WebKit27.2/revision2336 с Playwright1.65.1 — **NONDEFAULT** относительно SDK2388/mac14override2251; compatibility подтверждена только observed cases. Chromium native-hidden **NOT COVERED**. Physical touch/pen/mobile, installed Safari, Firefox, screen-reader, actual client/Simba acceptance остаются непроверенными, но не были условиями исходного bounded integration gate. Reference не deployed widget; core/клиенты/права/owner gates не менялись.

Trace ZIP не содержит полного served JavaScript body; build binding — source/deps/process/server/emitted hash и observed semantics, не выдуманный response-body hash. Postdestroy NaN→JSON null не geometry proof. Chromium stderr сохраняет environment warnings, поэтому pageerror-free не zero-stderr certification. Missing older historical41/1NC и14-check packets не восстановлены этим новым run. Прежние setup/parser/withdrawn-finalization failures сохраняются.

Новых browser/native/render/build/auth calls или runtime allowances этой сверкой не дано. Зелёный CI07be не покрывает более поздний docs commit; его run проверяется отдельно. Эта source-сверка требует независимого semantic review точных байтов и **сама не является task-gate closure или публикационным разрешением**.
