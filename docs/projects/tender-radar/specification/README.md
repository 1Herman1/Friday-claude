# Tender Radar — интегрированный исследовательский specification candidate

**Подготовлено для независимой финальной проверки родителем. Не принято, не опубликовано.** Это документы, DTO/schema, синтетические fixtures, исследовательские CSV и offline проверки. Здесь нет приложения, парсера, classifier, финансового калькулятора, legal/semantic engine, БД или активного ежедневного мониторинга. Findings не закрываются этим пакетом.

## Итог исследования

- [Реестр W01](research/W01/report.md): 25 источниковых систем; 1 VERIFIED_PUBLIC, 7 PARTIAL_PUBLIC, 17 TECHNICALLY_BLOCKED — это результаты исходного исследования, не свежая проверка и не полнота рынка. [CSV реестра](research/W01/platform_registry.csv).
- [Примеры W02](research/W02/report.md): 7 процедур, из них 5 с опубликованным авансом; ни у одной нет полного комплекта оригиналов той же версии. Безусловных PASS и подтверждённой статистики нет. [CSV примеров](research/W02/examples.csv).
- [Таксономия](taxonomy/taxonomy.md), [архитектура](architecture/architecture.md) и [план](plan.md) готовы как specification candidate, не реализация.

## Что читать

- `docs/TZ.md` — точная копия ТЗ основного repo.
- `plan.md`, `backlog.json` — 23 атомарные будущие задачи, зависимости, владельцы/отдельные reviewers, 98 критериев. Полная crosswalk: **9 semantic S + 38 AC = 47 entries**. Semantic S1–S9 — не стадии плана S1–S5.
- `architecture/` — Record 2.0, архитектура, wire contract и fixtures.
- `taxonomy/` — таксономия, qualification mapping, legal crosswalk и synthetic oracle. `fixtures/w03-original.synthetic.json` — исходные expected для независимого от нового DTO roundtrip, не архив baseline.
- `format-profile.json`, `verify_contracts.py` — явно ограниченный offline date-time/date/URI profile. URI validity не даёт разрешения скачивать URL; IANA/scope/evidence truth проверяются будущими S-правилами.
- `integration-crosswalk.json` — F01/F02/F03/F07/F08/F09/F10 связаны с новым DTO/критериями. Статус integrated candidate, **не finding closed**.
- `release-receipts/` — результаты RF01/RF02; `correction-report.md` — границы исправления. Корневые `integration-report.md`, `verification-*.json`, `execution-receipts.json` и `*.stdout/stderr.txt` сохранены как исторические integration receipts, не доказательство текущей ревизии.
- `manifest.json`, `manifest.sha256` — точный список файлов и SHA-256. Manifest-файлы исключают себя; root hash сообщается отдельно. Default verifiers read-only: rerun ничего не меняет; stdout receipts сохранять вне пакета. Изменение payload требует нового manifest и review.
- `source-hashes.json` — абсолютные private пути frozen входов; metadata внешнего provenance; default local команды эти пути не открывают, raw файлы не включены. Не публичный веб-артефакт.

## Исследования и citation namespaces

| Документ | Единственный соответствующий ledger | Правило |
|---|---|---|
| `research/W01/report.md`, `platform_registry.csv` | raw URLs в самом отчёте и CSV (`canonical_url`, `card_url`, `documents_url`, `results_url`, `conditions_url`) | У W01 нет общего номерного ledger; `evidence_files` — имена внешних frozen исследований, не включённых payloads. |
| `research/W02/report.md`, `examples.csv` | **`research/W02/ledger.json`** | Номера `[n]` относятся только к W02, не к таксономии. Raw `source_url` CSV сохранён byte-for-byte. |
| `taxonomy/taxonomy.md`, `methodology.md`, `tz_additions.md` | **`taxonomy/ledger.json`**, структурированный список `taxonomy/sources.json` | Собственная независимая нумерация `[n]`; не разрешать через W02. `evidence_file` относится к исключённым frozen extracts. |
| ПП675 correction | **`taxonomy/legal-crosswalk.json`** + выбранные цитаты `waste-primary-675.md` | Отдельный ID `PP675-2026`; исходный full-extract hash и локальный excerpt hash различаются намеренно. Это не новый live/legal verdict. |
| C07 price provenance | **`architecture/C07-provenance.json`** + строка C07 W02 CSV | Только REPORTED, original protocol отсутствует, reduction NA. `source_file`/hash указывают на исключённый frozen secondary extract, не на включённый оригинал. |

Не смешивать номера между отчётами и не подменять raw source URL citation ID. W06/challenger report в этот пакет не включён: при его отдельной выдаче нужен его собственный ledger, а не W02/W03. Числа и статусы в исторических reports — результаты их исходного исследования; свежих сетевых проверок упаковка не выполняла. W01 наличие отдельных прочитанных документов не закрывает W02 историческую выборку/A3.

## Что сознательно исключено

Нет baseline-каталогов, HTML, бинарных скачиваний, search/extract JSON dumps, токенов, cookies, browser state или аккаунтов. Полные C07 web extract и PP675 retrieval JSON не экспортированы. По ПП675 оставлены лишь дословные релевантные положения с URL/locators/hashes, не весь скачанный документ. Сохранённые citation ledgers содержат URL/названия/цитаты, не raw pages. Не включены старые progress/validation receipts с возможным смешением ревизий; ссылки исходной prose на старый `validation.json` следует читать как исторические — текущие проверки — команды ниже и `release-receipts/`; корневые receipts исторические.

## Повторная offline проверка

Нужен установленный Python с `jsonschema` (проверено 4.26.0), без installs/network. Имя каталога и cwd произвольны. Для каждой команды local manifest/inventory/hash guards обязательны; `-O` отвергается. Команды **ничего не перезаписывают**; полный receipt — stdout. Не направлять stdout внутрь sealed пакета.

```sh
python -B /path/to/package/verify_contracts.py
python -B /path/to/package/verify_plan.py
python -B /path/to/package/verify_decimal_boundaries.py
python -B /path/to/package/verify_bundle.py
```

Local PASS относится только к payload: 47 wire / 44 roundtrip / 47 crosswalk / 8 mutants и отдельные decimal regressions. Он не проверяет original files. Отдельный явный режим:

```sh
python -B /path/to/package/verify_provenance.py --root-map /path/to/roots.json
```

Формат `roots.json`: `{"roots":{"/original/prefix":"/available/prefix"},"correction_plan":"/available/correction-plan","correction_contracts":"/available/correction-contracts"}`. Никаких implicit siblings; для original paths можно явно указать identity mapping. Без map или при отсутствующих/недоступных originals: **UNAVAILABLE/NOT_VERIFIED, exit 2**, hash mismatch: exit 1, только полная проверка: exit 0. Этот режим дополнительно проверяет correction manifests, original copy hashes, inherited mutants и full legal excerpt provenance.

`build_integration.py` — **исторический provenance-only сборщик, НЕ portable command**: frozen topology/hardcoded TZ path сохранены как история. Не запускать на release candidate: он может перезаписать исправления. Не требуется для любой local проверки. Новая сборка означает новый candidate и review.

## Не снятые блокировки

Реальные A2/A4 требуют разрешённых current samples и реализованных repeated/error/partial runs. A3/R05 требуют оригинальных протоколов и воспроизводимых cohort/counts. A5 требует разрешённого host/schedule/channel и наблюдаемого E2E. Все A2–A5 **BLOCKED**. Отсутствие historical originals, owner limits и календаря не должно становиться blanket blocker для будущего direct WORKING/current technical slice; это проверяет только контрфактический DAG-тест, не разрешение запуска.

G4 не разрешает расширение: GEXPANSION требует бизнес-профиля/порогов владельца, наблюдаемой воронки и отдельного expand decision. Calendar conversion, API 401/403/409, SQL-driver exact money roundtrip, evidence truth и semantic negatives остаются будущими задачами. Родитель назначает независимую финальную проверку и только затем решает acceptance.

## Воспроизводимый порядок свода

Frozen hashes → allowlist publishable файлов → исходный oracle отдельно от DTO → полный S/AC crosswalk с точным текстом → offline wire/roundtrip → negative planning mutants → проверка исключений и CSV provenance → manifest → independent review. Никакой green schema result не заменяет runtime/real-source acceptance.
