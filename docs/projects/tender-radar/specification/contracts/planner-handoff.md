# W05 planner handoff — correction-v2, prepared / NOT ACCEPTED

Исходники W05 frozen; следующий worker корректирует свою новую копию, не этот candidate. Текущий wire Record 2.0 breaking; импортировать schema, prose, fixtures, qualification crosswalk как единый набор. Приёмку закрывает только родитель после независимого re-review.

## Окончательный нормативный набор для следующей коррекции
Здесь «окончательный» означает точный handoff этой ревизии, не принятый production contract. Все S1–S9 обязательны; schema PASS их не заменяет.

S1: каждый evidence ID уникален и каждый ref разрешается; document_version_id ссылается на существующую версию; evidence snapshot принадлежит указанному origin; quote действительно относится к сохранённому hash/locator.

S2: CONFIRMED существенные title/customer/lot/budget/quantity/deadline/status/payment/outcome facts имеют field_path + непустые evidence_ids. Array `facts` не позволяет обойти это отсутствием записи; validator сверяет фиксированный перечень populated material paths. Неизвестные значения null, не 0/пустая фраза с CONFIRMED.

S3: evidence платежа относится к тому же lot_version_id/applicable procedure document и не superseded. Точная применимость scope проверяется в хранилище. AVAILABLE documents требуют sha256 и доступные bytes; sha соответствует реальным bytes.

S4: days_min ≤ days_max; проценты 0..100, CONFIRMED_POSITIVE >0, EXPLICIT_NONE не положительный amount; minor_units/scale/currency consistent; canonical minor_units 0..10^38−1, overflow до commit, проценты 00/00.0 запрещены. Шкала валюты подтверждается справочником. Полный график не означает автоматически сумма долей=100: проверить базу процентов и не смешивать долю этапа/контракта.

S5: PASS/FAIL вычисляются только deterministic rule engine, не доверяются adapter decision. PASS требует VERIFIED_LOT_VERSION, полного актуального payment scope, подтверждённых event/unit/term/evidence, отсутствие material conflicts, не stale. PASS_ADVANCE не допускает неизвестного/длинного remainder; PASS_POSTPAY только ≤30 WORKING по каждому применимому этапу, UNKNOWN/CONDITIONAL advance не блокирует независимо подтверждённый полный postpay; schedule_confirmation=INDEPENDENT_COMPLETE с evidence; incomplete/conflicting scope → review. Calendar conversion только с anchor, official calendar evidence/version/counting rule/region; исходный calendar text сохранён.

S6: NONE_CONFIRMED settlement требует evidence 100% advance/явного отсутствия остатка. UNKNOWN не трактуется как NONE. securities/treasury UNKNOWN показываются явно и могут требовать operational review; не выдумывать полную пригодность.

S7: verified source lot identity → lot.id/version_id not null, number может быть null только при другом подтверждённом native key; deadline.at с timezone+source_text evidence, timezone IANA valid, ambiguous/local unknown → null + REVIEW flag. observed_at не заменяет source_updated_at.

S8: initial/award/contract prices сохраняются независимо с evidence/VAT/basis/volume/version; reduction VALUE только verified comparable positive initial; иначе NA, включая C07 reported. financial_fit независим, PASS требует подтвержденных costs/capital/limits/events; requirement и capability evidence раздельны, item scope разрешается, UNKNOWN не отказ. outcomes counts не смешиваются; скрытые companies не выводятся из application count. Валидировать неотрицательность и source-specific отношения только при сопоставимом protocol stage; нет универсального submitted=admitted+rejected без доказательства.

S9: удаление source_item не отменяет canonical procedure; запись не показывать как current verified после explicit source deletion без проверки семантики.

## AC01–AC38 (исходные AC01–32 сохранены; добавлены AC33–38)
| ID | Given/When либо обязательный assert | Then |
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
| AC33 | Все 44 expected W03 → Record 2.0 → expected равны, включая отсутствующие optional keys; mixed lot/item scopes и площадь/проходы/workload раздельны |
| AC34 | PASS_ADVANCE + unknown capital → financial NEEDS_REVIEW; неподтверждённый financial PASS отвергнут; deposit/fee/nominal раздельны |
| AC35 | Полная независимая postpay30 + UNKNOWN/CONDITIONAL advance → PASS_POSTPAY; incomplete/conflict/31 не PASS; mixed45 → NEEDS_REVIEW |
| AC36 | positive percent-only 0/0.0/00/00.0 отклонены; 0.01 accepted; 10^38−1 accepted/10^38 rejected; exact 9007199254740993 и external 00001 roundtrip |
| AC37 | initial/award/contract prices roundtrip; zero/unknown/incomparable/reported initial или contract → reduction NA; C07 без оригинала не статистика |
| AC38 | PP675 effective dates и supersedes; сбор вне места последующих операций отдельно от transport IV, V/unknown/historical; не выводить общий допуск |

## DTO boundary
- `qualification`: dto_version=2.0; topic_status MATCH/NO_MATCH/NEEDS_REVIEW/UNKNOWN; operational_status FEASIBLE_CONFIRMED/INFEASIBLE_CONFIRMED/UNKNOWN/NOT_APPLICABLE. decision отдельный ручной маршрут, не payment/finance. labels+label_scopes с ITEM/LOT; mixed_lot/manual_review; typed attributes; requirement_raw/applicability/requirement_evidence_ids отдельно от capability_fact/source/evidence_ids/status/review_owner. Все исходные 44 expected ключа-по-ключу через taxonomy/qualification-crosswalk.json. Legacy W04 REVIEW маппится в UNKNOWN с сохранением reason_codes; legacy enum не принимать в новом wire.
- `financial_fit`: PASS/FAIL/NEEDS_REVIEW, ручная immutable assessment_id/version/lot_version/actor/time/assumptions_version. Capital/cost/margin/peak/duration/security release/advance restrictions/owner limits/events/evidence. GUARANTEE_NOMINAL=NOMINAL_ONLY, GUARANTEE_FEE=OUTFLOW, DEPOSIT=LOCK/RELEASE. Не строить расчётную финансовую систему в исследовании. Unknown → review; payment PASS не финансовый PASS; лот не удаляется. Будущий S8 проверяет ограничения и полный график, schema только shape.
- `outcome.prices`: initial/award/contract независимы; amount+currency+scale+VAT+basis+scope/volume+version/effective_at+evidence+REPORTED/VERIFIED. Comparison связывает initial/contract версии; VALUE только после semantic comparability, positive initial; иначе NA. C07 secondary amounts сохранены как reported, original отсутствует, reduction NA. Budget никогда не подменяется контрактной ценой.
- `payment.schedule_confirmation`: INDEPENDENT_COMPLETE/INCOMPLETE/UNKNOWN/CONFLICT + evidence_ids. UNKNOWN/CONDITIONAL advance не блокирует полный независимо подтверждённый postpay≤30 WORKING. Conflict/incomplete и mixed-long блокируют PASS. Не переносить неопределённость аванса на независимо доказанный полный график.
- Money numeric(38,0) или SQLite canonical TEXT check, 0..10^38−1; minor_units decimal string, no float, overflow before commit. IDs непрозрачны, leading zeros сохраняются. Percent 00/00.0 не canonical; raw token отдельно.

## Назначения для W05 (предлагаемые stable task IDs; не runtime implementation)
| Task | Обязательства | Receipt при реализации |
|---|---|---|
| W05-CONTRACT-V2 | Record2 schema/profile + AC27,33–38 | exact candidate SHA + offline wire/roundtrip receipt |
| W05-SEMANTIC | S1–S9 целиком, before durable/current assessments; staging raw unverified отдельно | tests/semantic-negative.json + validator version + permitted snapshot hashes + errors by S-ID |
| W05-QUALIFICATION | AC33/38, S2/S3/S8; classifier и requirement-capability scope | actual classifier output vs oracle, no self-assigned PASS |
| W05-FINANCIAL-MANUAL | AC34, S1–4/S8; separate report column | manual assessment read/write/version/evidence and stale invalidation tests |
| W05-PRICE | AC26/37, S1–4/S8, R05 | comparable/NA negative corpus; original protocol receipts or BLOCKED |
| W05-PAYMENT | AC03–12/35–36, S1–6 | actual rule-engine truth table + source-linked oracle |
| W05-ACCESS | AC01–02/32 | per-surface permitted evidence |
| W05-STORAGE-IDENTITY | AC13–21/24–25/27, S1–4/S7/S9 | transaction/crash/replay/version/FK tests |
| W05-RUN-REPORT | AC22–23/28–29 | partial coverage + live schedule/delivery only when authorized |
| W05-SECURITY | AC30–31 | SSRF/document safety + authN/authZ/CSRF/private evidence tests separately |

## Mandatory semantic negative oracle — not executed here
S1 duplicate/dangling evidence, snapshot wrong origin, quote/locator/hash mismatch → reject.
S2 missing fact for populated material path → reject, even facts=[]; attributes and prices included.
S3 unavailable bytes marked AVAILABLE, superseded/foreign lot document → reject current PASS.
S4 reverse day range, RUB wrong scale, amount/percent contradiction, unknown percentage base → reject; boundary checks additionally wire-tested.
S5 adapter-faked decision, stale/composite event not fully supported/calendar missing → reject/review; explicit truth table implemented later.
S6 NONE without evidence of no remainder → review; guarantee/security unknown not financial PASS.
S7 unresolved identity/invalid IANA/ambiguous deadline → review.
S8 counts stage mismatch; price currency/VAT/basis/volume mismatch; fabricated financial assumptions; capability proof only requirement quote → reject/NA/review.
S9 deleted source interpreted as canonical cancellation → reject.

## Dependency policy for F04/F05/F06 correction
No originals, owner limits null, official calendar missing must still leave current-notice technical slice reachable. Separate current/payment corpus from R05 corpus; A3 stays BLOCKED with zero originals. Calendar conversion alone blocked, working-day branch proceeds. Qualification independent of payment engine. Manual financial fields remain NEEDS_REVIEW; owner thresholds not invented. G4 technical success ≠ expansion: require owner niche/geography/profile, useful-flow funnel/unknowns/manual cost and decision expand/narrow/stop/insufficient_evidence. Export comparison only if permitted and available; no registration/payment mandate, no fixed two weeks/30 candidates. Inventory stays permitted.

## Verification and limits
Run `python verify_contracts.py` with the existing Hermes Python (system python3 lacks jsonschema). Runtime profile explicit date-time/date/URI is bounded and documented; URI validation grants no fetch permission. Not a classifier, finance calculator, legal engine or S1–S9 implementation. No A2/A3/A4/A5 closure. New implementation requires separate authorized scope.
