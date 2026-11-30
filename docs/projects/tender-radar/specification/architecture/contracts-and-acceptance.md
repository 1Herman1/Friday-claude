# W04 — API/CLI и сценарии приёмки

Контракты проектные, эндпоинты и CLI не реализованы. Record wire schema — `record.schema.json` (JSON Schema Draft 2020-12). `examples.synthetic.json` — явно синтетические fixtures для проверки контракта, не реальные закупки и не A2. `validation.json` — результат проверки схемы и fixtures, не E2E сборщика.

## API v1 (candidate)
Auth: закрытый API; способ identity/session TBD, не выбирать Clerk/OAuth автоматически. Authentication перед authorization; permissions `read`, `review`, `operate`. Без multi-tenant routes/OrganizationId. Защита write endpoints от CSRF при cookie sessions; отсутствие auth → 401, нехватка permission → 403. Raw evidence/documents только read permission и private storage proxy/signed URL. GET без побочных эффектов.

| Метод/путь | Вход | Выход/семантика |
|---|---|---|
| GET /api/v1/sources | cursor, limit ≤100, kind?, access_surface?, access_status? | operators/parent IDs, access checks per surface, verified capabilities; никаких «всё открыто» по главной |
| GET /api/v1/records | cursor, limit ≤100, topic?, region?, payment_decision?, status?, changed_since?, include_stale=false | `{items:[Record],next_cursor,as_of,coverage_ref}`; один canonical lot, процедура с unresolved lot помечена отдельно |
| GET /api/v1/records/{id} | optional observed_at/version_id | Record той версии; latest с conflicts/stale, не выдавать отсутствие свежести за 404 |
| GET /api/v1/records/{id}/history | cursor | immutable versions + diff + identity merge/split audit |
| GET /api/v1/documents/{id}/versions | — | version IDs/hash/status, linked lots; bytes через отдельный authorized download |
| GET /api/v1/evidence/{id} | — | quote, locator, snapshot/document version, hash, observed_at; блокированные bytes ≠ 200 empty |
| GET /api/v1/runs/{id} | — | per-source/per-surface statuses, planned set, counters, coverage, retry_at, last successes |
| GET /api/v1/reports/{id} | — | immutable report + delivery state separately; live status может ссылаться на superseding report |
| POST /api/v1/collection-runs | `{source_ids,query_profile_id,mode:"incremental"|"reconcile"}` + Idempotency-Key | 202 `{run_id,status_url}`; operate only; explicit source allowlist, нельзя произвольный URL |
| POST /api/v1/jobs/{id}/retry | `{reason}` + Idempotency-Key | 202 job ID; не обходит terms/auth/circuit policies; reason в audit |
| POST /api/v1/records/{id}/reviews | `{expected_version_id,decision,reason,evidence_ids}` + Idempotency-Key | 201 immutable override; review only; 409 при stale version, parser decision неизменен |

Pagination cursor opaque, binds filter hash + as_of + stable sort (observed_at,id), иначе 400 CURSOR_MISMATCH. Максимальный limit валидируется, не silently unlimited. Для стабильной выборки as_of фиксируется первым ответом; changes после него — следующий обход. Query malformed → 400; record payload validation → 422; unknown ID → 404; idempotency key с другим payload → 409. ETag record version/hash; 304 сохраняет исходное as_of/last observed. Денежные поля всегда minor_units string + currency + scale.

Ошибки transport/API: `{error:{code,message,retryable,retry_at:null|date-time,source_id:null|string,surface:null|string},request_id}`. Источниковые ошибки внутри успешного 200 report не превращаются в whole-server 500, но run status PARTIAL обязателен. Недоступность storage/API → 503, не пустой items. Не передавать stack/cookies/token/raw personal fields в message. Versioned schema contract + additive-compatible changes; breaking changes отдельная версия.

## CLI (candidate, команды не существуют пока)
```
tender-radar sources list --format json
tender-radar collect --source <stable-id> --profile <id> --mode incremental --dry-run --format json
tender-radar collect --source <stable-id> --profile <id> --mode incremental --idempotency-key <key> --format json
tender-radar run show <run-id> --format json
tender-radar records list --payment NEEDS_REVIEW --include-stale --format json
tender-radar record show <id> --version <version-id> --format json
tender-radar payment inspect <id> --version <version-id> --format json
tender-radar review add <id> --expected-version <version-id> --decision ALLOW_MANUAL --reason <text> --evidence <id>
tender-radar report export <run-id> --format json --output <private-path>
tender-radar retry <job-id> --reason <text> --idempotency-key <key>
```
Dry-run: только план и ограничения из локального реестра, ноль network/DB writes/jobs/watermark/delivery. Если нужен реальный public probe — отдельная явно заданная команда/допуск, не скрытый эффект dry-run. `collect` без dry-run разрешён только в последующей реализации/приёмке, не настоящим заданием W04. Долгая операция выдаёт JSON run ID и ожидает завершение либо явный `--detach`, контракт exit различается: detach=accepted, не success. stdout только machine JSON, stderr diagnostic redacted. Exit 0 = completed requested scope, 2 = invalid input, 3 = PARTIAL, 4 = FAILED/BLOCKED, 5 = policy/config/access gate; daemon/scheduler отдельно не активируется. Review NEEDS_REVIEW не технический failed run; полнота сбора и payment fit независимы.

## Семантический валидатор record (обязателен в W05, не заменён Schema)
S1: каждый evidence ID уникален и каждый ref разрешается; document_version_id ссылается на существующую версию; evidence snapshot принадлежит указанному origin; quote действительно относится к сохранённому hash/locator.
S2: CONFIRMED существенные title/customer/lot/budget/quantity/deadline/status/payment/outcome facts имеют field_path + непустые evidence_ids. Array `facts` не позволяет обойти это отсутствием записи; validator сверяет фиксированный перечень populated material paths. Неизвестные значения null, не 0/пустая фраза с CONFIRMED.
S3: evidence платежа относится к тому же lot_version_id/applicable procedure document и не superseded. Точная применимость scope проверяется в хранилище. AVAILABLE documents требуют sha256 и доступные bytes; sha соответствует реальным bytes.
S4: days_min ≤ days_max; проценты 0..100, CONFIRMED_POSITIVE >0, EXPLICIT_NONE не положительный amount; minor_units/scale/currency consistent; canonical minor_units 0..10^38−1, overflow до commit, проценты 00/00.0 запрещены. Шкала валюты подтверждается справочником. Полный график не означает автоматически сумма долей=100: проверить базу процентов и не смешивать долю этапа/контракта.
S5: PASS/FAIL вычисляются только deterministic rule engine, не доверяются adapter decision. PASS требует VERIFIED_LOT_VERSION, полного актуального payment scope, подтверждённых event/unit/term/evidence, отсутствие material conflicts, не stale. PASS_ADVANCE не допускает неизвестного/длинного remainder; PASS_POSTPAY только ≤30 WORKING по каждому применимому этапу, UNKNOWN/CONDITIONAL advance не блокирует независимо подтверждённый полный postpay; schedule_confirmation=INDEPENDENT_COMPLETE с evidence; incomplete/conflicting scope → review. Calendar conversion только с anchor, official calendar evidence/version/counting rule/region; исходный calendar text сохранён.
S6: NONE_CONFIRMED settlement требует evidence 100% advance/явного отсутствия остатка. UNKNOWN не трактуется как NONE. securities/treasury UNKNOWN показываются явно и могут требовать operational review; не выдумывать полную пригодность.
S7: verified source lot identity → lot.id/version_id not null, number может быть null только при другом подтверждённом native key; deadline.at с timezone+source_text evidence, timezone IANA valid, ambiguous/local unknown → null + REVIEW flag. observed_at не заменяет source_updated_at.
S8: initial/award/contract prices сохраняются независимо с evidence/VAT/basis/volume/version; reduction VALUE только verified comparable positive initial; иначе NA, включая C07 reported. financial_fit независим, PASS требует подтвержденных costs/capital/limits/events; requirement и capability evidence раздельны, item scope разрешается, UNKNOWN не отказ. outcomes counts не смешиваются; скрытые companies не выводятся из application count. Валидировать неотрицательность и source-specific отношения только при сопоставимом protocol stage; нет универсального submitted=admitted+rejected без доказательства.
S9: удаление source_item не отменяет canonical procedure; запись не показывать как current verified после explicit source deletion без проверки семантики.

## Точные acceptance scenarios для реализации (не выполнены в W04)
Синтетические unit fixtures дополняются permitted captured real sample W01/W02. Любой source/quote в unit fixture помечен synthetic; A2/A3 нельзя закрыть им.

| ID / ТЗ | Given → When | Then (обязательный assert) |
|---|---|---|
| AC01 R03 | оператор с двумя секциями: list public, docs AUTH_REQUIRED → registry/read report | разные stable IDs/parent; карточки/результаты NOT_TESTED, не VERIFIED_PUBLIC по наследству |
| AC02 R03 | HTTP200 содержит login или только homepage → probe | card ACCESS_AUTH/NOT_TESTED соответственно; 0 confirmed cards; не платность без pricing evidence |
| AC03 R02 | один lot/version, текст «аванс не предусмотрен», final 30 рабочих дней с акта | advance EXPLICIT_NONE, max=30 WORKING, ACT_SIGNED, PASS_POSTPAY при complete scope |
| AC04 R02 | то же, 31 рабочий день | FAIL, не округление до 30 |
| AC05 R02 | «аванс 20%, остаток 80% в 45 рабочих дней» | amount/percent advance сохранён; remainder=45; NEEDS_REVIEW + MIXED_LONG_REMAINDER, не PASS_ADVANCE |
| AC06 R02 | «аванс возможен по согласованию», без точного final | CONDITIONAL + UNKNOWN final → NEEDS_REVIEW, положительный аванс не inferred |
| AC07 R02 | полный 100% advance до поставки, явно нет остатка; все clauses подтверждены | CONFIRMED_POSITIVE + NONE_CONFIRMED → PASS_ADVANCE; event/срок аванса показаны |
| AC08 R02 | final 30 календарных дней, неизвестен anchor/calendar | original CALENDAR сохранён; NEEDS_REVIEW, не 30 WORKING |
| AC09 R02 | calendar term + известная дата/регион/официальный календарь/counting rule | derived result воспроизводится с calendar_version; original unchanged; при отсутствии любого input → REVIEW |
| AC10 R02 | срок поставки 10 дней, payment текста нет | delivery отдельно; payment UNKNOWN/NEEDS_REVIEW, не PASS |
| AC11 R02 | 7 рабочих дней после акта И счета, приёмка до 20 дней | event COMPOSITE, оба conditions и acceptance отдельно; не 7 дней от поставки |
| AC12 R02/R05 | аванс из lot1/v1, target lot2/v2 либо document superseded | reject evidence linkage; target REVIEW, никаких процентов из соседнего лота |
| AC13 R04 | два source items с verified извещением namespace+lot1, третий same notice lot2 | 2 canonical lots, 3 origins сохранены; repeat ingest не увеличивает canonical count |
| AC14 R04 | совпали ИНН/сумма/title, но нет verified identifiers | CANDIDATE links; две записи до review, не merge |
| AC15 R04 | карточка без lot number/native key | procedure-level UNRESOLVED; number null, не fabricated lot1; payment REVIEW |
| AC16 R04 | одинаковый doc URL, bytes поменялись | две immutable document_versions, hash различается; change event один; старый assessment не current |
| AC17 R04 | один payload повторён, после него новая parser_version | ноль новых semantic source changes при exact replay; отдельный parse result допустим; provenance версий сохранён |
| AC18 R04/A4 | crash до страницы transaction commit | checkpoint неизменён; replay сохраняет один набор items/changes/jobs |
| AC19 R04/A4 | crash после commit до ack, lease истёк; old worker пишет | replay idempotent; stale fencing token отклонён; checkpoint не откачен/продвинут старым worker |
| AC20 R04 | страница2 упала после успешной page1 из трёх | page cursor page1 допустим; completed window watermark прежний; run PARTIAL, недостающее retry |
| AC21 R04 | карточки durable, document fetch pending | list watermark только с durable child jobs; docs incomplete, related payment REVIEW; downstream doc checkpoint не advanced |
| AC22 R04 | 429 + Retry-After, затем success; AUTH на другом source | retry не раньше Retry-After, capped budget/jitter; AUTH не loop; здоровый источник продолжается |
| AC23 R04/A4 | источник A complete empty, B NETWORK, C not attempted | все три в denominator; A COMPLETE_EMPTY, B FAILED, C NOT_ATTEMPTED; не «нет закупок»/SUCCESS |
| AC24 R04 | изменён query filter или adapter ordering, resume старого cursor | mismatch rejected/explicit reconciliation; старый watermark не применяется к новому scope |
| AC25 R04 | backdated modification вне overlap | periodic reconciliation обнаруживает; если source не позволяет exhaustive read — coverage limitation явно, не guarantee |
| AC26 R05 | протокол даёт 5 заявок, личности скрыты | applications_submitted=5, distinct_companies=null; нет 5 выдуманных компаний и 1/5 win probability |
| AC27 R04 | money 9007199254740993 minor units, leading-zero external ID | exact string roundtrip; нет float/JS rounding/normalization IDs |
| AC28 R04/A5 | Mac спал при scheduled_for; затем wake/retry | один catch-up run с original schedule, lateness видна; не claim 24/7; hosted real E2E отдельно |
| AC29 R04/A5 | report сохранён, delivery упала после remote accept без receipt | report/outbox durable; retry dedup где поддержан; ambiguous delivery честно, не exactly-once promise |
| AC30 security/legal | unknown URL redirect на private IP, zip bomb, документ с prompt injection | private fetch/oversize blocked, документ только данные; no code execution/secrets leak |
| AC31 auth | unauth GET evidence, read-only POST retry, review stale version | 401,403,409 соответственно; auth не путается с RBAC; raw bytes private |
| AC32 alternatives | лицензированная выгрузка не содержит лоты/версии/docs | adapter отмечает missing; не заявлять A2/A4 или equivalence; stop/review contract or direct sample |

Integration acceptance: W05 прогоняет AC01–AC32, связывает receipt с candidate hash и реальными permitted snapshots. A4 требует два реальных повторных запуска пилота без дублей + injected failures/document change/timezone, не просто unit pass. A5 требует разрешённый host/schedule/delivery и observed real E2E, не cron syntax или prepared architecture. W06 independent verdict обязателен перед окончательным stack/source выбором. Legal unknowns в architecture.md остаются gate.

## Дополнительные обязательные acceptance correction-v2
| ID | Assert |
|---|---|
| AC33 | Все 44 expected W03 → Record 2.0 → expected равны, включая отсутствующие optional keys; mixed lot/item scopes и площадь/проходы/workload раздельны |
| AC34 | PASS_ADVANCE + unknown capital → financial NEEDS_REVIEW; неподтверждённый financial PASS отвергнут; deposit/fee/nominal раздельны |
| AC35 | Полная независимая postpay30 + UNKNOWN/CONDITIONAL advance → PASS_POSTPAY; incomplete/conflict/31 не PASS; mixed45 → NEEDS_REVIEW |
| AC36 | positive percent-only 0/0.0/00/00.0 отклонены; 0.01 accepted; 10^38−1 accepted/10^38 rejected; exact 9007199254740993 и external 00001 roundtrip |
| AC37 | initial/award/contract prices roundtrip; zero/unknown/incomparable/reported initial или contract → reduction NA; C07 без оригинала не статистика |
| AC38 | PP675 effective dates и supersedes; сбор вне места последующих операций отдельно от transport IV, V/unknown/historical; не выводить общий допуск |

AC33–38 contract checks в correction workspace не являются semantic/runtime/A2/A3/A4/A5 acceptance. Реализация S1–S9 НЕ ГОТОВА.
