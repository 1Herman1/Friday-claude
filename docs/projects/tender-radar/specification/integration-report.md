# Integration report — Record 2.0 + исправленный W05

## Статус

**INTEGRATED SPECIFICATION CANDIDATE / pending independent final review.** Родитель не представлен автором этого отчёта; findings и A2–A5 не закрыты. Продуктовая реализация не выполнялась и не разрешена этим пакетом. Запись ограничена `integrated-spec/`; frozen W-каталоги, corrections, review и основной repo использовались read-only.

## Фактически сведено

| Finding | Свод | Проверка в пакете | Остаток |
|---|---|---|---|
| F01 | `qualification` Record 2.0, ITEM/LOT/mixed/typed attributes, requirement vs capability | Все 44 исходных expected → Record → expected, включая optional-key absence; schema-valid | Реальный classifier/scope/evidence и независимое review |
| F02 | Независимый `financial_fit`, ручные versioned assessments, deposit/fee/nominal | Положительный payment при unknown finance; неподтверждённый financial PASS отвергнут; money events roundtrip | Истинность финансовых вводов, owner limits, runtime |
| F03 | `payment.schedule_confirmation`, буквальный OR | UNKNOWN/CONDITIONAL advance с полным postpay30 допускаются; 31/incomplete/conflict/mixed45 PASS отвергаются | Deterministic rule engine, реальная extraction и semantic truth |
| F07 | Canonical положительный percent | 0/0.0/00/00.0 отвергнуты; 0.01 допускается | Runtime extraction |
| F08 | Ограниченный money decimal string, numeric(38,0)/canonical TEXT requirement | 10^38−1 допускается, 10^38 отвергнут; JSON exact large integer-string и external `00001` сохранены | Реальный SQL-driver/storage transaction test AC27/36 |
| F09 | ПП675 effective/supersedes, operation/place/class distinctions | Legal fixture wire и impossible-date negative; локальные цитаты связаны с primary URL/hash | Legal rule engine/правоприменение/конкретный допуск не проверялись |
| F10 | Независимые initial/award/contract prices + comparability/NA | Price JSON roundtrip, zero/unknown/incomparable/reported VALUE отвергнут; C07 REPORTED/NA | Originals, semantic comparability и статистика BLOCKED |

Это локальные свидетельства соответствия candidate, не решение о закрытии findings. Сохранены F04–F06 исправления W05: независимый current slice, T17 semantic validator, отдельный business expansion gate. Удалён только устаревший `pending DTO integration`; pending independent review/parent acceptance и implementation authorization сохранены.

## Crosswalk и план

S1–S9 и AC01–38 взяты из завершённого `contracts/planner-handoff.md` и присвоены criterion/task/owner/evidence. Точный текст каждого source obligation и criterion проверяется, а не только наличие ID. Новые AC33/38 → T07, AC34 → T18, AC35 → T06, AC36 → T04, AC37 → T12. T17 по-прежнему владеет всеми semantic S1–S9; wire не заменяет их выполнение.

23 задачи, 98 criteria, 47 semantic+AC entries. Оценки сохранены 202–404 человеко-часа: это унаследованные оценки, не новая калибровка после добавления AC. Возможный overlap/рост будущих затрат остаётся неопределённым.

`verify_plan.py` сохраняет исходные пять негативных проверок. Дополнительно отвергает потерю AC38, устаревший текст S5 и подмену критерия AC38 — восемь обнаруженных mutants. Ни один негативный guard не удалён. Источник handoff, DTO fixtures и profile — локальные пути integrated пакета; frozen source integrity остаётся отдельным read-only guard.

## Реальные offline запуски

Через уже установленный Hermes Python, без установок и сети:

- `verify_contracts.py`: exit 0; **47/47 wire**, **44/44 lossless qualification roundtrips**, JSON serialization/opaque ID guards, legal wire/date negative. `verification-contracts.json` содержит подробные ошибки ожидаемых negative cases, версии Python/jsonschema и границы.
- `verify_plan.py`: exit 0, `PASS_PLANNING_CHECKS_ONLY`; 23/98/47; **8 mutants detected**; frozen source hashes unchanged.
- `verify_bundle.py`: packaging/provenance/CSV/manifest verification; результат сохраняется отдельно в `verification-bundle.json`. Точные файлы, размеры и SHA-256 — `manifest.json`/`manifest.sha256`.

Команды, интерпретатор, cwd, exit codes wire/plan/build и stdout/stderr сохранены в `execution-receipts.json` и соседних файлах. Первое усиление crosswalk checker выявило ошибку двойного escaping regex в генераторе, не дефект DTO; исправлено и выполнен полный успешный rerun. Сохранён `verification-plan-first-run.stderr.txt`, не подменён на PASS.

## Hash guard и экспорт

Проверяются frozen manifests correction-contracts и correction-plan, исходные source hashes и инвентаризация corrections/review. `source-hashes.json` фиксирует 424 protected paths. Это ограниченный guard названных входов, **не полная инвентаризация основного repo**. `copy-provenance.json` фиксирует точные источники и три объявленных преобразования: selected legal passages, crosswalk local excerpt hash, C07 external-source boundary.

Исходные W01 `platform_registry.csv` и W02 `examples.csv` включены byte-for-byte как research: 25 source rows и 7 cases, с исходными raw URLs. Никакого превращения их в «собранное приложением» нет. Полные browser/web dumps, HTML, tokens, baseline и бинарные скачивания исключены. Сохранены лишь publishable документы, структурированные fixtures/ledgers и нужные цитаты ПП675. C07 full secondary dump исключён, его hash/quotes/source URL оставлены для provenance; это не primary protocol.

## BLOCKED и границы

Фактический authorization profile сохраняет **все gates BLOCKED**. A2/A4 не выполнены: нет реализованного и повторно выполненного current collector. A3/R05 не выполнены: нет требуемой оригинальной historical выборки. A5 не выполнена: нет согласованного наблюдаемого scheduler/delivery E2E. API access tests, SQL driver, semantic runtime, legal engine и classifier не запускались.

Контрфактический сценарий originals=0 / thresholds=null / calendar absent оставляет G1/G2/GCURRENT/G4 потенциально reachable только при отдельно предполагаемых разрешениях/current evidence; G1R/G3/GCALENDAR/GEXPANSION BLOCKED. Это доказательство формы зависимостей, не снятие реальных блокировок. G4 не даёт expansion без business evidence и owner decision.

## Citation ledgers и передача

`research/W02/report.md` → **research/W02/ledger.json**; `taxonomy/*.md` → **taxonomy/ledger.json** (+ sources.json); ПП675 → **legal-crosswalk.json**; C07 → **C07-provenance.json** и W02 CSV. У W01 raw URLs в собственном CSV/report, общего номерного ledger нет. Номера между W02/W03 не взаимозаменяемы. Для отдельно выдаваемого W06 нужен его собственный ledger; W06 report здесь не включён. Подробные правила и excluded evidence-file references — README.

Следующий шаг — назначаемое родителем независимое содержательное и проверочное review exact manifest. До его verdict и решения родителя никакие findings, implementation tasks, A2–A5 или business acceptance не закрыты.
