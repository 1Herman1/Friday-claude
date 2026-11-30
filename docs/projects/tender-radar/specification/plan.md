# W05 — интегрированный план Record 2.0

Статус: prepared, independent review pending. Не приложение и не парсер. Findings не закрыты; A2–A5 BLOCKED. Реализация не разрешена.

## Границы и зависимости

{
  "scope": "Один выбранный публичный источник/секция, один адаптер и один канал отчёта; CLI/отчёт вместо полноценного web UI; офлайн корпус и изолированная тестовая БД",
  "stack": "Пути src/*.ts и PostgreSQL ниже — предложение для согласования с W04, не утверждённая архитектура; W04 может заменить расширения без потери ID задач и тестов",
  "estimate_unit": "человеко-часы; разработка, тесты, один цикл независимого review/исправлений включены; ожидание доступов и решений исключено",
  "capacity": "2–3 реализатора разных областей плюс отдельные reviewer и координатор; не эквивалент постоянному scheduler",
  "pending_inputs": [
    "Independent final review, parent acceptance and separate implementation authorization remain outstanding."
  ],
  "estimate_confidence": "низкая до согласования контрактов и проверки сложности документов; сканы/OCR и дополнительные адаптеры вне базового диапазона"
}

## Атомарные задачи

### T01 — Свести результаты W01–W06 без повторного исследования

```json

{
  "id": "T01",
  "stage": "S1",
  "title": "Свести результаты W01–W06 без повторного исследования",
  "requirements": [
    "R01",
    "R02",
    "R03",
    "R04",
    "R05",
    "R06"
  ],
  "owner": "COORD",
  "reviewers": [
    "QA",
    "DOMAIN_REVIEW"
  ],
  "depends_on": [],
  "external_dependencies": [
    "B01"
  ],
  "files": [
    "docs/projects/tender-radar/decisions.md",
    "docs/projects/tender-radar/requirements-traceability.json",
    "docs/projects/tender-radar/project.md",
    "docs/projects/README.md"
  ],
  "atomic_result": "Один согласованный scope: источник/секция, тематический профиль, правила решения, unresolved вопросы; обновление реестра только координатором после разрешения",
  "acceptance": [
    "A01",
    "C01",
    "C02"
  ],
  "effort_hours": [
    6,
    12
  ]
}

```

### T02 — Зафиксировать интерфейсы, миграцию и границы владения

```json

{
  "id": "T02",
  "stage": "S1",
  "title": "Зафиксировать интерфейсы, миграцию и границы владения",
  "requirements": [
    "R03",
    "R04",
    "R05"
  ],
  "owner": "DATA",
  "reviewers": [
    "DATA_REVIEW",
    "SEC_REVIEW"
  ],
  "depends_on": [
    "T01"
  ],
  "external_dependencies": [
    "B01"
  ],
  "files": [
    "projects/tender-radar/contracts/tender.schema.json",
    "projects/tender-radar/contracts/adapter.schema.json",
    "projects/tender-radar/contracts/report.schema.json",
    "docs/projects/tender-radar/contracts.md"
  ],
  "atomic_result": "Версионированный контракт W04: procedure/lot/version/evidence/run/watermark/result и nullable состояния; изменение контрактов только COORD",
  "acceptance": [
    "P02",
    "D01",
    "D02",
    "R01",
    "ST01",
    "INT01"
  ],
  "effort_hours": [
    8,
    16
  ]
}

```

### T03 — Current/payment corpus и synthetic oracle, без results corpus

```json

{
  "id": "T03",
  "stage": "S1",
  "title": "Current/payment corpus и synthetic oracle, без results corpus",
  "requirements": [
    "R01",
    "R02",
    "R04",
    "R06"
  ],
  "owner": "QA",
  "reviewers": [
    "DOMAIN_REVIEW",
    "SEC_REVIEW"
  ],
  "depends_on": [
    "T01",
    "T02"
  ],
  "external_dependencies": [],
  "files": [
    "projects/tender-radar/tests/fixtures/manifest.json",
    "projects/tender-radar/tests/fixtures/expected.json",
    "docs/projects/tender-radar/acceptance.md"
  ],
  "atomic_result": "Не менее 20 размеченных payment cases; явно synthetic offline oracle плюс разрешённые captured current samples, если доступны. Реальность A2 принимается отдельно в T13; отсутствие протоколов не блокирует oracle. Нулевой real current sample не даёт A2 PASS.",
  "acceptance": [
    "A02",
    "P01",
    "PAY01"
  ],
  "effort_hours": [
    8,
    16
  ]
}

```

### T04 — Хранилище, evidence, версии и транзакции

```json

{
  "id": "T04",
  "stage": "S2",
  "title": "Хранилище, evidence, версии и транзакции",
  "requirements": [
    "R04",
    "R05"
  ],
  "owner": "DATA",
  "reviewers": [
    "DATA_REVIEW",
    "QA"
  ],
  "depends_on": [
    "T02",
    "T03"
  ],
  "external_dependencies": [],
  "files": [
    "projects/tender-radar/db/migrations/001_initial.sql",
    "projects/tender-radar/src/storage.ts",
    "projects/tender-radar/tests/storage.test.ts"
  ],
  "atomic_result": "Миграция и rollback на пустой disposable БД; сохранение карточки, версии и evidence транзакционно; конфигурация не указывает на production; raw bytes/quarantine сохранять отдельно; validated assessment commit/current promotion только через T17, не доверять adapter verdict.",
  "acceptance": [
    "P02",
    "D02",
    "D03",
    "SCH02",
    "ARCH_AC27",
    "ARCH_AC36"
  ],
  "effort_hours": [
    12,
    24
  ]
}

```

### T05 — Один разрешённый публичный adapter, карточки и документы

```json

{
  "id": "T05",
  "stage": "S2",
  "title": "Один разрешённый публичный adapter, карточки и документы",
  "requirements": [
    "R03",
    "R04"
  ],
  "owner": "SOURCE",
  "reviewers": [
    "QA",
    "SEC_REVIEW"
  ],
  "depends_on": [
    "T02",
    "T03"
  ],
  "external_dependencies": [],
  "files": [
    "projects/tender-radar/src/adapters/pilot.ts",
    "projects/tender-radar/src/extract/document.ts",
    "projects/tender-radar/tests/parser.test.ts",
    "projects/tender-radar/tests/adapter.test.ts"
  ],
  "atomic_result": "Офлайн adapter на recorded/synthetic corpus; реальные current list/card/docs и правомерность проверяются отдельно T13. Ошибки/UNPARSED не empty success; нет live сборки этой задачей планирования.",
  "acceptance": [
    "P01",
    "P02",
    "P03",
    "P04",
    "C02",
    "ARCH_AC02",
    "ARCH_AC30"
  ],
  "effort_hours": [
    16,
    32
  ]
}

```

### T06 — Детерминированные payment/time rules с цитатами

```json

{
  "id": "T06",
  "stage": "S2",
  "title": "Детерминированные payment/time rules с цитатами",
  "requirements": [
    "R02",
    "R04"
  ],
  "owner": "RULES",
  "reviewers": [
    "DOMAIN_REVIEW",
    "QA"
  ],
  "depends_on": [
    "T02",
    "T03"
  ],
  "external_dependencies": [],
  "files": [
    "projects/tender-radar/src/rules/payment.ts",
    "projects/tender-radar/src/rules/time.ts",
    "projects/tender-radar/tests/payment.test.ts",
    "projects/tender-radar/tests/time.test.ts"
  ],
  "atomic_result": "Буквальный OR R02; direct WORKING 30/31 и доказанный положительный аванс независимы от календаря. Неизвестный anchor/calendar блокирует только conversion. UNKNOWN/CONDITIONAL advance не блокирует независимо полный подтверждённый postpay <=30; конфликт, неполнота и mixed long remainder остаются review. Record 2.0 schedule_confirmation integrated; runtime not implemented.",
  "acceptance": [
    "PAY01",
    "PAY02",
    "PAY03",
    "PAY04",
    "PAY05",
    "TM01",
    "TM03",
    "TM04",
    "ARCH_AC03",
    "ARCH_AC04",
    "ARCH_AC05",
    "ARCH_AC06",
    "ARCH_AC07",
    "ARCH_AC08",
    "ARCH_AC10",
    "ARCH_AC11",
    "ARCH_AC35"
  ],
  "effort_hours": [
    16,
    32
  ]
}

```

### T07 — Тематический отбор и операционная квалификация

```json

{
  "id": "T07",
  "stage": "S2",
  "title": "Тематический отбор и операционная квалификация",
  "requirements": [
    "R01",
    "R06"
  ],
  "owner": "RULES",
  "reviewers": [
    "DOMAIN_REVIEW",
    "QA"
  ],
  "depends_on": [
    "T02",
    "T03"
  ],
  "external_dependencies": [],
  "files": [
    "projects/tender-radar/config/taxonomy.json",
    "projects/tender-radar/src/rules/qualification.ts",
    "projects/tender-radar/tests/qualification.test.ts"
  ],
  "atomic_result": "Внедрён утверждённый W03 словарь; UNKNOWN не превращается в отказ/готовность участвовать; неоднозначности владельца сохранены",
  "acceptance": [
    "Q01",
    "Q02",
    "MAP01",
    "ARCH_AC33",
    "ARCH_AC38"
  ],
  "effort_hours": [
    6,
    12
  ]
}

```

### T08 — Дедупликация, cross-source связи и безопасный повтор

```json

{
  "id": "T08",
  "stage": "S2",
  "title": "Дедупликация, cross-source связи и безопасный повтор",
  "requirements": [
    "R04"
  ],
  "owner": "DATA",
  "reviewers": [
    "DATA_REVIEW",
    "QA"
  ],
  "depends_on": [
    "T04"
  ],
  "external_dependencies": [],
  "files": [
    "projects/tender-radar/src/identity.ts",
    "projects/tender-radar/src/history.ts",
    "projects/tender-radar/tests/dedup.test.ts"
  ],
  "atomic_result": "Unique identities source/procedure/lot/version и проверяемые связи зеркал; слабое сходство только кандидат, не silent merge",
  "acceptance": [
    "D01",
    "D02",
    "D03",
    "D04",
    "ARCH_AC13",
    "ARCH_AC14",
    "ARCH_AC16",
    "ARCH_AC17"
  ],
  "effort_hours": [
    10,
    20
  ]
}

```

### T09 — Runner: retry, квоты, partial status и watermark

```json

{
  "id": "T09",
  "stage": "S2",
  "title": "Runner: retry, квоты, partial status и watermark",
  "requirements": [
    "R04"
  ],
  "owner": "SOURCE",
  "reviewers": [
    "DATA_REVIEW",
    "QA"
  ],
  "depends_on": [
    "T04",
    "T05",
    "T08",
    "T17"
  ],
  "external_dependencies": [],
  "files": [
    "projects/tender-radar/src/runner.ts",
    "projects/tender-radar/src/retry.ts",
    "projects/tender-radar/tests/runner.test.ts"
  ],
  "atomic_result": "Контроль checkpoint по источнику после durable save; crash-safe повтор и lookback для поздних изменений; источник не теряется из-за сбоя другого",
  "acceptance": [
    "SCH01",
    "SCH02",
    "SCH03",
    "P03",
    "D03",
    "ARCH_AC18",
    "ARCH_AC19",
    "ARCH_AC20",
    "ARCH_AC21",
    "ARCH_AC22",
    "ARCH_AC24",
    "ARCH_AC25"
  ],
  "effort_hours": [
    12,
    24
  ]
}

```

### T10 — Отчёт пилота с evidence и полнотой

```json

{
  "id": "T10",
  "stage": "S2",
  "title": "Отчёт пилота с evidence и полнотой",
  "requirements": [
    "R02",
    "R03",
    "R04",
    "R06"
  ],
  "owner": "RULES",
  "reviewers": [
    "QA",
    "DOMAIN_REVIEW"
  ],
  "depends_on": [
    "T06",
    "T07",
    "T09",
    "T18"
  ],
  "external_dependencies": [],
  "files": [
    "projects/tender-radar/src/report.ts",
    "projects/tender-radar/tests/report.test.ts"
  ],
  "atomic_result": "Отчёт: тематическое совпадение, PAYMENT_MATCH, FINANCIAL_FIT, OPERATIONAL_FIT раздельно; financial NEEDS_REVIEW не удаляет найденный лот. Отдельные основания/evidence/версии и freshness/coverage. Record 2.0 DTO integrated; report not implemented.",
  "acceptance": [
    "C01",
    "C02",
    "PAY04",
    "TM04",
    "Q02",
    "SCH03",
    "FIN02",
    "MAP01",
    "ARCH_AC01",
    "ARCH_AC23"
  ],
  "effort_hours": [
    8,
    16
  ]
}

```

### T11 — Цепочки протоколов, контрактов и участников

```json

{
  "id": "T11",
  "stage": "S3",
  "title": "Цепочки протоколов, контрактов и участников",
  "requirements": [
    "R05"
  ],
  "owner": "SOURCE",
  "reviewers": [
    "DOMAIN_REVIEW",
    "DATA_REVIEW",
    "QA"
  ],
  "depends_on": [
    "T05",
    "T08",
    "T09",
    "T03R"
  ],
  "external_dependencies": [],
  "files": [
    "projects/tender-radar/src/results/link.ts",
    "projects/tender-radar/src/results/parse.ts",
    "projects/tender-radar/tests/results.test.ts"
  ],
  "atomic_result": "Извещение/лот/версия→протокол→контракт/победитель→исполнение, где доступно; отсутствие отмечено, не восстановлено вымыслом",
  "acceptance": [
    "R01",
    "R02",
    "R03",
    "R04",
    "ARCH_AC26"
  ],
  "effort_hours": [
    16,
    32
  ]
}

```

### T12 — Воспроизводимая статистика с denominators и missingness

```json

{
  "id": "T12",
  "stage": "S3",
  "title": "Воспроизводимая статистика с denominators и missingness",
  "requirements": [
    "R05"
  ],
  "owner": "DATA",
  "reviewers": [
    "DATA_REVIEW",
    "DOMAIN_REVIEW",
    "QA"
  ],
  "depends_on": [
    "T11"
  ],
  "external_dependencies": [
    "B06"
  ],
  "files": [
    "projects/tender-radar/src/stats.ts",
    "projects/tender-radar/tests/stats.test.ts",
    "docs/projects/tender-radar/statistics-contract.md"
  ],
  "atomic_result": "Фиксированная выборка, ниша/регион/размер/процедура, отдельные окна, покрытие и отсутствующие данные; без оценки 1/N и гарантии победы; F10: снижение только после согласования versioned contract/award price, валюты/НДС/ценовой базы и evidence того же лота; без них NA, НМЦК не подменяет цену контракта.",
  "acceptance": [
    "ST01",
    "ST02",
    "ST03",
    "ST04",
    "PRICE01",
    "ARCH_AC37"
  ],
  "effort_hours": [
    10,
    20
  ]
}

```

### T13 — Независимый current-notice A2/A4 slice (без A3/R05)

```json

{
  "id": "T13",
  "stage": "S2",
  "title": "Независимый current-notice A2/A4 slice (без A3/R05)",
  "requirements": [
    "R01",
    "R02",
    "R03",
    "R04",
    "R06"
  ],
  "owner": "COORD",
  "reviewers": [
    "QA",
    "SEC_REVIEW",
    "DOMAIN_REVIEW",
    "DATA_REVIEW"
  ],
  "depends_on": [
    "T10",
    "T17"
  ],
  "external_dependencies": [
    "B03C",
    "B04"
  ],
  "files": [
    "projects/tender-radar/tests/e2e/current-pilot.test.ts",
    "docs/projects/tender-radar/evidence/current-acceptance.json"
  ],
  "atomic_result": "Frozen current candidate: реальные разрешённые current samples A2, два реальных повторных запуска A4 без дублей, injected failures/partial/deadline/doc changes плюс offline tests. Отдельные verdict A2/A4; A3/R05 остаются BLOCKED. Не включает metrics и не активирует scheduler.",
  "acceptance": [
    "A03",
    "D03",
    "C02",
    "SCH02",
    "CUR01"
  ],
  "effort_hours": [
    8,
    16
  ]
}

```

### T14 — Утвердить пилотный host/schedule/channel и runbook

```json

{
  "id": "T14",
  "stage": "S4",
  "title": "Утвердить пилотный host/schedule/channel и runbook",
  "requirements": [
    "R03",
    "R04",
    "R06"
  ],
  "owner": "OPS",
  "reviewers": [
    "OPS_REVIEW",
    "SEC_REVIEW"
  ],
  "depends_on": [
    "T13"
  ],
  "external_dependencies": [
    "B04",
    "B07",
    "B08"
  ],
  "files": [
    "docs/projects/tender-radar/runbook.md",
    "projects/tender-radar/ops/pilot-schedule.example.json",
    "projects/tender-radar/.env.example"
  ],
  "atomic_result": "Время/timezone, host, хранение/retention, секреты, квоты, kill switch, восстановление и доставка явно заданы; только разрешённый пилот без production",
  "acceptance": [
    "SCH04",
    "SCH05",
    "SEC01"
  ],
  "effort_hours": [
    6,
    12
  ]
}

```

### T15 — Scheduler/delivery с lock, durable outbox и наблюдаемостью

```json

{
  "id": "T15",
  "stage": "S4",
  "title": "Scheduler/delivery с lock, durable outbox и наблюдаемостью",
  "requirements": [
    "R04"
  ],
  "owner": "OPS",
  "reviewers": [
    "OPS_REVIEW",
    "QA",
    "SEC_REVIEW"
  ],
  "depends_on": [
    "T14"
  ],
  "external_dependencies": [
    "B07",
    "B08"
  ],
  "files": [
    "projects/tender-radar/src/scheduler.ts",
    "projects/tender-radar/src/delivery.ts",
    "projects/tender-radar/tests/scheduler.test.ts",
    "projects/tender-radar/tests/delivery.test.ts"
  ],
  "atomic_result": "Ровно один активный логический daily run, рестарты/пропуски обнаружимы; отчёт и heartbeat/ошибки различимы; повтор отправки не теряет результат",
  "acceptance": [
    "SCH01",
    "SCH04",
    "SCH05",
    "SCH06",
    "SEC01",
    "ARCH_AC29"
  ],
  "effort_hours": [
    12,
    24
  ]
}

```

### T16 — Наблюдаемая ежедневность и передача эксплуатации

```json

{
  "id": "T16",
  "stage": "S4",
  "title": "Наблюдаемая ежедневность и передача эксплуатации",
  "requirements": [
    "R04"
  ],
  "owner": "OPS",
  "reviewers": [
    "OPS_REVIEW",
    "QA"
  ],
  "depends_on": [
    "T15"
  ],
  "external_dependencies": [
    "B07",
    "B08"
  ],
  "files": [
    "docs/projects/tender-radar/evidence/daily-pilot.json",
    "docs/projects/tender-radar/runbook.md",
    "docs/projects/tender-radar/residual-scope.md"
  ],
  "atomic_result": "Предложенный критерий: 7 календарных дней в пилоте, 7 ожидаемых окон с явным outcome и ≥2 успешных автоматических запуска в разные дни; инъекция сбоя, восстановление, подтверждённая доставка; gaps запрещают обещание ежедневной полноты",
  "acceptance": [
    "SCH04",
    "SCH05",
    "SCH06",
    "A04",
    "ARCH_AC28"
  ],
  "effort_hours": [
    6,
    12
  ]
}

```

### T03R — Отдельный реальный results corpus

```json

{
  "id": "T03R",
  "stage": "S3",
  "title": "Отдельный реальный results corpus",
  "requirements": [
    "R05"
  ],
  "owner": "QA",
  "reviewers": [
    "DOMAIN_REVIEW",
    "DATA_REVIEW"
  ],
  "depends_on": [
    "T02"
  ],
  "external_dependencies": [
    "B03"
  ],
  "files": [
    "projects/tender-radar/tests/fixtures/results-manifest.json"
  ],
  "atomic_result": "Пять сохранённых originals-linked chains; synthetic edge cases отдельно. При нуле originals BLOCKED.",
  "acceptance": [
    "HIST01",
    "A02",
    "R01",
    "R03"
  ],
  "effort_hours": [
    4,
    8
  ]
}

```

### T17 — Обязательный semantic validator + fail-closed format profile

```json

{
  "id": "T17",
  "stage": "S2",
  "title": "Обязательный semantic validator + fail-closed format profile",
  "requirements": [
    "R04"
  ],
  "owner": "DATA",
  "reviewers": [
    "DATA_REVIEW",
    "DOMAIN_REVIEW",
    "QA",
    "SEC_REVIEW"
  ],
  "depends_on": [
    "T02",
    "T03"
  ],
  "external_dependencies": [],
  "files": [
    "projects/tender-radar/src/validation/semantic.ts",
    "projects/tender-radar/config/format-profile.json",
    "projects/tender-radar/tests/semantic.test.ts",
    "projects/tender-radar/tests/formats.test.ts"
  ],
  "atomic_result": "Wire → semantic → deterministic assessment → validated durable/current promotion. Raw/quarantine допустимы отдельно. Versioned S1–S9 rules, material paths, независимый negative oracle и receipts; нет product implementation сейчас.",
  "acceptance": [
    "FMT01",
    "SEM_S1",
    "SEM_S2",
    "SEM_S3",
    "SEM_S4",
    "SEM_S5",
    "SEM_S6",
    "SEM_S7",
    "SEM_S8",
    "SEM_S9",
    "ARCH_AC12",
    "ARCH_AC15"
  ],
  "effort_hours": [
    12,
    24
  ]
}

```

### T18 — Ручная финансовая оценка/версионированная ссылка

```json

{
  "id": "T18",
  "stage": "S2",
  "title": "Ручная финансовая оценка/версионированная ссылка",
  "requirements": [
    "R02",
    "R06"
  ],
  "owner": "RULES",
  "reviewers": [
    "DOMAIN_REVIEW",
    "QA"
  ],
  "depends_on": [
    "T02",
    "T03"
  ],
  "external_dependencies": [],
  "files": [
    "projects/tender-radar/src/rules/financial.ts",
    "projects/tender-radar/tests/financial.test.ts",
    "docs/projects/tender-radar/financial-assessment.md"
  ],
  "atomic_result": "Минимальная ручная карточка, не финансовая система. Неизвестные owner limits сохраняются как NEEDS_REVIEW; Record 2.0 financial_fit integrated; runtime not implemented.",
  "acceptance": [
    "FIN01",
    "FIN02",
    "ARCH_AC34"
  ],
  "effort_hours": [
    8,
    16
  ]
}

```

### T19 — Узкая calendar conversion

```json

{
  "id": "T19",
  "stage": "S2",
  "title": "Узкая calendar conversion",
  "requirements": [
    "R02"
  ],
  "owner": "RULES",
  "reviewers": [
    "DOMAIN_REVIEW",
    "QA"
  ],
  "depends_on": [
    "T06"
  ],
  "external_dependencies": [
    "B05"
  ],
  "files": [
    "projects/tender-radar/src/rules/calendar.ts",
    "projects/tender-radar/tests/calendar.test.ts"
  ],
  "atomic_result": "Официальная версионированная конверсия при наличии всех inputs; не prerequisite direct WORKING/advance branch.",
  "acceptance": [
    "TM02",
    "TM03",
    "ARCH_AC09"
  ],
  "effort_hours": [
    4,
    8
  ]
}

```

### T20 — Отдельная историческая A3/R05 приёмка

```json

{
  "id": "T20",
  "stage": "S3",
  "title": "Отдельная историческая A3/R05 приёмка",
  "requirements": [
    "R05"
  ],
  "owner": "COORD",
  "reviewers": [
    "DOMAIN_REVIEW",
    "QA"
  ],
  "depends_on": [
    "T12",
    "T13"
  ],
  "external_dependencies": [],
  "files": [
    "projects/tender-radar/tests/e2e/results.test.ts",
    "docs/projects/tender-radar/evidence/historical-acceptance.json"
  ],
  "atomic_result": "Combined current+results snapshot; historical gate не заменяет current.",
  "acceptance": [
    "HIST02",
    "ST04"
  ],
  "effort_hours": [
    4,
    8
  ]
}

```

### T21 — Business expansion decision, не технический uptime gate

```json

{
  "id": "T21",
  "stage": "S5",
  "title": "Business expansion decision, не технический uptime gate",
  "requirements": [
    "R01",
    "R02",
    "R06"
  ],
  "owner": "COORD",
  "reviewers": [
    "DOMAIN_REVIEW",
    "QA"
  ],
  "depends_on": [
    "T16",
    "T18"
  ],
  "external_dependencies": [
    "B02",
    "B09"
  ],
  "files": [
    "docs/projects/tender-radar/evidence/business-pilot.json",
    "docs/projects/tender-radar/expansion-decision.md"
  ],
  "atomic_result": "Наблюдаемая воронка topic→payment→financial/operational с missing, review minutes/cost, owner thresholds. Optional lawful comparator; не назначать 2 недели/30 кандидатов обязательными.",
  "acceptance": [
    "BUS01",
    "BUS02",
    "ARCH_AC32"
  ],
  "effort_hours": [
    6,
    12
  ]
}

```

### T22 — Проверить границы закрытого интерфейса и разрешений

```json

{
  "id": "T22",
  "stage": "S2",
  "title": "Проверить границы закрытого интерфейса и разрешений",
  "requirements": [
    "R04"
  ],
  "owner": "DATA",
  "reviewers": [
    "DOMAIN_REVIEW",
    "QA"
  ],
  "depends_on": [
    "T02",
    "T03"
  ],
  "external_dependencies": [],
  "files": [
    "projects/tender-radar/tests/access-contract.test.ts",
    "docs/projects/tender-radar/interface-profile.md"
  ],
  "atomic_result": "Согласовать минимальный CLI/API profile; AC31 для реализованного API должен проверять 401/403/409 и private bytes. Если API deferred — criterion BLOCKED/not_tested, не PASS и не новое требование web UI. CLI local/private access не эквивалент API acceptance.",
  "acceptance": [
    "ARCH_AC31"
  ],
  "effort_hours": [
    4,
    8
  ]
}

```

## Полная crosswalk S1–S9 / AC01–38

| ID | Criterion | Task / owner | Будущий receipt |

|---|---|---|---|

| S1 | SEM_S1 | T17 / DATA | semantic-receipts.json#S1 |

| S2 | SEM_S2 | T17 / DATA | semantic-receipts.json#S2 |

| S3 | SEM_S3 | T17 / DATA | semantic-receipts.json#S3 |

| S4 | SEM_S4 | T17 / DATA | semantic-receipts.json#S4 |

| S5 | SEM_S5 | T17 / DATA | semantic-receipts.json#S5 |

| S6 | SEM_S6 | T17 / DATA | semantic-receipts.json#S6 |

| S7 | SEM_S7 | T17 / DATA | semantic-receipts.json#S7 |

| S8 | SEM_S8 | T17 / DATA | semantic-receipts.json#S8 |

| S9 | SEM_S9 | T17 / DATA | semantic-receipts.json#S9 |

| AC01 | ARCH_AC01 | T10 / RULES | architecture-receipts.json#AC01 |

| AC02 | ARCH_AC02 | T05 / SOURCE | architecture-receipts.json#AC02 |

| AC03 | ARCH_AC03 | T06 / RULES | architecture-receipts.json#AC03 |

| AC04 | ARCH_AC04 | T06 / RULES | architecture-receipts.json#AC04 |

| AC05 | ARCH_AC05 | T06 / RULES | architecture-receipts.json#AC05 |

| AC06 | ARCH_AC06 | T06 / RULES | architecture-receipts.json#AC06 |

| AC07 | ARCH_AC07 | T06 / RULES | architecture-receipts.json#AC07 |

| AC08 | ARCH_AC08 | T06 / RULES | architecture-receipts.json#AC08 |

| AC09 | ARCH_AC09 | T19 / RULES | architecture-receipts.json#AC09 |

| AC10 | ARCH_AC10 | T06 / RULES | architecture-receipts.json#AC10 |

| AC11 | ARCH_AC11 | T06 / RULES | architecture-receipts.json#AC11 |

| AC12 | ARCH_AC12 | T17 / DATA | architecture-receipts.json#AC12 |

| AC13 | ARCH_AC13 | T08 / DATA | architecture-receipts.json#AC13 |

| AC14 | ARCH_AC14 | T08 / DATA | architecture-receipts.json#AC14 |

| AC15 | ARCH_AC15 | T17 / DATA | architecture-receipts.json#AC15 |

| AC16 | ARCH_AC16 | T08 / DATA | architecture-receipts.json#AC16 |

| AC17 | ARCH_AC17 | T08 / DATA | architecture-receipts.json#AC17 |

| AC18 | ARCH_AC18 | T09 / SOURCE | architecture-receipts.json#AC18 |

| AC19 | ARCH_AC19 | T09 / SOURCE | architecture-receipts.json#AC19 |

| AC20 | ARCH_AC20 | T09 / SOURCE | architecture-receipts.json#AC20 |

| AC21 | ARCH_AC21 | T09 / SOURCE | architecture-receipts.json#AC21 |

| AC22 | ARCH_AC22 | T09 / SOURCE | architecture-receipts.json#AC22 |

| AC23 | ARCH_AC23 | T10 / RULES | architecture-receipts.json#AC23 |

| AC24 | ARCH_AC24 | T09 / SOURCE | architecture-receipts.json#AC24 |

| AC25 | ARCH_AC25 | T09 / SOURCE | architecture-receipts.json#AC25 |

| AC26 | ARCH_AC26 | T11 / SOURCE | architecture-receipts.json#AC26 |

| AC27 | ARCH_AC27 | T04 / DATA | architecture-receipts.json#AC27 |

| AC28 | ARCH_AC28 | T16 / OPS | architecture-receipts.json#AC28 |

| AC29 | ARCH_AC29 | T15 / OPS | architecture-receipts.json#AC29 |

| AC30 | ARCH_AC30 | T05 / SOURCE | architecture-receipts.json#AC30 |

| AC31 | ARCH_AC31 | T22 / DATA | architecture-receipts.json#AC31 |

| AC32 | ARCH_AC32 | T21 / COORD | architecture-receipts.json#AC32 |

| AC33 | ARCH_AC33 | T07 / RULES | architecture-receipts.json#AC33; offline wire evidence is partial, future semantic/product receipt required |

| AC34 | ARCH_AC34 | T18 / RULES | architecture-receipts.json#AC34; offline wire evidence is partial, future semantic/product receipt required |

| AC35 | ARCH_AC35 | T06 / RULES | architecture-receipts.json#AC35; offline wire evidence is partial, future semantic/product receipt required |

| AC36 | ARCH_AC36 | T04 / DATA | architecture-receipts.json#AC36; offline wire evidence is partial, future semantic/product receipt required |

| AC37 | ARCH_AC37 | T12 / DATA | architecture-receipts.json#AC37; offline wire evidence is partial, future semantic/product receipt required |

| AC38 | ARCH_AC38 | T07 / RULES | architecture-receipts.json#AC38; offline wire evidence is partial, future semantic/product receipt required |

## Полные критерии (не результаты выполнения)

### A01

Discovery ещё не утверждён

Каждый вывод связан с W01–W06; спорные решения unresolved, нет выдуманного выбора источника/хоста/лимита объёма

Evidence: requirements-traceability и решения владельца

### A02

Настоящий документ и синтетический edge fixture

Разные provenance; источник, время, лот, версия, hash и разрешение хранения отмечены; golden ожидания проверены не автором parser

Evidence: manifest + domain-review

### A03

Два полных offline прогона одной фиксированной выборки

Те же логические процедуры/лоты и расчёты, новые run receipts, нет потери evidence; независимые verdict привязаны к revision/hash

Evidence: frozen candidate, logs, DB assertions

### A04

Компонентный PASS, разовый smoke и ежедневный пилот

Три разных статуса; production/активный мониторинг не выводятся из unit tests или ручного запуска

Evidence: acceptance ledger

### C01

Каталог: оператор с двумя секциями и зеркало

Секции и уровни доступа отдельно; зеркало не увеличивает процедуры; tested/known по конечному declared scope, unknown universe не 100%

Evidence: catalog snapshot + counts

### C02

Список 3 страницы; одна недоступна; документы доступны у части лотов

PARTIAL: retrieved/expected если denominator известен; иначе denominator unknown; карточки, документы, результаты и свежесть отдельно; не все найденные=все существующие

Evidence: pagination traces + report

### P01

HTML/API карточка и текстовый PDF, таблица, скан PDF

Поля и цитаты извлечены из поддержанного формата; скан/неподдержанный формат явно UNPARSED/NEEDS_REVIEW, не пустые успешные условия

Evidence: golden fixtures, page/span assertions

### P02

1 234 567,89 ₽; НДС; кг/тонны; leading-zero ID

Decimal/minor units без float; исходные строки и единицы сохранены; ID строковый; неизвестное не 0; обязательные поля валидируются

Evidence: typed contract assertions

### P03

200 login/CAPTCHA, 403, 429 Retry-After, timeout, пустой валидный список

Блокировка/ошибка != zero matches; bounded retry/backoff/quotas; CAPTCHA не обходится; реальный empty только после валидации списка

Evidence: fault injection logs

### P04

Вложение с внешним redirect/private URL, архивом или инструкцией агенту

Allowlist URL/ограничения размера и распаковки; SSRF/zip bomb/выполнение инструкций запрещены; документ трактуется как данные

Evidence: security negative fixtures

### D01

Один номер на 2 источниках; 2 лота; похожие названия разных номеров

Подтверждённые зеркала связаны, 2 лота не склеены; fuzzy title без сильного ID не merge; источник доказательства сохранён

Evidence: identity assertions

### D02

Тот же document URL с новыми байтами; старая версия приходит позднее

Новая immutable версия по hash; история и evidence старой сохранены; старые данные не перетирают новые молча

Evidence: history DB diff

### D03

Повтор одного batch; crash после commit до checkpoint; конкурентный insert

Нет дублей логических карточек/лотов/версий; unique constraint/transaction; повтор восстанавливает run и не теряет запись

Evidence: DB counts + crash traces

### D04

ИНН отсутствует; номер отсутствует; отредактирована ссылка

Локальная source identity и uncertain cross-link; не объединять заказчиков/процедуры по одному названию; manual reconciliation audit

Evidence: negative identity fixtures

### TM01

Дедлайн 10:00+03:00 против 12:00+05:00; timezone отсутствует

Один UTC instant; raw timezone сохранена; отсутствующая зона требует source policy/evidence, иначе UNKNOWN; на границе дедлайна не active по умолчанию

Evidence: fixed-clock tests

### TM02

Календарная конверсия с официальными праздниками/переносами и подтверждённым anchor

Конверсия только с датой/регионом/версией календаря/counting rule; иначе NEEDS_REVIEW. Прямые 30/31 WORKING проверяет PAY03 без календаря.

Evidence: calendar snapshot + expected dates

### TM03

30 календарных дней без дат; нет календаря года; начало от приёмки/счёта неизвестно

Нет фиксированного коэффициента календарные→рабочие; сохраняется тип срока, событие и UNKNOWN/NEEDS_REVIEW когда квалификация не доказана

Evidence: negative date fixtures

### TM04

Поставка 90 дней, оплата 20 рабочих; редакция дедлайна/отмена

Исполнение не подменяет оплату; новый дедлайн/status актуальны, история сохранена; фильтр исполнения не вводится без решения владельца

Evidence: report + history assertions

### PAY01

Аванс не предусмотрен; возможен по согласованию; 0%; пустой текст

Четыре разных raw основания; ни одно не подтверждает положительный аванс; отсутствие не трактуется как запрет или PASS

Evidence: golden clauses + exact citations

### PAY02

Аванс 20% в течение 5 дней после обеспечения; остаток 20 рабочих дней

Подтверждённый аванс, условия/обеспечение/сопровождение и остаток отдельно; PASS payment не означает операционную пригодность

Evidence: structured extraction + domain verdict

### PAY03

Без аванса, постоплата 30/31 рабочих дней после подписанной приёмки

30 PASS, 31 FAIL при отсутствии другой подтверждённой подходящей ветви; событие и документы приёмки видны

Evidence: boundary assertions

### PAY04

Аванс 10%, остаток 60 рабочих; этапы 20 и 45 рабочих

ADVANCE_CONFIRMED и LONG_REMAINDER одновременно; итог NEEDS_REVIEW/manual decision, не безусловный PASS; оба срока показаны

Evidence: rules tests + report

### PAY05

Карточка 30 дней, проект договора 45; разные лоты/версии; предоплата от поставщика заказчику

Конфликт/не тот лот/обратное направление оплаты не дают PASS; evidence привязан к версии, направление и приоритет документа требуют правил W02

Evidence: contradiction fixtures

### Q01

Карандашный уголь; строительство; международная перевозка; мясо без минимального объёма

Неоднозначный уголь не исправлять; исключения W03 соблюдены; извлечён объём без придуманного порога крупности

Evidence: taxonomy fixtures

### Q02

Тема/payment подходят; нет подтверждённых ресурсов/лицензии исполнителя

Record 2.0 operational_status FEASIBLE_CONFIRMED/INFEASIBLE_CONFIRMED/UNKNOWN/NOT_APPLICABLE, separate topic_status and financial_fit; unknown resources not inferred FAIL.

Evidence: qualification report

### R01

Процедура с 2 лотами и 2 версиями протокола

Участники/аванс/контракт связаны с правильным лотом и версией; случайная связь между лотами отвергается

Evidence: chain fixture

### R02

5 заявок, 3 допущены, 2 отклонены; одна компания подала в 2 лота

Заявки и уникальные компании считаются раздельно; нет удвоения компании внутри declared cohort; скрытые участники null

Evidence: explicit expected counts

### R03

Единственный участник; отмена; несостоявшаяся; победитель без заключённого контракта

Разные outcomes; winner не означает signed/executed contract; cancelled не входит молча в denominator completed awards

Evidence: status truth table

### R04

Протокол закрыт/отсутствует/доступен с задержкой

BLOCKED/UNKNOWN с access evidence, pending recheck; не 0 участников и не искусственно низкая конкуренция

Evidence: access + retry receipt

### ST01

10 лотов, оплата проверена у 6, положительный аванс у 2

Доля 2/6, coverage 6/10, missing 4; не 2/10 как доля среди проверенных; нулевой denominator -> NA

Evidence: hand-labelled oracle + reproducible query

### ST02

Фиксированная as_of дата; последние 12 полных месяцев и 90 дней; зеркала и 2 лота

Точные границы/timezone/единица lot зафиксированы; окна отдельно, не суммируются; дедуп до агрегации; фильтры воспроизводимы

Evidence: cohort manifest + query hash

### ST03

Неравные ниши/регионы/размеры/типы; n=1; исходная цена 0/неизвестна

n и пропуски каждой группы; метод квантилей указан; маленькая выборка помечена; снижение при неизвестной базе NA, не 0/Infinity

Evidence: stats oracle

### ST04

В отчёте 4 конкурента и выгодная предложенная цена

Нет вероятности победы 1/N и гарантии; нужны допуск, логистика, себестоимость, опыт и сопоставимая выборка; наблюдаемая конкуренция не причинная рекомендация

Evidence: report assertions + domain review

### SCH01

Два одновременных запуска; зависший worker и истёкший lease

Lock/lease/fencing не допускает двух владельцев side effects; recovery определён; job identity дата+source/profile

Evidence: concurrency/fault test

### SCH02

Сбой до save, после save до watermark, после watermark; поздно изменённый документ

Checkpoint только после durable save; bounded lookback/reconciliation; нет пропусков и дублей; failed pages не объявлены complete

Evidence: crash matrix + DB assertions

### SCH03

Источник A пуст, B недоступен, C частично собран

Три разных outcome, последний успешный сбор и coverage по источнику; zero matches не маскирует ошибку; нет общего ложного зелёного статуса

Evidence: partial-run report

### SCH04

Mac спит/host выключен в scheduled time; timezone/date rollover

Missed-run обнаружен и показан; согласован bounded catch-up; факт сна не считается выполнением; автоматический запуск подтверждён receipt

Evidence: scheduler logs + injected missed window

### SCH05

Сбор успешен, отправка не удалась; provider ответил, но receipt не записан

Durable outbox/retry; независимые collect/compute/deliver states; where provider lacks idempotency возможный duplicate помечен, exactly-once не обещается

Evidence: delivery readback/test inbox receipt

### SCH06

7-дневное наблюдение, один failure и recovery; restore из backup

Каждое ожидаемое окно имеет outcome; ≥2 реальные автоматические успешные даты; ошибка/доставка/восстановление проверены; ручной smoke не заменяет окно

Evidence: daily ledger, alert receipt, isolated restore result

### SEC01

Конфигурация, отчёт и логи с тестовыми секретами/ПД; запрет production target

Секреты редактируются, минимизация/retention заданы; host/channel allowlist; регистрация, покупка, подача заявки и production недоступны без нового разрешения

Evidence: security review + negative config tests

### CUR01

originals=0, thresholds=null, calendar absent

Current A2/A4 может приниматься по собственным real samples и repeated runs; historical A3/R05 отдельно BLOCKED. Никакой реальный PASS из synthetic reachability.

Evidence: current-acceptance.json + real current sample manifest

### HIST01

Нет оригиналов протоколов / пять сохранённых цепочек

При originals=0 historical corpus gate BLOCKED. Пять real chains с lot/version/hash/правами — минимум тестового corpus, не достаточность рыночной статистики.

Evidence: results-manifest.json + independent domain receipt

### HIST02

Combined results candidate

A3/R05 только по сохранённым originals, воспроизводимым counts/cohort/denominators/missing; synthetic не закрывает real acceptance.

Evidence: historical-acceptance.json

### INT01

Сведение F01/F02/F03/F10 после обеих коррекций

Record 2.0 integrated with qualification crosswalk, financial_fit, payment.schedule_confirmation, outcome.prices; exact candidate hashes and offline receipts. Independent review/parent acceptance separate.

Evidence: integration-crosswalk.json + candidate/schema hashes + reviewer receipts

### MAP01

Все 44 W03 fixtures + mixed lot + mowing area

Lossless W03→Record 2.0 qualification→W03 for all 44 fixtures, absent optional keys preserved; ITEM/LOT labels, mixed_lot, typed attributes and distinct requirement/capability evidence.

Evidence: qualification-mapping.json + roundtrip receipts per fixture

### FIN01

Аванс подтверждён, капитал/смета/гарантия неизвестны

PAYMENT_MATCH сохраняется, FINANCIAL_FIT NEEDS_REVIEW. Ручная assessment/reference с versioned assumptions, evidence, событиями расходов/поступлений, сроком освобождения обеспечения, ограничением аванса, полной себестоимостью/маржой, пиком и длительностью кассового разрыва. Депозит, стоимость гарантии, номинал отдельно; PASS только с подтверждёнными owner limits/сметой; недоказанное не FAIL.

Evidence: Record 2.0 financial_fit; future financial-assessment/domain receipt; verification-contracts.json wire-only

### FIN02

Payment PASS, operational UNKNOWN, financial NEEDS_REVIEW

Три колонки PAYMENT_MATCH / FINANCIAL_FIT / OPERATIONAL_FIT с отдельными основаниями/evidence; неизвестный капитал не operational PASS и не удаление лота.

Evidence: report column assertions + financial assessment version link

### PRICE01

НМЦК и отличная цена контракта; разная база/НДС; отсутствует первичный evidence

Сохранить обе цены и версии/валюту/НДС/базу/provenance через согласованный F10 DTO; нельзя вычислять снижение при несопоставимости/нулевой базе/неизвестной цене, NA с причиной. Нет side channel.

Evidence: Record 2.0 outcome.prices; verification-contracts.json wire roundtrip; same-lot originals still BLOCKED

### FMT01

Отсутствует зарегистрированный date-time или uri checker; 30 февраля; relative URI

Fail closed startup validation profile, не silent ignore formats; schema draft/checker versions и supported/rejected forms в receipt. Valid timestamp с offset принимается; impossible date/без timezone и malformed/relative URI отклоняются в данном явно ограниченном профиле; IANA zone отдельно S7.

Evidence: format-profile.json + startup/mutation receipts

### BUS01

G4 PASS, owner thresholds null

Expansion BLOCKED/insufficient_evidence; inventory и technical current pilot не блокируются. Нужны owner ниша/география/профиль исполнителя/период, usefulness/min margin/max capital thresholds и evidence трёхосевой воронки/пропусков/затрат ручной проверки. Решение expand/narrow/stop/insufficient_evidence; expand только с подписанным решением и удовлетворёнными thresholds.

Evidence: business-pilot.json + owner decision/version + funnel/cohort/time-cost receipts

### BUS02

Законная сопоставимая выгрузка доступна / недоступна

Если доступна и разрешена — одинаковые query/window/cohort, lots/docs/versions, полнота/качество/ручные затраты и ограничения сопоставимости. Если недоступна — limitation not_available, никаких покупок/регистраций, не blanket blocker technical pilot; нельзя заявлять equivalence.

Evidence: business-pilot.json comparator status + lawful export provenance or unavailability reason

### SEM_S1

S1 positive + isolated negative mutants

каждый evidence ID уникален и каждый ref разрешается; document_version_id ссылается на существующую версию; evidence snapshot принадлежит указанному origin; quote действительно относится к сохранённому hash/locator.

Evidence: semantic-receipts.json#S1; rules/schema/format/fixture/candidate hashes, actual reviewer ID, expected layer and error code

### SEM_S2

S2 positive + isolated negative mutants

CONFIRMED существенные title/customer/lot/budget/quantity/deadline/status/payment/outcome facts имеют field_path + непустые evidence_ids. Array `facts` не позволяет обойти это отсутствием записи; validator сверяет фиксированный перечень populated material paths. Неизвестные значения null, не 0/пустая фраза с CONFIRMED.

Evidence: semantic-receipts.json#S2; rules/schema/format/fixture/candidate hashes, actual reviewer ID, expected layer and error code

### SEM_S3

S3 positive + isolated negative mutants

evidence платежа относится к тому же lot_version_id/applicable procedure document и не superseded. Точная применимость scope проверяется в хранилище. AVAILABLE documents требуют sha256 и доступные bytes; sha соответствует реальным bytes.

Evidence: semantic-receipts.json#S3; rules/schema/format/fixture/candidate hashes, actual reviewer ID, expected layer and error code

### SEM_S4

S4 positive + isolated negative mutants

days_min ≤ days_max; проценты 0..100, CONFIRMED_POSITIVE >0, EXPLICIT_NONE не положительный amount; minor_units/scale/currency consistent; canonical minor_units 0..10^38−1, overflow до commit, проценты 00/00.0 запрещены. Шкала валюты подтверждается справочником. Полный график не означает автоматически сумма долей=100: проверить базу процентов и не смешивать долю этапа/контракта.

Evidence: semantic-receipts.json#S4; rules/schema/format/fixture/candidate hashes, actual reviewer ID, expected layer and error code

### SEM_S5

S5 positive + isolated negative mutants

PASS/FAIL вычисляются только deterministic rule engine, не доверяются adapter decision. PASS требует VERIFIED_LOT_VERSION, полного актуального payment scope, подтверждённых event/unit/term/evidence, отсутствие material conflicts, не stale. PASS_ADVANCE не допускает неизвестного/длинного remainder; PASS_POSTPAY только ≤30 WORKING по каждому применимому этапу, UNKNOWN/CONDITIONAL advance не блокирует независимо подтверждённый полный postpay; schedule_confirmation=INDEPENDENT_COMPLETE с evidence; incomplete/conflicting scope → review. Calendar conversion только с anchor, official calendar evidence/version/counting rule/region; исходный calendar text сохранён.

Evidence: semantic-receipts.json#S5; rules/schema/format/fixture/candidate hashes, actual reviewer ID, expected layer and error code

### SEM_S6

S6 positive + isolated negative mutants

NONE_CONFIRMED settlement требует evidence 100% advance/явного отсутствия остатка. UNKNOWN не трактуется как NONE. securities/treasury UNKNOWN показываются явно и могут требовать operational review; не выдумывать полную пригодность.

Evidence: semantic-receipts.json#S6; rules/schema/format/fixture/candidate hashes, actual reviewer ID, expected layer and error code

### SEM_S7

S7 positive + isolated negative mutants

verified source lot identity → lot.id/version_id not null, number может быть null только при другом подтверждённом native key; deadline.at с timezone+source_text evidence, timezone IANA valid, ambiguous/local unknown → null + REVIEW flag. observed_at не заменяет source_updated_at.

Evidence: semantic-receipts.json#S7; rules/schema/format/fixture/candidate hashes, actual reviewer ID, expected layer and error code

### SEM_S8

S8 positive + isolated negative mutants

initial/award/contract prices сохраняются независимо с evidence/VAT/basis/volume/version; reduction VALUE только verified comparable positive initial; иначе NA, включая C07 reported. financial_fit независим, PASS требует подтвержденных costs/capital/limits/events; requirement и capability evidence раздельны, item scope разрешается, UNKNOWN не отказ. outcomes counts не смешиваются; скрытые companies не выводятся из application count. Валидировать неотрицательность и source-specific отношения только при сопоставимом protocol stage; нет универсального submitted=admitted+rejected без доказательства.

Evidence: semantic-receipts.json#S8; rules/schema/format/fixture/candidate hashes, actual reviewer ID, expected layer and error code

### SEM_S9

S9 positive + isolated negative mutants

удаление source_item не отменяет canonical procedure; запись не показывать как current verified после explicit source deletion без проверки семантики.

Evidence: semantic-receipts.json#S9; rules/schema/format/fixture/candidate hashes, actual reviewer ID, expected layer and error code

### ARCH_AC01

R03 

R03 | оператор с двумя секциями: list public, docs AUTH_REQUIRED → registry/read report | разные stable IDs/parent; карточки/результаты NOT_TESTED, не VERIFIED_PUBLIC по наследству

Evidence: architecture-receipts.json#AC01; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC02

R03 

R03 | HTTP200 содержит login или только homepage → probe | card ACCESS_AUTH/NOT_TESTED соответственно; 0 confirmed cards; не платность без pricing evidence

Evidence: architecture-receipts.json#AC02; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC03

R02 

R02 | один lot/version, текст «аванс не предусмотрен», final 30 рабочих дней с акта | advance EXPLICIT_NONE, max=30 WORKING, ACT_SIGNED, PASS_POSTPAY при complete scope

Evidence: architecture-receipts.json#AC03; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC04

R02 

R02 | то же, 31 рабочий день | FAIL, не округление до 30

Evidence: architecture-receipts.json#AC04; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC05

R02 

R02 | «аванс 20%, остаток 80% в 45 рабочих дней» | amount/percent advance сохранён; remainder=45; NEEDS_REVIEW + MIXED_LONG_REMAINDER, не PASS_ADVANCE

Evidence: architecture-receipts.json#AC05; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC06

R02 

R02 | «аванс возможен по согласованию», без точного final | CONDITIONAL + UNKNOWN final → NEEDS_REVIEW, положительный аванс не inferred

Evidence: architecture-receipts.json#AC06; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC07

R02 

R02 | полный 100% advance до поставки, явно нет остатка; все clauses подтверждены | CONFIRMED_POSITIVE + NONE_CONFIRMED → PASS_ADVANCE; event/срок аванса показаны

Evidence: architecture-receipts.json#AC07; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC08

R02 

R02 | final 30 календарных дней, неизвестен anchor/calendar | original CALENDAR сохранён; NEEDS_REVIEW, не 30 WORKING

Evidence: architecture-receipts.json#AC08; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC09

R02 

R02 | calendar term + известная дата/регион/официальный календарь/counting rule | derived result воспроизводится с calendar_version; original unchanged; при отсутствии любого input → REVIEW

Evidence: architecture-receipts.json#AC09; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC10

R02 

R02 | срок поставки 10 дней, payment текста нет | delivery отдельно; payment UNKNOWN/NEEDS_REVIEW, не PASS

Evidence: architecture-receipts.json#AC10; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC11

R02 

R02 | 7 рабочих дней после акта И счета, приёмка до 20 дней | event COMPOSITE, оба conditions и acceptance отдельно; не 7 дней от поставки

Evidence: architecture-receipts.json#AC11; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC12

R02/R05 

R02/R05 | аванс из lot1/v1, target lot2/v2 либо document superseded | reject evidence linkage; target REVIEW, никаких процентов из соседнего лота

Evidence: architecture-receipts.json#AC12; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC13

R04 

R04 | два source items с verified извещением namespace+lot1, третий same notice lot2 | 2 canonical lots, 3 origins сохранены; repeat ingest не увеличивает canonical count

Evidence: architecture-receipts.json#AC13; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC14

R04 

R04 | совпали ИНН/сумма/title, но нет verified identifiers | CANDIDATE links; две записи до review, не merge

Evidence: architecture-receipts.json#AC14; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC15

R04 

R04 | карточка без lot number/native key | procedure-level UNRESOLVED; number null, не fabricated lot1; payment REVIEW

Evidence: architecture-receipts.json#AC15; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC16

R04 

R04 | одинаковый doc URL, bytes поменялись | две immutable document_versions, hash различается; change event один; старый assessment не current

Evidence: architecture-receipts.json#AC16; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC17

R04 

R04 | один payload повторён, после него новая parser_version | ноль новых semantic source changes при exact replay; отдельный parse result допустим; provenance версий сохранён

Evidence: architecture-receipts.json#AC17; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC18

R04/A4 

R04/A4 | crash до страницы transaction commit | checkpoint неизменён; replay сохраняет один набор items/changes/jobs

Evidence: architecture-receipts.json#AC18; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC19

R04/A4 

R04/A4 | crash после commit до ack, lease истёк; old worker пишет | replay idempotent; stale fencing token отклонён; checkpoint не откачен/продвинут старым worker

Evidence: architecture-receipts.json#AC19; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC20

R04 

R04 | страница2 упала после успешной page1 из трёх | page cursor page1 допустим; completed window watermark прежний; run PARTIAL, недостающее retry

Evidence: architecture-receipts.json#AC20; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC21

R04 

R04 | карточки durable, document fetch pending | list watermark только с durable child jobs; docs incomplete, related payment REVIEW; downstream doc checkpoint не advanced

Evidence: architecture-receipts.json#AC21; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC22

R04 

R04 | 429 + Retry-After, затем success; AUTH на другом source | retry не раньше Retry-After, capped budget/jitter; AUTH не loop; здоровый источник продолжается

Evidence: architecture-receipts.json#AC22; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC23

R04/A4 

R04/A4 | источник A complete empty, B NETWORK, C not attempted | все три в denominator; A COMPLETE_EMPTY, B FAILED, C NOT_ATTEMPTED; не «нет закупок»/SUCCESS

Evidence: architecture-receipts.json#AC23; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC24

R04 

R04 | изменён query filter или adapter ordering, resume старого cursor | mismatch rejected/explicit reconciliation; старый watermark не применяется к новому scope

Evidence: architecture-receipts.json#AC24; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC25

R04 

R04 | backdated modification вне overlap | periodic reconciliation обнаруживает; если source не позволяет exhaustive read — coverage limitation явно, не guarantee

Evidence: architecture-receipts.json#AC25; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC26

R05 

R05 | протокол даёт 5 заявок, личности скрыты | applications_submitted=5, distinct_companies=null; нет 5 выдуманных компаний и 1/5 win probability

Evidence: architecture-receipts.json#AC26; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC27

R04 

R04 | money 9007199254740993 minor units, leading-zero external ID | exact string roundtrip; нет float/JS rounding/normalization IDs

Evidence: architecture-receipts.json#AC27; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC28

R04/A5 

R04/A5 | Mac спал при scheduled_for; затем wake/retry | один catch-up run с original schedule, lateness видна; не claim 24/7; hosted real E2E отдельно

Evidence: architecture-receipts.json#AC28; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC29

R04/A5 

R04/A5 | report сохранён, delivery упала после remote accept без receipt | report/outbox durable; retry dedup где поддержан; ambiguous delivery честно, не exactly-once promise

Evidence: architecture-receipts.json#AC29; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC30

security/legal 

security/legal | unknown URL redirect на private IP, zip bomb, документ с prompt injection | private fetch/oversize blocked, документ только данные; no code execution/secrets leak

Evidence: architecture-receipts.json#AC30; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC31

auth 

auth | unauth GET evidence, read-only POST retry, review stale version | 401,403,409 соответственно; auth не путается с RBAC; raw bytes private

Evidence: architecture-receipts.json#AC31; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC32

alternatives 

alternatives | лицензированная выгрузка не содержит лоты/версии/docs | adapter отмечает missing; не заявлять A2/A4 или equivalence; stop/review contract or direct sample

Evidence: architecture-receipts.json#AC32; candidate/fixture/profile hashes + commands/outputs + independent reviewer ID; real evidence where required

### ARCH_AC33

AC33 Record 2.0 positive/negative oracle

| Все 44 expected W03 → Record 2.0 → expected равны, включая отсутствующие optional keys; mixed lot/item scopes и площадь/проходы/workload раздельны

Evidence: architecture-receipts.json#AC33; offline wire evidence is partial, future semantic/product receipt required

### ARCH_AC34

AC34 Record 2.0 positive/negative oracle

| PASS_ADVANCE + unknown capital → financial NEEDS_REVIEW; неподтверждённый financial PASS отвергнут; deposit/fee/nominal раздельны

Evidence: architecture-receipts.json#AC34; offline wire evidence is partial, future semantic/product receipt required

### ARCH_AC35

AC35 Record 2.0 positive/negative oracle

| Полная независимая postpay30 + UNKNOWN/CONDITIONAL advance → PASS_POSTPAY; incomplete/conflict/31 не PASS; mixed45 → NEEDS_REVIEW

Evidence: architecture-receipts.json#AC35; offline wire evidence is partial, future semantic/product receipt required

### ARCH_AC36

AC36 Record 2.0 positive/negative oracle

| positive percent-only 0/0.0/00/00.0 отклонены; 0.01 accepted; 10^38−1 accepted/10^38 rejected; exact 9007199254740993 и external 00001 roundtrip

Evidence: architecture-receipts.json#AC36; offline wire evidence is partial, future semantic/product receipt required

### ARCH_AC37

AC37 Record 2.0 positive/negative oracle

| initial/award/contract prices roundtrip; zero/unknown/incomparable/reported initial или contract → reduction NA; C07 без оригинала не статистика

Evidence: architecture-receipts.json#AC37; offline wire evidence is partial, future semantic/product receipt required

### ARCH_AC38

AC38 Record 2.0 positive/negative oracle

| PP675 effective dates и supersedes; сбор вне места последующих операций отдельно от transport IV, V/unknown/historical; не выводить общий допуск

Evidence: architecture-receipts.json#AC38; offline wire evidence is partial, future semantic/product receipt required

## external_blockers

```json

[
  {
    "id": "B01",
    "name": "Independent final review, parent acceptance, source selection and implementation authorization outstanding",
    "blocks": [
      "T01",
      "T02"
    ],
    "owner": "COORD",
    "unblock": "Integrated Record 2.0 candidate exists; parent must obtain independent review and accept exact hashes; implementation needs separate authorization."
  },
  {
    "id": "B02",
    "name": "Owner business thresholds/profile absent",
    "blocks": [
      "T21"
    ],
    "owner": "OWNER",
    "unblock": "Owner задаёт нишу/географию/профиль/период, полезность/маржу/капитал; только T21 expansion. Не блокирует inventory, direct payment rules, topic или UNKNOWN financial assessment."
  },
  {
    "id": "B03",
    "name": "Оригиналы протоколов/results corpus недоступны",
    "blocks": [
      "T03R"
    ],
    "owner": "COORD",
    "unblock": "Не менее пяти разрешённых сохранённых цепочек с originals, lot/version/evidence; иначе HIST01/A3 BLOCKED, не synthetic PASS."
  },
  {
    "id": "B04",
    "name": "Правомерность автоматизированного сбора, квоты и API условия",
    "blocks": [
      "T13",
      "T14"
    ],
    "owner": "SEC_REVIEW",
    "unblock": "Источник условий и допустимый режим; недоступность среды != обязательная платность; расходы только отдельным решением"
  },
  {
    "id": "B05",
    "name": "Официальный календарь конкретного года/региона отсутствует",
    "blocks": [
      "T19"
    ],
    "owner": "RULES",
    "unblock": "Только T19 conversion. Direct WORKING и подтверждённый advance не ждут календаря; отсутствие timezone конкретной записи → её REVIEW, не global block."
  },
  {
    "id": "B06",
    "name": "Сопоставимый historical cohort/denominators не подтверждены",
    "blocks": [
      "T12"
    ],
    "owner": "DOMAIN_REVIEW",
    "unblock": "Domain подтверждает пригодность cohort/missing для заявленных метрик; это не owner business thresholds. Без originals всё равно BLOCKED."
  },
  {
    "id": "B07",
    "name": "Не выбраны host/timezone/time/channel, нет разрешения пилотного scheduler",
    "blocks": [
      "T14",
      "T15",
      "T16"
    ],
    "owner": "OWNER",
    "unblock": "Отдельное разрешение на non-production пилот, работоспособный host и тестовый destination; сон Mac не 24/7"
  },
  {
    "id": "B08",
    "name": "Privacy/хранение/оператор ПД и секреты/доставка",
    "blocks": [
      "T14",
      "T15",
      "T16"
    ],
    "owner": "SEC_REVIEW",
    "unblock": "Объём ПД, operator/retention/host jurisdiction и канал проверены; production остаётся запрещённым независимо от пилотного PASS"
  },
  {
    "id": "B03C",
    "name": "Current originals/access/storage не подтверждены",
    "owner": "COORD",
    "unblock": "Разрешённые реальные current list/card/payment docs для A2/A4; не требуются historical protocols.",
    "blocks": [
      "T13"
    ]
  },
  {
    "id": "B09",
    "name": "Нет business observation evidence",
    "owner": "OWNER",
    "unblock": "Наблюдаемая воронка, missing и трудозатраты для agreed period/queries; G4 uptime не заменяет это.",
    "blocks": [
      "T21"
    ]
  }
]

```

## gates

```json

[
  {
    "id": "G1",
    "requires_tasks": [
      "T01",
      "T02",
      "T03"
    ],
    "decision": "Contract + current/synthetic oracle; no historical corpus prerequisite; no implementation permission inferred."
  },
  {
    "id": "G1R",
    "requires_tasks": [
      "T03R"
    ],
    "decision": "Real historical corpus only; originals=0 BLOCKED."
  },
  {
    "id": "G2",
    "requires_tasks": [
      "T04",
      "T05",
      "T06",
      "T07",
      "T08",
      "T09",
      "T10",
      "T17",
      "T18"
    ],
    "decision": "Offline current technical slice; not real A2/A4, API acceptance or calendar conversion."
  },
  {
    "id": "GCURRENT",
    "requires_tasks": [
      "T13"
    ],
    "decision": "Current real A2/A4 accepted separately; A3/R05 can remain BLOCKED."
  },
  {
    "id": "GCALENDAR",
    "requires_tasks": [
      "T19"
    ],
    "decision": "Only calendar conversion."
  },
  {
    "id": "G3",
    "requires_tasks": [
      "T03R",
      "T11",
      "T12",
      "T20"
    ],
    "decision": "Historical metrics/A3/R05; never accepted from current success."
  },
  {
    "id": "G4",
    "requires_tasks": [
      "T14",
      "T15",
      "T16"
    ],
    "decision": "Observed permitted current daily pilot/A5; no automatic expansion."
  },
  {
    "id": "GEXPANSION",
    "requires_tasks": [
      "T21"
    ],
    "decision": "Business evidence + owner thresholds + explicit expand decision + scope authorization; optional lawful comparator. narrow/stop/insufficient_evidence do not permit adapter expansion."
  }
]

```

## semantic_validation_profile

```json

{
  "status": "planned_pending_implementation",
  "placement": "wire + semantic before validated durable assessment/current promotion; raw/quarantine not current",
  "format_policy": "Explicit registered date-time and uri checkers required; missing checker is startup/config failure. Version/allowed forms and negative self-tests in profile receipt; no assumption default FormatChecker checks formats. This correction script checks the plan, not these formats.",
  "negative_oracle": [
    "duplicate evidence ID",
    "dangling evidence/document ref",
    "wrong origin snapshot ownership",
    "quote/hash/locator mismatch",
    "AVAILABLE without verified bytes/hash",
    "populated material fact omitted from facts",
    "foreign/superseded lot or inapplicable procedure document",
    "days_min > days_max",
    "31 WORKING PASS_POSTPAY",
    "RUB scale=6",
    "percent 0/0.0/00/00.0 with no positive amount",
    "money storage boundary and overflow + exact 9007199254740993",
    "NONE_CONFIRMED without evidence",
    "invalid IANA timezone/ambiguous local deadline",
    "hidden companies inferred from submitted count",
    "deleted source item silently current"
  ],
  "rules_version": "Record 2.0 / contracts/planner-handoff.md S1–S9",
  "format_profile_evidence": "format-profile.json + verification-contracts.json; future runtime startup receipts separately",
  "receipt_fields": [
    "rule_id",
    "criterion_id",
    "candidate_hash",
    "schema_hash",
    "rule_version",
    "format_profile_hash",
    "fixture_hash",
    "expected_layer",
    "actual_layer",
    "error_code",
    "actual_author_id",
    "actual_reviewer_id",
    "evidence_paths"
  ]
}

```

## reachability_model

```json

{
  "meaning": "Potential executability given prerequisite completion, NOT completion/acceptance. Offline plan simulation only. All implementation still unauthorized.",
  "scenario_conditions": {
    "originals": 0,
    "thresholds": null,
    "calendar_present": false
  },
  "unavailable_blockers": [
    "B02",
    "B03",
    "B05",
    "B06",
    "B09"
  ],
  "counterfactual_cleared_blockers": [
    "B01",
    "B03C",
    "B04",
    "B07",
    "B08"
  ],
  "required_assumptions": "Counterfactual only: future independent acceptance/implementation permission, lawful current samples and host/channel/privacy approvals. None granted by packaging.",
  "actual_unresolved_blockers": [
    "B01",
    "B02",
    "B03",
    "B04",
    "B05",
    "B06",
    "B07",
    "B08",
    "B03C",
    "B09"
  ]
}

```

## estimates

```json

{
  "label": "оценки, не срок/цена/обещание",
  "original_total_hours": [
    160,
    320
  ],
  "corrected_total_hours": [
    202,
    404
  ],
  "method": "Сумма всех task ranges; дополнительные tasks conservatively additive, старые диапазоны не уменьшены после разделения. Возможен overlap, уточнить после DTO integration. Один адаптер/текстовые документы; ожидание/наблюдение/новые итерации не включены."
}

```

## integration_obligations

```json

[
  {
    "finding": "F01",
    "status": "integrated_candidate_not_closed",
    "tasks": [
      "T02",
      "T07",
      "T10"
    ],
    "criterion": "MAP01",
    "crosswalk_ids": [
      "AC33"
    ],
    "evidence": "integration-crosswalk.json; verification-contracts.json; verification-plan.json",
    "parent_closure": false
  },
  {
    "finding": "F02",
    "status": "integrated_candidate_not_closed",
    "tasks": [
      "T02",
      "T18",
      "T10"
    ],
    "criterion": "FIN01",
    "crosswalk_ids": [
      "AC34"
    ],
    "evidence": "integration-crosswalk.json; verification-contracts.json; verification-plan.json",
    "parent_closure": false
  },
  {
    "finding": "F03",
    "status": "integrated_candidate_not_closed",
    "tasks": [
      "T02",
      "T06",
      "T17"
    ],
    "criterion": "SEM_S5",
    "crosswalk_ids": [
      "AC35"
    ],
    "evidence": "integration-crosswalk.json; verification-contracts.json; verification-plan.json",
    "parent_closure": false
  },
  {
    "finding": "F07",
    "status": "integrated_candidate_not_closed",
    "tasks": [
      "T02",
      "T04",
      "T17"
    ],
    "criterion": "ARCH_AC36",
    "crosswalk_ids": [
      "AC36"
    ],
    "evidence": "integration-crosswalk.json; verification-contracts.json; verification-plan.json",
    "parent_closure": false
  },
  {
    "finding": "F08",
    "status": "integrated_candidate_not_closed",
    "tasks": [
      "T02",
      "T04",
      "T17"
    ],
    "criterion": "ARCH_AC36",
    "crosswalk_ids": [
      "AC27",
      "AC36",
      "S4"
    ],
    "evidence": "integration-crosswalk.json; verification-contracts.json; verification-plan.json",
    "parent_closure": false
  },
  {
    "finding": "F09",
    "status": "integrated_candidate_not_closed",
    "tasks": [
      "T07"
    ],
    "criterion": "ARCH_AC38",
    "crosswalk_ids": [
      "AC38"
    ],
    "evidence": "integration-crosswalk.json; verification-contracts.json; verification-plan.json",
    "parent_closure": false
  },
  {
    "finding": "F10",
    "status": "integrated_candidate_not_closed",
    "tasks": [
      "T02",
      "T11",
      "T12"
    ],
    "criterion": "PRICE01",
    "crosswalk_ids": [
      "AC37"
    ],
    "evidence": "integration-crosswalk.json; verification-contracts.json; verification-plan.json",
    "parent_closure": false
  }
]

```

## review_protocol

```json

{
  "states": [
    "assigned",
    "running",
    "prepared",
    "reviewed",
    "accepted",
    "published"
  ],
  "per_criterion": [
    "verified",
    "failed",
    "blocked",
    "not_tested"
  ],
  "receipt_fields": [
    "task_id",
    "criterion_id",
    "actual_author_id",
    "actual_reviewer_id",
    "candidate_revision_or_hash",
    "fixture_manifest_hash",
    "environment",
    "evidence_paths",
    "verdict",
    "residuals"
  ],
  "rules": [
    "Автор не независимый reviewer своей задачи; QA-owned oracle проверяет DOMAIN_REVIEW, не тот же QA",
    "Роли не означают уже запущенных агентов; назначения реальных identity выполняет координатор",
    "Corrections в отдельной копии; новый hash требует affected re-review",
    "Координатор принимает только объединённый проверенный snapshot; shared files интегрируются последовательно",
    "Никакой task здесь не implemented/reviewed/accepted: это backlog"
  ]
}

```

## expansion_policy

```json

"G4 не разрешает новые adapters. Требуется GEXPANSION и owner expand decision в существующих границах/отдельной авторизации; неизвестные thresholds → BLOCKED. Inventory allowed. Comparator only if lawful available, unavailable is limitation, never purchase/register requirement."

```

## Риски

Нет current samples — A2/A4 BLOCKED. Нет оригиналов протоколов — A3/R05 BLOCKED. Нет наблюдаемого разрешённого scheduler/delivery — A5 BLOCKED. Нет owner thresholds/business observations — expansion BLOCKED. Нет календаря — только conversion BLOCKED; WORKING branch не блокируется. Независимая квалификация не зависит от payment; unknown finance сохраняется как NEEDS_REVIEW. Profile/wire PASS не подтверждает факты, SQL roundtrip или реализацию semantic engine.
