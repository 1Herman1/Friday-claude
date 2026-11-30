# RF01/RF02 — bounded correction candidate

**Не acceptance.** Изменены только portability/integrity boundary и decimal end anchors. Родитель должен независимо повторить проверки exact manifest. Реальные A2–A5 BLOCKED; SQL-driver roundtrip, engines, live sampling и scheduler не исполнены.

## Причина и минимальная коррекция

- RF01 RED: `verify_contracts.py` открыл absolute frozen input и получил AUDIT_DENIED_EXTERNAL; plan/bundle отвергли basename release-spec. Теперь каждый local entrypoint сначала проверяет полный local manifest/inventory/hash и не читает originals. Default команды read-only, stdout receipts; manifest не пересобирается verifier-ом. Отдельный `verify_provenance.py --root-map` сохраняет original hash / correction manifests / inherited mutants / legal exact-lines проверки. Без originals — exit 2 UNAVAILABLE/NOT_VERIFIED, не PASS.
- RF02 RED: full-record money `1\n`, 38-digit money + LF, positive percent `0.01\n` принимались. Исправлены 10 decimal pattern occurrences (9 уникальных), включая positive zero lookahead: абсолютный конец `(?![\s\S])`, без Python-only `\Z`. Остальные lexical/business правила не менялись. Новые 16 full-record expectations сохраняют zero и bounds controls; исходные 47 wire / 44 qualification roundtrip и plan 47 crosswalk / 8 mutants остаются отдельно, без ослабления.
- `copy-provenance.json` явно помечает schema как transformed, исходный SHA сохранён; текущий SHA — manifest. Исторический `build_integration.py` не входит в portable commands; README запрещает его запуск на release.

## Команды

Установленный runtime текущего прогона: `/Users/germanbryzgalov/.hermes/tools/python-3.14.9+20261021-darwin-arm64/bin/python3`; jsonschema 4.26.0. Ни installs, ни сети, ни Git mutations.

```sh
python -B /path/to/package/verify_contracts.py
python -B /path/to/package/verify_plan.py
python -B /path/to/package/verify_decimal_boundaries.py
python -B /path/to/package/verify_bundle.py
python -B /path/to/package/verify_provenance.py  # expected exit 2 without roots
python -B /path/to/package/verify_provenance.py --root-map /path/to/roots.json
```

`python` означает указанный установленный runtime. Не писать stdout внутрь sealed payload.

## Receipts и границы

`release-receipts/` — действительные author-run receipts (не independent review). Корневые integration receipts сохранены как история. Точные команды, RED, окончательный local + arbitrary-name relocation, corrupt payload/inventory/list controls и manifest SHA находятся в sibling `release-check/red.json`, `release-check/final-rerun.json`; test harness `release-check/run_release_checks.py`, audit hook `release-check/audit_run.py` блокирует чтение всего scratch вне точного candidate и запуск сети/дочерних процессов в checker. Это Python audit isolation, не OS sandbox. Размещение relocation внутри release-check обусловлено разрешённым write scope; остальные original/sibling scratch пути запрещены hook-ом.

Manifest root hash передаётся отдельно, чтобы избежать self-reference. Author seal utility вне portable пакета; verifier никогда не «чинит» повреждённый manifest. Любая новая редакция требует нового manifest и независимого review. Пакет содержит private provenance paths, не public web export.
