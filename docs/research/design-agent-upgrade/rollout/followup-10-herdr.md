# Follow-up 10 — R9 Herdr headless pilot

**Статус: PARTIAL; native execution-host integration BLOCKED до безопасного bootstrap.**
Независимая приёмка, Git-публикация и закрытие `design-followup-10-herdr-pilot` остаются у координатора.

## Получено и проверено

- Официальный macOS arm64 архив **0.1.22**, 5 404 856 байт, SHA-256 `90798daadefa8d126b90ef0bcdbe9c7dda9c6cfbf011a247065ab5da348f350e` совпадает с HTTPS manifest автора. Это не независимая подпись manifest.
- Release tag `v0.1.22` → source commit **`6e2984629fcd600b0165f69b2e5b0bda5985ec1c`**, не текущий master pin `c0a21b938794657b4a1a02325d220c349630ef8d`. Security/paths/startup проверены по исходникам релиза.
- Строгая проверка `codesign` bundle по Apple anchor, `dev.herdr.core`, team `2W9652Q7QR`: exit 0. Notarization не проверялась. Native `herdr-core --version` в private filtered environment: **`hc 0.1.22`**, exit 0.
- Новый **offline** SQLite fixture-адаптер: пять последовательных RED→GREEN срезов, финальный запуск **5 tests / 0 failures**. Две реальные доставки отдельными Python-процессами → **1 job / 2 deliveries / 1 attempt / 1 ledger event**. Не выдаётся за delivery через hc, внешнюю транзакцию или запуск LLM.
- Wrong revision отклонён без изменения DB; malformed SHA/traversal/shell-shaped job IDs отклонены до создания DB, одноразовая canary не изменена. `error/blocked/cancelled/unknown` не превращаются в done при повторе; лимит попыток 1, автоматических retries 0. Новая DB mode 0600.
- Private-prefix process/socket inventory: пусто. Core/holders/terminals не запускались, значит native ID отсутствуют; cleanup native workload не симулировался.
- HEAD/ref/config/semantic index сохранены. Зафиксированный tracked-byte delta вне leaf — только разрешённый coordinator `FOLLOWUP-PLAN.md`; core/R7/R8 и foreign working bodies не изменены leaf. Git/gate/profile/global config не записывались.

## Почему native сценарии остановлены

Проверенный релиз на macOS направляет и обычный autostart, и прямой hidden `serve` через launchd. `platform/macos_launchd.rs:177–185,383–435` выполняет очистку общих `dev.herdr.core.*` jobs и `/tmp/hc-launchd-*`, затем создаёт каталог в жёстко заданном `/tmp`. Private HOME/XDG/TMP/HC_SOCKET/HC_SESSION этого не ограничивают. Такой запуск нарушил бы разрешённый prefix и границы чужих процессов/bookkeeping.

Прямая `serve`-альтернатива проверена чтением кода и имеет тот же blocker. Публичного foreground/no-launchd параметра в commands нет. Внутренний fallback `HC_LAUNCHD_DIRECT`, sentinel и поддельный SSH context не применялись. Это не отказ карточки, не отсутствие binary и не измеренный дефект persistence.

Следующий допустимый шаг: upstream-supported direct/foreground mode без глобального bootstrap/cleanup, включая restart, либо отдельно разрешённый действительно изолированный OS host/account/VM. Перед native запуском требуется повторный аудит exact release holder/restart paths.

## Что не выполнено

Native fixture/logger, disconnect/reconnect с SAMEPID heartbeat, core restart, отдельная keep/holder-loss recovery в fresh shell, program-generated OSC statuses/parent-child lifecycle, native duplicate deliveries, source-bound readonly Friday validator через hc, same-user canary probe. Ни один из этих пунктов не помечен PASS. OS sleep/reboot/power loss не проверялись и не входят в scope. Universal exactly-once, sandbox, реальный Hermes/provider/LLM и production readiness не заявлены.

Подробный packet: [`herdr-pilot/README.md`](herdr-pilot/README.md), [`provenance.json`](herdr-pilot/provenance.json), frozen hashes в `herdr-pilot/review-packet.json`. Приватные исходники, бинарники, LICENSE/THIRD-PARTY-NOTICES и фактические receipts: `/Users/germanbryzgalov/.hermes/cache/scratch/r9-herdr-4tid44cw`. В Git не копируются runtime logs, terminal history или third-party implementation.

Herdr остаётся **опциональным execution/observation host**; Friday/Джарвис выбирает immutable job/input и отдельно принимает evidence. Fixture ledger не подменяет работающую host integration; R9 пока не принят.
