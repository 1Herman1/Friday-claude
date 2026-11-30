# W04 — минимальная архитектура Tender Radar (предложение, не реализация)

## Зачем и границы
Сначала нужен воспроизводимый ответ «что найдено, что изменилось, откуда взялось условие оплаты и что сегодня не удалось проверить», а не платформа SaaS. Один владелец, без биллинга и OrganizationId. Все решения ниже — кандидат для W06/challenger, не выбор production-стека. Объём и частота изменений источников unknown. Проект не создан, сервисы не запускались.

Источники требований: `docs/projects/tender-radar/TZ.md` R01–R06 и A1–A5; `project.md` строки 13–27; `docs/core/stack.md` — только defaults, не обязательство применять Next/Supabase/Redis. Приоритет у актуального TZ.md, включая финансовое дополнение. Роль архитектора адаптирована к Hermes, не native Claude.

## Схема
```text
реестр операторов → секции/порталы/агрегаторы → capabilities + evidence доступа
                           ↓ разрешённые адаптеры
ежедневный trigger → durable задания/lease → list → detail → documents/results
                           ↓                    ↓
                 raw snapshot + hash    неизменяемые документы/версии
                           ↓                    ↓
                 нормализация → identity/лоты → facts/evidence
                                                ↓
                 payment parse fail closed + taxonomy + operational UNKNOWN
                                                ↓
                 snapshot/diff → отчёт свежести/покрытия/ошибок → доставка
```
MVP — модульный batch-процесс и транзакционное локальное/серверное хранилище, не микросервисы. CLI прежде UI; API — тонкая read-модель для будущего UI. Не добавлять Redis, брокер, отдельный поисковик и web frontend без измеренной необходимости. Рассмотреть SQLite + частные файлы для строго одного процесса и PostgreSQL + частное blob-хранилище для хоста/нескольких workers; итог после W01/W06. Для больших документов хранить байты вне SQL, SQL — метаданные и хеши. Очередь в той же БД обеспечивает атомарность; расписание отдельно от очереди. Default stack содержит зарубежные SaaS — география/ПД не разрешают выбирать их автоматически.

## Реестр: сущности не смешивать
- `operators(id, name, legal_name?, canonical_url, deleted_at)` — юридический/организационный оператор, не сайт и не закупка.
- `sources(id, operator_id?, kind, parent_source_id?, name, canonical_url, search_url?, adapter_key?, enabled, deleted_at)`. kind: EIS, ETP, SECTION, CORPORATE_PORTAL, AGGREGATOR. Для секции обязателен parent; агрегатор не становится оператором исходной ЭТП. Stable IDs — строки, не номера строки CSV; поддержать W01 crosswalk, не переименовывать идентификаторы молча.
- `source_access_checks(id, source_id, surface, status, checked_at, method, tested_url, observation, http_status?, error_code?, evidence_id, permitted_access_method?, terms_url?, terms_checked_at?, price_text?, price_checked_at?)`. surface: list/card/documents/results; status строго R03. Отдельная запись для каждой поверхности и проверки. История immutable, текущее состояние вычисляется по последней релевантной проверке. HTTP200 с главной не VERIFIED_PUBLIC карточки. Блокировка среды ≠ PAID_REQUIRED. Отсутствие цены не нулевая цена.
- `source_capabilities(source_id, adapter_version, capability, support, verified_at?, evidence_id?)`: incremental cursor, changed_since, deletion markers, documents, results — support VERIFIED/UNVERIFIED/UNSUPPORTED. Не предполагать API, FTP, архив или лицензию из наличия сайта. CAPTCHA/auth → остановить затронутый путь, внести разрешённый доступ в реестр, не обходить.

## Таблицы данных (логическая схема, не готовая миграция)
Общие правила: ID UUID/opaque string; timestamps UTC с сохранением исходной timezone; mutable business rows имеют created_at/updated_at/deleted_at, история immutable. Soft delete не делает закупку отменённой и не удаляет evidence. Правовой purge — отдельная контролируемая политика сроков хранения, не бесконечное хранение по умолчанию. FK RESTRICT для исторических evidence. Деньги PostgreSQL numeric(38,0) minor units либо SQLite TEXT с canonical-digit CHECK (0..10^38−1) + currency + scale, в JSON decimal-string minor units (без JS precision loss); проценты decimal-string. Никакого float.

| Таблица | Основные поля и назначение | Ключи/индексы |
|---|---|---|
| source_items | source_id, external_id, source_lot_key, procedure_id?, lot_id?, canonical_url, first/last_seen, current_snapshot_id | UNIQUE(source_id,external_id,source_lot_key); explicit `__procedure__` sentinel только в SQL, не выдуманный лот |
| procedures | id, title, regime, procedure_type, status, customer_party_id?, eis_number?, deleted_at | index eis_number (не глобально unique без проверки namespace/режима), status |
| procedure_identifiers | procedure_id, namespace, value, evidence_id, verified | UNIQUE(namespace,value,procedure_id); collision → review, не merge |
| lots | id, procedure_id, external_lot_number?, lot_identity_status, title, deleted_at | UNIQUE(procedure_id,external_lot_number) только для ненулевых verified ключей; неизвестный лот не `1` |
| identity_links | left_item_id, right_item_id, canonical_procedure_id?, canonical_lot_id?, status CONFIRMED/CANDIDATE/REJECTED, rule_version, evidence_ids, reviewer? | unique ordered pair + rule_version; audit merge/split |
| parties | id, published_name, inn?, kpp?, role_hints, deleted_at | index inn,kpp; ИНН ИП может относиться к ПД, не собирать контакты без нужды |
| snapshots | id, source_item_id, observed_at, source_updated_at?, raw_blob_key, raw_sha256, normalized_sha256, parser_version, payload, completeness | UNIQUE(item_id,raw_sha256,parser_version); index item_id,observed_at |
| lot_versions | id, lot_id, source_snapshot_id, version_label?, effective_at?, observed_at, completeness | index lot_id,observed_at; conflicting sources не last-write-wins |
| documents | id, source_id, external_document_id?, procedure_id, lot_id?, kind, original_url | index procedure_id,lot_id; URL не ключ версии |
| document_versions | id, document_id, source_snapshot_id, lot_version_id?, sha256?, storage_key?, fetched_at?, source_version?, status, media_type?, bytes?, text_hash?, extractor_version?, supersedes_id? | UNIQUE(document_id,sha256) если hash известен; index status; bytes fetch status AVAILABLE/MISSING/BLOCKED/ERROR |
| evidence | id, snapshot_id, document_version_id?, url, quote, locator(page/section/paragraph/offset), observed_at, method | index snapshot_id,document_version_id; FK на точную версию; HTML также нужен snapshot hash |
| facts | id, entity_type/id, lot_version_id?, field_path, typed_value, evidence_id, extractor_version, state | index entity,field_path,lot_version; существенный факт без evidence → unconfirmed |
| payment_assessments | id, lot_id, lot_version_id, rules_version, advance_json, settlement_json, securities_json, treasury_json, decision, reasons, input_evidence_hash, assessed_at | UNIQUE(lot_version_id,rules_version,input_evidence_hash); index decision |
| lot_items / deliveries | lot_id, lot_version_id, item_name, okpd2?, quantity decimal-string, unit, grade/fraction?, location?, schedule?, evidence_id | index okpd2,lot_id; нельзя складывать кг и т без явной конверсии |
| qualifications | lot_version_id, topic_match, operational_status FEASIBLE_CONFIRMED/INFEASIBLE_CONFIRMED/UNKNOWN/NOT_APPLICABLE, requirements_json, taxonomy_version, evidence_ids | index topic_match,operational_status; payment PASS не operational FEASIBLE_CONFIRMED и не FINANCIAL_FIT PASS |
| outcomes | id, lot_version_id, protocol_document_version_id, applications_submitted/admitted/rejected?, distinct_companies?, winner_party_id?, contract_id?, execution_status?, evidence_ids | разные nullable counts + completeness; неизвестный участник не реконструируется |
| changes | id, entity_id, previous_snapshot_id, current_snapshot_id, changed_paths, materiality, detected_at | UNIQUE(entity_id,previous_snapshot_id,current_snapshot_id); index detected_at |
| collection_runs / run_sources | run id, planned_sources, scheduled_for, started/ended, status; source_id, per_surface_status, counts, last_success_at, coverage_json, errors | UNIQUE(run_id,source_id); index source_id,started_at; полнота отдельно от successes |
| checkpoints | source_id, stream, query_fingerprint, adapter_version, committed_watermark, page_cursor?, committed_at, revision | composite PK; optimistic CAS revision |
| jobs | key, source_id, stream, payload, state, attempts, next_attempt_at, lease_until, fencing_token, error_code | UNIQUE(key); index state,next_attempt_at; lease_until |
| report_outbox | report_id, run_id, channel, payload_hash, status, attempts, receipt?, sent_at? | UNIQUE(run_id,channel,payload_hash); index status,next_attempt_at |

В MVP таблицы facts/qualifications/items допускают JSON-колонки с теми же invariant checks; не нужно сразу десятки generalized EAV таблиц. Важны FK/версии/evidence и атомарность. Адреса/регионы/ОКПД2 допускают множественность. Цена лота не автоматически цена процедуры, диапазоны и НДС не вычислять из неизвестного.

## Identity, cross-source и лоты
1. Source identity: source_id + external_id + настоящий lot key. external ID строкой (ведущие нули сохраняются). Карточка процедуры без лотов остаётся procedure-level, а не лотом №1.
2. Canonical identity: подтверждённый номер извещения в namespace (например regime + вид номера) и подтверждённый номер лота. Отличать номер извещения от номера контракта/плана. Явная ссылка «исходная процедура» с evidence — второй сильный сигнал. Разные лоты никогда не merge по общему извещению.
3. ИНН+предмет+сумма+дата дают CANDIDATE, не auto merge; одинаковые закупки могут публиковаться заново. Отмена и повторная публикация — связи predecessor/reissue, не стирание истории.
4. Подтверждённые зеркала объединяются в один canonical lot, source_items/снимки/evidence сохраняются. Новое противоречие не затирается «более свежим» агрегатором; authority по полю/документу после W01/W02, иначе conflict/NEEDS_REVIEW. При недоступном источнике последнее известное значение помечается stale, не выдаётся за новую проверку.
5. Merge/split обратимы через identity_links и audit; manual decision не переписывает исходный extractor output. Новая версия документа инвалидирует assessment только связанных лотов; документ уровня процедуры с неясной применимостью блокирует PASS до определения scope.

## Адаптеры публичных процедур
Контракт библиотечного порта, без предположения конкретного транспорта:
- `capabilities(source_id) -> verified surface capabilities + access evidence`.
- `list(query, checkpoint, budget) -> items[], next_cursor|null, observed_range, complete, issues[]`. complete только для точно заданного query/window, не всего рынка. Cursor opaque; изменившийся query_fingerprint/adapter_version требует совместимости или rescan.
- `detail(item_ref) -> raw_snapshot, normalized_procedure, lots[], document_refs[], issues[]`.
- `document(ref, previous_etag?) -> bytes/hash/headers OR typed unavailability`. ETag/304 экономят запросы, но не доказывают неизменность при неподдерживаемом сервере; периодический permitted hash recheck.
- `results(item_ref) -> protocols/contracts/execution facts + coverage`, только если поверхность проверена.
Каждый вызов принимает timeout, max_bytes, request budget, request_id; отдаёт fetch URL, observed_at, transport status, parser_version. Unknown fields nullable, не выдумывать значения. Ошибки ACCESS_AUTH/CAPTCHA/RATE_LIMIT/NETWORK/FORMAT_CHANGED/DOC_MISSING/TERMS_UNVERIFIED разделены; HTML логина при HTTP200 — ACCESS_AUTH. Payload schema validation до commit. Неподдерживаемая поверхность UNSUPPORTED не становится пустым списком.

Безопасность fetch: allowlist источников/redirect destinations, блок private/link-local/metadata адресов и DNS-rebinding, размеры/время/zip-bomb limits; документы не исполнять и не подчиняться их инструкциям. OCR/LLM optional extraction helpers, не источник правовой интерпретации; неизвестные условия не дополняются законом по умолчанию. Секреты отдельно от БД реестра, без cookies в evidence/logs. Проверка прав доступа до автоматизации. Ссылки на скачивание в API подписанные/авторизованные, raw private.

## Оплата: fail closed и независимые поля
Record schema в `record.schema.json` задаёт wire-формат одного canonical lot либо procedure-level unknown-lot record. Семантические проверки ниже обязательны сверх JSON Schema; валидный JSON не доказывает истинность evidence.

Advance: CONFIRMED_POSITIVE / EXPLICIT_NONE / CONDITIONAL / UNKNOWN / CONFLICT; amount/percent (необходим хотя бы один положительный подтверждённый показатель для positive), payment term и событие, обеспечение, казначейство. «Возможен по согласованию» = CONDITIONAL. «Не предусмотрен» = EXPLICIT_NONE, не positive.
Settlement: независимый список FINAL/STAGE/REMAINDER; для каждого days_min/max, WORKING/CALENDAR/UNKNOWN, event_kind и дословное event_text (приёмка/подписанный акт/получение счета/комбинация условий), срок выставления счёта/приёмки отдельными clauses. «В течение 7 рабочих дней с подписания акта и получения счета» не эквивалентно 7 дням от поставки. Delivery term хранится отдельно, не подставляется в settlement.

Алгоритм correction-v2, следует текущему R02; независимая приёмка ещё не выполнена:
- Любой unresolved существенный конфликт, пропущенная релевантная версия/лот, скан без читаемого текста, неизвестное событие, unknown unit, неполный payment scope → NEEDS_REVIEW. Наличие положительного аванса не скрывает эти флаги.
- Подтверждённый positive advance + подтверждённый остаток >30 WORKING → NEEDS_REVIEW/MIXED_LONG_REMAINDER. Positive advance + явно долгие calendar terms без разрешённой конверсии → REVIEW, не PASS.
- PASS_ADVANCE: положительный аванс, scope/version/evidence проверены, оставшиеся платежи разрешены/известны, нет смешанного длинного или неопределённого остатка. Для полного 100% аванса отсутствие остатка должно быть явным NONE_CONFIRMED.
- PASS_POSTPAY: независимо подтверждённый полный актуальный график всех постоплат ≤30 рабочих дней, события/условия/evidence проверены, нет существенного конфликта. advance UNKNOWN или CONDITIONAL сами по себе не блокируют эту ветвь. schedule_confirmation=INDEPENDENT_COMPLETE не заменяет проверку bytes/scope. Буквальный OR, не требование EXPLICIT_NONE.
- FAIL: полный непротиворечивый график, EXPLICIT_NONE advance, подтверждённая постоплата >30 WORKING. FAIL относится только к payment-policy, не окончательное решение об участии.
- Остальное NEEDS_REVIEW. Ручное решение отдельно `review_override` с автором/временем/причиной и evidence; не превращает parser decision в PASS.
Calendar → working только при известных anchor date, правилах включения дня/переносов, известном регионе и версии официального календаря с evidence; хранить original units + derived result/calendar_version, не мутировать source quote. По умолчанию calendar terms остаются REVIEW. Срок исполнения выводится отдельно, общий 30-дневный предел исполнения пока не задан.

## Scheduler, watermark, backoff и cache
Один ежедневный trigger с выбранной timezone; время/хост unknown. catch-up после простоя: идемпотентный run на scheduled_for, не ложная гарантия непрерывности Mac. Job keys включают source, stream, query hash, window и page/cursor; source-specific concurrency/rate quotas сначала conservative, числа из W01, не фантазировать SLA.

Транзакция страницы: сохранить snapshots + facts + documents refs + durable child jobs + changes + checkpoint CAS одной транзакцией. Fencing token отсекает просроченного worker. Commit watermark только для полностью durable обработанного диапазона/страницы. Cursor pagination resume не равен completed window watermark; broken page не продвигает completed-window границу. Незагруженные документы допустимы лишь с durable pending jobs и явной неполнотой; document checkpoint/assessment не successful. Crash до commit → replay; после commit до ack → идемпотентный replay. Неполная пагинация не COMPLETE_EMPTY. При нестабильной сортировке — overlap window + дедуп + periodic reconciliation; величина overlap и период unknown до наблюдений. Если changed_since нет, bounded permitted rescan; отсутствие записи не удаление/отмена без явного source evidence.

Retry only transient NETWORK/5xx/429: capped exponential backoff + jitter, Retry-After как нижняя граница, budgets на источник/run и circuit breaker. AUTH/CAPTCHA/TERMS — blocked до разрешённого доступа, FORMAT_CHANGED → quarantine/parser review; не бесконечные retries. Manual retry тот же idempotency identity. Не приводить пустую выдачу к NETWORK. Report outbox атомарен с final run/report snapshot; доставку повторять с receipt, ровно-один-раз не обещать при отсутствии idempotency канала.

Cache MVP: fetch ETag/Last-Modified и content-addressed bytes, плюс read-model в SQL; TTL не делает старую карточку свежей. Ключ parsed cache = document sha + extractor version; payment cache = applicable lot/document version set + rules version + calendar version; taxonomy cache также versioned. Никакой кеш не пересекает границы будущего auth. Redis/BullMQ только после измерения, не prerequisite daily batch.

## Отчёт частичной недоступности
Каждый отчёт фиксирует planned_sources (замороженный набор enabled), checked/complete/partial/blocked/not_attempted; суммы сходятся, denominator не уменьшается при ошибке. По источнику и поверхности: attempted_at, last_success_at, source_updated_at если известен, freshness, query/window, pages_expected nullable/pages_done, items_seen/new/changed, docs_available/pending/blocked, results coverage, retry_at, typed errors. Отдельно coverage относительно configured registry и unknown market coverage.

Статусы источника: COMPLETE_NONEMPTY, COMPLETE_EMPTY, PARTIAL, BLOCKED, FAILED, NOT_ATTEMPTED. EMPTY только complete validated list window. Статус run SUCCESS только все planned источники завершили требуемые поверхности; иначе PARTIAL если есть пригодные результаты, FAILED если их нет (и blockers отдельно). Опциональные поверхности не required, но их incompleteness видна. Найдено 0 + 1 blocked ≠ «ничего подходящего нет». Last-known matching lots можно показать отдельной секцией stale, не как сегодняшние. Недоступность документов → payment REVIEW; результаты доступны частично → counts nullable и denominator с пропусками. No market-wide completeness claim.

## Auth, правовой выход и решение перед production
CLI локальный private path/OS permissions. Будущий API закрытый; authentication — отдельный identity/session boundary, authorization — отдельные разрешения read/review/operate, даже при одном владельце. OrganizationId и SaaS/billing отсутствуют. Session revocation и запрет cache/raw downloads без auth; hosted login/provider unknown. Домен unknown, не регистрировать.

Обязательная ранняя legal review (rkn-compliance у координатора) ДО production и передачи реальных документов во внешние OCR/LLM. Матрица неизвестного: оператор ПД/контакт/основание обработки/уведомления РКН — unknown; хост, БД и их страны — unknown; backup geography/encryption/retention/restore responsibilities — unknown; домен и вход — unknown; внешние OCR/LLM/логи/доставка и трансграничные передачи — unknown. Кандидат минимизации: только опубликованные заказчик/ИНН, предмет, адрес исполнения, публичные участники/победитель при необходимости; ФИО/контакты в документах и ИП могут быть ПД, публичность не снимает проверки оснований. Не собирать account passwords, паспорта/КЭП. Документы хранить приватно, не отправлять в зарубежные SaaS автоматически; policy удаления/бэкапов отдельно от soft delete. Отчёт не заключение о правовом соответствии.

## Прямой сбор против официальной/лицензированной выгрузки
| Критерий | Прямые разрешённые ЕИС/ЭТП | Официальная или лицензированная выгрузка агрегатора |
|---|---|---|
| Что известно сейчас | ТЗ требует публичные list/card/docs/results по отдельности; доступность определяется W01 | Конкретный поставщик, API, тариф, покрытие, право экспорта и документов не подтверждены |
| Возможная польза (гипотеза) | Плотная source provenance и первичные версии без посредника | Меньше адаптеров/нормализации при подтверждённом стабильном contract/export |
| Риски | Разные секции, меняющиеся страницы, квоты, блокировки, неполные публичные результаты | Лицензия/цена/lock-in, задержка и пропуски, отсутствие bytes/docs/history/lot IDs |
| Обязательная проверка | Terms, поверхности, стабильные ID, разрешённые запросы, реальные карточки и version changes | Договорные права на автоматизацию/хранение/экспорт/evidence, sample export, ID/лоты/даты/timezone, docs bytes/версии/quotes, результаты/история/удаления, quotas/deltas, freshness, прекращение договора |
| Проверка эквивалентности | Reference sample с actual source docs, без заявления полного рынка | Та же выборка, field-by-field reconciliation и denominators missing; экспорт не считается полной копией рынка |
| Архитектурное влияние | Несколько adapters, общий record schema | Ещё один adapter + origin links; не новый canonical namespace для каждого зеркала |

Не утверждать существование выгрузки/офиц.API у конкретного источника без evidence. Public UI подписки ≠ разрешение bulk download или доступ ко всем закрытым процедурам. Альтернатива: если коммерческий разрешённый экспорт проходит sample/evidence/legal/cost gate, пилот на нём с выборочной проверкой первичных документов; иначе небольшой прямой публичный пилот. Hybrid возможен после проверки прав и дедупа. Не покупать/регистрировать на этом этапе. W06 сравнивает стоимость поддержки, полноту документов и stop conditions, не просто число источников.

## Дерево будущего проекта (не создано)
```text
projects/tender-radar/
  contracts/record.schema.json, source-access.schema.json, report.schema.json
  adapters/ports, eis, etp_sections, licensed_export  # только фактически подтверждённые
  core/identity, facts, payment, taxonomy, changes
  storage/migrations, blobs, repositories
  jobs/collector, documents, scheduler, leases, outbox
  interfaces/cli, api_v1
  tests/fixtures_synthetic, source_snapshots_permitted, scenarios
  docs/adr, legal-checklist, runbook
```
Wire contracts language-neutral; implementation language/runtime, ORM и UI после challenger. Названия adapters в дереве — логические места, не реализованные/проверенные интеграции.

## Зависимости и незакрытые решения
- W01 → stable source/section IDs, оператор/parent crosswalk, access per surface, terms, sample cards/docs/results, rate limits. Без этого adapters только interfaces, не verified collectors.
- W02 → реальные payment counterexamples, правильные event scopes, документы одной версии/лота, календарь/нормативные основания, protocols/count semantics. Policy выше следует R02; правовая применимость evidence требует проверки.
- W03 → versioned taxonomy, exclusions, quantities/grades, geography/operational fields. Нельзя автоматом рекомендовать участие по topic/payment.
- W05 ← схема/инварианты/API/scenarios из W04; W05 задаёт этапы, тестовые данные и критерии A4/A5.
- W06 → challenge минимальности, право/стоимость доступа, direct/export/hybrid, выбор stack/hosting только после review. Этот документ prepared, не accepted.
- Координатор/владелец → регион, объёмы, капитал/НДС/логистика, mixed advance policy и смысл 30 дней, хранение/host/time/channel, разрешённый бюджет/доступы; legal reviewer до production.

Unknown: фактическая нагрузка/размер документов, доступные API/экспорты/лимиты, календарь, seed samples, source authority rules, глубина истории/результатов, официальные цены/лицензии, SLA/freshness threshold, география данных и бэкапов, правомерность персональных полей и внешнего OCR/LLM. Нет оснований обещать охват всех площадок, production SLA и вероятность победы.

## Контракты correction-v2 (нормативная дельта)
Record 2.0 — breaking candidate. Qualification DTO единый с W03; labels + label_scopes LOT/ITEM, mixed_lot/manual_review, requirements с отдельными requirement/capability evidence и applicability/review_owner. NOT_APPLICABLE не UNKNOWN. Typed attributes сохраняют physical_area, passes, workload раздельно, provenance и derivation; quantity не перегружается. Все 44 исходных synthetic expected переведены в records.synthetic.json через явный crosswalk по каждому полю и обратимы. Это oracle, не результат классификатора.

Три независимые оси в карточке/отчёте: payment.decision (PAYMENT_MATCH), financial_fit.status (FINANCIAL_FIT), qualification.operational_status (OPERATIONAL_FIT); topic отдельно. Таблица financial_assessments: assessment_id/version, lot_version_id, actor/time, assumptions_version, events, capital/cost/margin/peak, limits, evidence. Ручной ввод достаточен; расчётный движок не требуется. Unknown capital/cost/limits → NEEDS_REVIEW, лот остаётся в inventory. PASS требует подтверждённых сметы/лимитов/графика и ручного основания; аванс не прибыль. DEPOSIT блокирует ликвидность до RELEASE; GUARANTEE_FEE расход, GUARANTEE_NOMINAL не расход и не депозит. Не складывать номинал с расходами. Период cash gap начинается с первых расходов, в том числе до поставки. Статусы не дают права участия и не заменяют auth.

outcomes хранит prices.initial/award/contract раздельно (amount/currency/scale, VAT, basis, scope/volume, version/date, state REPORTED/VERIFIED/UNKNOWN/CONFLICT, evidence). budget не перезаписывается ценой договора. Сравнение требует подтверждения общей валюты/scale/VAT/базы/объёма/лота и применимых версий. Снижение=(initial−contract)/initial×100 в Decimal/rational, без float; нулевая/неизвестная/несопоставимая база или REPORTED → NA. Отрицательное снижение допустимо, точность/округление отчёта явно. C07 без оригинала — REPORTED/NA, не статистика.

Money canonical string 0..99999999999999999999999999999999999999, numeric(38,0) или TEXT с тем же bound; overflow отклонить до commit. External IDs — непрозрачные строки, leading zero не трогать. Percent canonical: 00/00.0 недопустимы; raw_percent_token сохраняет исходный токен отдельно. Для CONFIRMED_POSITIVE хотя бы один действительно >0 amount/percent, null не zero.

Runtime validation profile: offline_contract_v2; explicit registered stdlib date-time (real calendar, timezone, seconds 00–59; leap seconds not supported), date and absolute URI (HTTP(S) with host or URN; no whitespace/bad percent escapes). URI validation не fetch/SSRF/legal permission. Schema не проверяет истинность ссылок, сопоставимость или арифметику. Semantic validator S1–S9 требуется в W05 before durable/current assessment; staging raw unverified отдельно.
