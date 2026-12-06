# Follow-up 13 — четыре направления: результаты и остатки

## Граница этой сверки

Сверка параллельной волны по поручению владельца от 2026-12-06. Основа — опубликованный `f1e120849ed75daa59769398d766ef3b6a95dfcf`; новое разрешение касается параллельной подготовки четырёх независимых направлений, отдельных ревью и последующей проверенной публикации. Оно не расширяет доверие папки, права на клиентские файлы, расходы или допуск native-запусков.

**Не все четыре runtime-интеграции завершены.** Документы и offline-компонент ниже не заменяют настоящую работу Figma, новой сессии Codex IDE или Herdr. Прежние принятые библиотеки, роли и CI не переоткрываются ради этой волны.

Источники требований: [FOLLOWUP-PLAN](FOLLOWUP-PLAN.md), [последовательное ТЗ](SEQUENTIAL-CLOSURE-TZ.md), [предыдущая приёмка](followup-12-offline-ci-acceptance.md). Старое требование выполнять направления только последовательно заменено новым явным разрешением параллельной подготовки; интеграция общей дельты и публикация остаются последовательными.

## Результат по направлениям

| Направление | Подтверждено | Что НЕ завершено |
|---|---|---|
| W1 — Figma | MCP был штатно подключён; реальный authenticated `whoami` прошёл. Подготовлен [bounded Figma handoff](../../../core/figma-pilot-handoff.md), достижимый из существующего [code-video contract](../../../core/code-video-handoff.md). Exact two-document source delta прошла отдельное независимое ревью. | В последующей исполняющей сессии callable Figma schemas не выданы. Новый файл, structured edit, node readback, export и просмотр реального Figma output не выполнены. Это не доказательство отозванной авторизации. |
| W2 — Codex IDE | Установленный extension и его bundled binary, публичная schema, private parser positive/negative, две role MD/TOML пары и два host-side library lookup проверены. Отдельное независимое ревью приняло только bounded preflight. Production source/config delta отсутствует. | Новый native thread, automatic-context provenance, registered-role child, native lookup receipts и effective auth/permissions/hooks не наблюдались. Запрет владельца менять folder trust остаётся. |
| W3 — motion/product | Независимо восстановлен точный принятый Stroymat B; selected offline regressions и source/content controls прошли. Независимое ревью подтвердило NO_CHANGE: brief требует чтения характеристик и перехода к прайсу, а не новой drag/timeline функции. | Новая engine-интеграция для B не нужна и не внедрялась. Новая browser/a11y/physical/client сертификация не заявляется. Для другого consumer нужна конкретная существующая операция и разрешённая область изменений. |
| W4 — Herdr | Подготовлен [UNARMED offline guest component](herdr-guest-offline-0.1.23-v1/README.md): synthetic admission, no-resume/ledger-reentry/live-holder split, actual input-byte pin и дедупликация SQLite-эффекта. После независимого REQUEST_CHANGES выполнена новая correction R1/R2 с publishable regression tests. | Native transport, host authorization wiring, OSC parser/emission/registration отсутствуют в реализации. Ни core/holder, ни VM/SSH/service не запускались. Native R9 не принят. |

## Herdr: сохранённые ошибки и исправленная ревизия

Первый four-file candidate получил независимый **REQUEST_CHANGES**, несмотря на четыре passing component tests:

1. **R1 — source/output overlap:** output мог совпадать с деревом source/dependency либо быть его предком/потомком. В disposable source copy создавалась DB.
2. **R2 — непроверенный bytecode:** правильный SHA Python source не связывал исполняемый dependency; `SourceFileLoader` мог читать заранее подготовленный `.pyc`, в том числе под `-I -B`.

Correction изменяет только guest contract, tests и узкое описание; carried ledger остаётся побайтно прежним. Output теперь проверяется на canonical disjointness с обоими защищёнными roots до dependency execution/DB writes; ledger bytes читаются один раз, проверяются и исполняются без cache lookup. В publishable suite шесть methods, включая overlap и normal/optimized TESTONLY cache regressions. Исполнитель сохранил настоящий RED и получил шесть PASS normal и шесть PASS `-O`; отдельно проверил strict-applied full/delta trees. Это повторения шести methods, не двенадцать уникальных contracts и не native evidence.

Exact corrected source hashes:

- `guest_contract.py`: `4b48e65cce5aa790bd2607ba169e8379f64c90db53f6d89e6d68a87249f33424`
- `test_guest_contract.py`: `ea5723055b77bb552d14c45b285af489bffe1b185bedfa942a3a6ee36e62364c`
- `ledger_0122.py`: `894f8b362037c997b9bd091734434ed2e1bcde44875543329cff602c7130cc91`
- `README.md`: `1158af101fa237abdc8860e607c6038d1786352fdfa0e685569e2cfa7bb33506`

Старый rejected packet/отрицательные receipts не переписываются. Допуск именно исправленных hashes требует свежего независимого review, затем coordinator verification общей prospective tree. Ни self-check, ни наличие этого документа не закрывают acceptance gate. Фактические review/gate/publication/CI результаты фиксируются координатором отдельно; публикация не должна использовать rejected hashes.

## Что сохраняется без повторного внедрения

- Ядро Friday, main routes, Taste 141 record, существующие 46 ролей, Impeccable/Kowalski, brand/MASTER и safety/rights gates не заменяются.
- Stroymat B — ранее принятый private pilot, не deployment. Его утверждённые bytes и ограничения не изменены.
- Canva create/readback/export/PNG technical pilot проверен отдельно. Владелец оценил дизайн как слабый и поручил оставить как есть. Это сохранение черновика, не aesthetic acceptance, не новый эталон и не разрешение на новые генерации. Для будущего дизайна нужны существующие specialist/skill routes и конкретный brief/MASTER.
- Remotion encoded-file evaluation и ранее принятые source/offline tests сохраняются; новые render/playback/A-B allowance и commercial eligibility не следуют из этой волны.
- Bounded R5 reference/integration acceptance сохраняется отдельно от более широких native/physical/client ограничений. Израсходованный canonical runtime budget не возобновлялся.

## Конкретное остаточное ТЗ

1. **Figma:** обеспечить выдачу уже подключённых MCP tools в исполняющей сессии через поддерживаемый runtime discovery; не повторять OAuth автоматически и не обходить это ручным MCP/REST/cookie маршрутом. Затем actual schemas → authenticated read/rights/private destination → ровно один разрешённый draft → native editable layout/edit → exact node readback → export/vision → независимое review результата. View seat сам по себе не доказывает ни возможность, ни невозможность записи.
2. **Codex IDE:** до новой сессии разрешить native interaction и конфликт strict no-checkout-writes с возможными lifecycle `.codex/.runtime`/`.codex/sessions`/lint-cache writes. Запрет folder trust остаётся действующим; не отключать hooks/sandbox или менять профиль/проект ради обхода. Только после допустимого prerequisite admission — один двухфазный local smoke с provenance до явно подсказанных reads, native registered role и library receipts.
3. **Motion:** не добавлять функции в B ради использования engine. Реальное следующее внедрение возможно только для конкретного назначенного consumer и требуемой операции/дефекта; прежние source tests не сертифицируют произвольные браузеры, устройства или screen reader.
4. **Herdr:** выбрать и отдельно разрешить существующую disposable Linux guest OS без host sharing/секретов. Custom private XDG runtime по audited source исключает выбранный systemd-manager route, но не является sandbox. Затем требуется настоящая native adapter/OSC wiring реализация и отдельный lifecycle/recovery/duplicate-delivery pilot. Старый macOS launchd/global `/tmp` blocker не снят.
5. **Публикация:** принять точный объединённый owned payload и затронутую dependency closure, выполнить необходимые проверки, сохранить чужой dirty checkout, прочитать обратно remote commit/tree и проверить CI именно опубликованного SHA. Исторический GREEN на `f1e12084` не является CI этой новой дельты. Private screenshots, account IDs, signed URLs, transcripts и frozen исследовательские packets в Git не включаются.

## Evidence и независимость

W1 independent source review: `7f981e95be1c6181bf40c022505c18e95a0974bcdf0f5295888fba20cef62062`; W2 preflight review: `75e03ec675fcf2add09be235ddf0b1e8b9bdf8301131d19a02e3e9f6880df2f4`; W3 NO_CHANGE review: `5b905bbf3a49d1191218ee38f63e0192f8fda3047bab0e0cebd82e4c4ea8e9d0`. Исходный W4 rejection bound manifest: `89c0ee46292dafca7c8064cdb860e45880563ed3c69e2dd75ba71592f1372cdf`; corrected implementation bound manifest: `716720efab7972d46cae0b8fc9574924aaa0a52afff1024f75c5c2fc511148d2`. Это разные identities и разные ограниченные объекты review, не четыре подтверждённых native integrations. Исправленная W4 ревизия и общая публикация требуют собственных независимых verdicts.
