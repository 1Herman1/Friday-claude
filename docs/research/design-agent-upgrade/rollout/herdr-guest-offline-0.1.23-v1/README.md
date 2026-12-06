# Herdr 0.1.23 — UNARMED offline guest handoff v1 — correction R1/R2

**Компонентный кандидат для независимого review, не работающая native-интеграция. Native R9: BLOCKED.**

## Почему это новый внутренний шаг

Принятый `herdr-pilot` относится к 0.1.22: его ledger принимает supplied SHA, но сам не связывает SHA с input bytes; старое безусловное no-replay требование не различает OSC 7577. Этот кандидат добавляет только отсутствующий offline admission/handoff. `ledger_0122.py` — точная копия принятого adapter, проверяемая перед импортом по SHA-256; старые 5 tests здесь не запускались и не переиздавались.

Источник: audited tag v0.1.23 → `d21484342a1431b018f41e753b328ad049983649`. Source bindings и настоящий patch/preimage-absence — в корне private freeze packet. Существующий `herdr-pilot` не заменяется этим каталогом.

Correction revision исправляет только W4-R1/R2 из независимого REQUEST_CHANGES; исходный freeze и его RED остаются историческими. Native transport, OSC parser/emission/registration отсутствуют в реализации, а не только не запускались.

## Что реализовано

- `admit(report)` проверяет **только synthetic report**, строгие schema/OS/UID/architecture/isolation поля; secrets/sharing/agent sockets/public endpoints должны быть пустыми. Все client/core/holder/restart environments равны одному точному allowlist, с custom XDG runtime. Любое extra поле, включая GIT_*, PYTHONPATH, NODE_PATH/NODEPATH, SSH indicators, internal bypass и approval поля, отвергается.
- Даже идеальная fixture возвращает `native_authorized=False`, `native_R9=BLOCKED`. `offline_eligible=True` означает соответствие макета offline-контракту, **не разрешение исполнения**. Ни host authentication, ни OS attestation этим не реализованы. Fake Linux report на Mac не делает Mac гостевой Linux OS.
- `recovery(event, record)` различает holder-loss без resume → fresh shell/no delivery; holder-loss с синтетическим зарегистрированным ledger reentry record → повторный вход в тот же ledger; core restart с живым holder → наблюдение прежней программы, без новой доставки. Это не OSC parser, не регистрация команды в hc и не симуляция успешного native recovery.
- `deliver_fixture(...)` всегда повторяет admission и SHA-256 **реальных переданных bytes** до записи. Resume record обязан совпадать с job/input; произвольные argv недопустимы. Один ledger ID навсегда закрепляет исходный input. Повторные resume deliveries увеличивают deliveries, но не attempt/effect; negative state не превращается в done. Только запись в собственной SQLite-транзакции является bounded effect. Exactly-once внешних команд/файлов не обещается.
- Writable fixture directory — существующий canonical mode-0700 direct child private mode-0700 TMPDIR текущего UID. DB — только `ledger.db`, regular private single-link file. Symlinks/hardlinks и path alias отвергаются. До dependency execution и записи проверяется disjointness output с canonical source root и canonical dependency root: equality и обе стороны ancestor/descendant запрещены, включая symlink aliases. Проверенный ledger source читается один раз; исполняются именно эти SHA-verified bytes, без чтения соседнего pyc (флаг -B сам по себе cache reads не запрещает). Это guard для доверенного test caller, не OS sandbox и не защита от hostile same-UID TOCTOU.
- Нет CLI запуска, subprocess, networking, installer, SSH/VM/service calls или OSC emission в новом контракте. Carried ledger содержит прежний Python-only CLI; он пишет только SQLite и также не запускает hc.

## Проверка и воспроизведение

Шесть test methods (с негативными subtests): прежние admission, split recovery, immutable bytes/dedup reentry, write-boundary/dependency integrity; добавлены source/dependency overlap (equality, ancestor/descendant, aliases) и preexisting normal/optimized TESTONLY pyc с правильным .py hash. Реальные R1→GREEN, R2→GREEN receipts сохранены отдельно. Final normal и `-O` runs: по 6 tests, не 12 уникальных контрактов. Проверки выполнены CPython 3.9.6 `/usr/bin/python3`; сторонних dependencies нет.

Независимый reviewer выбирает **собственный свежий private root**, создаёт mode-0700 `tmp` до Python imports и запускает этот exact source только с чистым окружением. Ниже `P` — новый reviewer-owned root, `SOURCE` — абсолютный путь к этому frozen candidate; это не команды запуска Herdr:

```sh
# P and P/tmp already exist, canonical, mode 0700, owned by reviewer.
env -i PATH=/usr/bin:/bin HOME="$P" TMPDIR="$P/tmp" TMP="$P/tmp" TEMP="$P/tmp" \
  /usr/bin/python3 -I -B "$SOURCE/test_guest_contract.py"
env -i PATH=/usr/bin:/bin HOME="$P" TMPDIR="$P/tmp" TMP="$P/tmp" TEMP="$P/tmp" \
  /usr/bin/python3 -I -B -O "$SOURCE/test_guest_contract.py"
```

Tests создают только fresh SQLite/canary и disposable source/cache fixtures под TMPDIR и оставляют их для readback. TESTONLY cache control доказывает читаемость обоих cache variants, но API обязан исполнить pinned source, создать реальную DB и сохранить cache bytes. Один negative временно меняет mode **reviewer-owned TMPDIR**, восстанавливая в finally; не применять к общей temp directory. Не запускать producer `run_component.py` против frozen packet: его receipts адресованы producer root. Прямой test entrypoint выше portable и не пишет в source. Запускавшийся на Mac Python/SQLite — компонентный offline proof, не Linux/Herdr native proof.

## Неизменяемые native gates

Для реального следующего шага отдельно нужны выбранный владельцем **уже существующий disposable Linux host**, архитектура, nonprivileged account, разрешённый доступ и bounded execution scope. Никакого account/VM/container/SSH/startup/install/binary placement этим handoff не разрешено. Custom XDG лишь выбирает audited no-systemd-manager route; изоляцию обеспечивает целиком выделенная OS. Guest-wide temp/login-shell side effects должны быть включены в отдельное разрешение; prefix-only обещание неверно. Mac launchd/global `/tmp` blocker, restart и holder recovery не исправлены.

| Будущий native сценарий | Требуемое доказательство | Сейчас |
|---|---|---|
| Guest bootstrap / private lifecycle env | Реальная OS/UID/architecture, binary checksum/version, custom runtime во всех стадиях, отсутствие host sharing/secrets/services | BLOCKED / NOT RUN |
| Disconnect/reconnect | Native terminal/job identity, SAMEPID, свежий растущий heartbeat | BLOCKED / NOT RUN |
| Owner-only core restart | Только own core/holders; job PID прежний, heartbeat растёт, environment не дрейфует | BLOCKED / NOT RUN |
| Holder loss без OSC 7577 | Новый shell PID, исходная job не запущена снова, effect не повторён | BLOCKED / NOT RUN |
| Holder loss с OSC 7577 | Отдельно разрешённая регистрация/identity, новый resume process; тот же immutable-input/dedup boundary, единственный ledger effect | BLOCKED / NOT RUN |
| OSC status / parent-child / duplicate native delivery | Настоящие события/ID/waits/cancellation, не screen inference | BLOCKED / NOT RUN |
| Friday readonly validator через hc | Source-bound readonly export, native exit/artifact receipt | BLOCKED / NOT RUN |
| Same-user canary / cleanup | Только own guest canary; точные process/socket/service inventories | BLOCKED / NOT RUN |

Reboot/sleep/power-loss вне этого offline контракта, NOT COVERED. Backoff recover-kept не равен нашему лимиту attempts=1. Никакого universal no-replay для зарегистрированных программ и никакой автоматической авторизации по отчёту.

Независимое review, принятие, gate changes, commit/push/CI и публикация — только координатор. Этот пакет не закрывает R9.
