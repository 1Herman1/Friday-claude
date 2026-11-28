# Итоговая сверка design rollout и остаточное ТЗ

## Граница итога

База Friday сохранена: Impeccable/Kowalski и действующие safety gates не заменены. Taste141 полных записей и main routes, исправления lint/MASTER/source-freshness, surface/motion contracts и настоящий GitHub CI сохранены. Ни auth/owner/rights/device gate, ни native execution не объявляются выполненными по одним unit tests. Чужие dirty изменения не опубликованы/не откатывались.

Сверка охватывает все9 пунктов FOLLOWUP-PLAN. COMPLETE ниже всегда ограничен явно названным объектом. Пять пунктов завершены в указанном scope, четыре остаются частичными/заблокированными. Это не all-green по исходным внешним acceptance criteria.

| ID | Состояние | Требование | Проверенное / оставшееся |
|---|---|---|---|
|r1|COMPLETE|F1/F2/source-freshness|Published fixes; clean regression and source notices retained.|
|r2|COMPLETE|Design regression CI|Exact be14f8e run46165120570 SUCCESS124Python/93Node/strictTS/SSR/motion, real artifact readback.|
|r3|COMPLETE_PRIVATE|Stroymat before/after|Owner selected B; private visual pilot accepted, not deployment/blanket asset rights.|
|r4|BLOCKED|Native Codex IDE|Restricted Mode; native input approval withdrawn, no fresh thread/tool execution.|
|r5|PARTIAL|Product motion/a11y/browser|Accepted B applicable checks and standalone reference40PASS/2nativehiddenNC; shared inertia harness fixed/published; no physical/client/Simba acceptance.|
|r6|BLOCKED|Figma/Canva|Both standard cards deadline/not_connected; no draft edit/readback/export. Do not retry without fresh owner request.|
|r7|COMPLETE_EVALUATION|Remotion|Real nativeSDK6s180frames1280x720H26430fpszeroaudio;8tests/strict/decode+indep/React; originalclipdelivered; no smooth/commercial/deploy certification.|
|r8|COMPLETE_BOUNDED|Specialized roles|46existing roles;3extended, MD/TOML/config/CODEX+loader contracts and real adaptedHermesrender; independentbrand/design PASS privateutility, not nativeIDE.|
|r9|PARTIAL_BLOCKED|Herdr|Signedofficialhc0.1.22/version verified; startupunsafeunderprivate-prefix scope. OfflineSQLite5tests only; native lifecycle/duplicate callbacks unexecuted.|

## Фактическая проверка и источники

- Последний подтверждённый CI на момент сверки: [46165120570](https://github.com/1Herman1/Friday-claude/actions/runs/46165120570), exact`be14f8ec6a35f87889d6aa8becbc729343ba5489`,124Python/93Node/strictTS/SSR/motion, все шаги. Artifact15271606787 скачан:18JSON/9receipts=6PASS+3настоящих ожидаемых негативных FAIL; четыре live-release фазы/история того же документа проверены. Не выдавать эту матрицу за Remotion/Herdr/Figma/native-IDE CI.
- `followup-07-shared-inertia-linux-acceptance.md`, `followup-09-specialized-acceptance.md`: точные SHA, source bounds, review/readback. Исторические CI FAIL46148496572 и46158627504 сохранены. Shared acquisition исправляет наблюдавшийся нулевой release; подготовка≤3 жестов с логами, зависимые assertions не повторяются. Старые1px/800ms/cleanup guards не ослаблены.
- `followup-08-remotion-acceptance.md`: реальный MP4 SHA58e042eb087f783a75aeb2e72de2f6fa5c9388e220d8e1e6348e8d4e6dffeaa4. Отдельные8 tests/strict/ffprobe/full decode и независимый рендер; не часть124/93CI. Закодированные30fps не равны плавной презентации.
- `followup-10-herdr.md`, `herdr-pilot/review-packet.json`: официальный archive/hash/signature/version и5offline fixture tests, не запуск native hc core. `PARTIAL_NATIVE_START_BLOCKED` остаётся реальным блокером. Это не проверка persistence и не отказ permission-карточки.

## Что получилось хуже / что сознательно не запускалось

1. В старом motion harness были хрупкие timing предпосылки. Linux дважды обнаружил нулевую инерцию в разных фазах; исправлена общая подготовка, не сделан rerun-until-green. Новая матрица зелёная на named SHA, не универсальная гарантия всех задержек.
2. Headless MP4 playback достигал конца, но замеры57/180,83/180 и115/180 dropped frames не подтверждают smooth30Hz. Причина performance отдельно не установлена; удачным повтором эти замеры не заменены.
3. Herdr0.1.22 macOS bootstrap использует launchd/жёсткий/tmp/cross-session cleanup даже для прямого serve. HOME/XDG/TMP недостаточно для заданного scope; запуск остановлен до создания core/holders/службы. Отдельный fixture ledger не заменяет интеграцию.
4. Native IDE и Figma/Canva остановлены настоящими доступами/permission limits. Не извлекались credentials и не обходились trust/auth gates.

## Краткое остаточное ТЗ — следующий этап

### A. Реальные доступы
- При новом явном запросе владельца восстановить штатное доверие/допуск native input в Friday IDE; открыть свежую Codex thread, наблюдать действующие инструкции/role reads и bounded task/tool execution. CLI login/extension/static parity не засчитывать за IDE.
- Отдельно авторизовать Figma и Canva штатными средствами; после этого isolated draft → bounded structured edit → exact readback → actual export/download/visual review. Не повторять истёкшие карточки автоматически и не просить секреты в чате.

### B. Продуктовое, а не fixture-внедрение
- Выбрать конкретный разрешённый клиентский consumer и применимый scope. Проверить native hidden-page переходы поддерживаемым способом, physical touch/pen cancellation, screen-reader/keyboard/focus и runtime Simba, если этот клиент входит в задачу. Не добавлять drag в статический Stroymat B ради демонстрации.
- Owner B acceptance остаётся приватным направлением. Перед реальной выкаткой отдельно проверить конкретные media/font rights и клиентский MASTER; не считать наличие/общедоступность файла blanket правами. Новые media/сайт пока не публиковались.

### C. Remotion production gate
- Если нужен production playback, измерить реальную презентацию/decoder/GPU/readiness на согласованном окружении, не подменять encoded fps счётчикомsmoothness. Уточнить коммерческую применимость лицензии для команды/использования; current exemption — только noncommercial evaluation. Перед untrusted/shared use усилить checksum/no-follow/freshness в annotation helpers. Автономный paid render/deploy/масштаб не разрешён этим итогом.

### D. Herdr native pilot
- Получить upstream-supported no-launchd/no-global-cleanup startup, включая restart, либо отдельно разрешённый настоящий изолированный OS host/account/VM. Перепроверить exact release/bootstrap/holder paths перед запуском.
- Затем настоящие hc job/terminal IDs/PID+fresh heartbeat, disconnect/reconnect, core restart, separate keep/holder-loss fresh-shell recovery, OSC status/wait/exit, duplicate delivery и useful readonly Friday validator. Реальный cleanup собственных процессов/socket. OS reboot/sleep, security sandbox и universal exactly-once не заявлять без отдельной проверки.
- Friday/Джарвис остаётся координатором; Herdr только опционально исполняет/показывает задания. Новая LLM-роль для одного пакета не нужна.

## Память и публикация

Решения и evidence находятся в rollout ledger/коде GitHub. Повторяемые процедуры сохранены в skills Friday/systematic-debugging, а не забивают глобальную память временными run IDs. Частный диалог, бинарники, зависимости, токены и terminal histories не публикуются. Финальная публикация этой сверки требует точного own-only candidate, независимой проверки и readback; состояние внешних gates от публикации документа не меняется.
