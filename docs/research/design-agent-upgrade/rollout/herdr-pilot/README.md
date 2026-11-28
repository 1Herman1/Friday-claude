# R9 — bounded headless Herdr pilot: PARTIAL / native start BLOCKED

## Verified outcome

Official macOS arm64 Herdr Core **0.1.22** was downloaded to a private scratch prefix, its archive checksum matched the official HTTPS manifest, and Apple's `codesign --verify --strict` accepted the bundled app against identifier `dev.herdr.core`, Apple generic anchor and team `2W9652Q7QR`. The bare executable reports **`hc 0.1.22`**, exit 0, in a filtered private environment. No installer, app window, core, holder, terminal, service, provider or LLM was started. Notarization was not checked. A same-host archive checksum is not an independently signed manifest.

The independent component delivered here is an **offline SQLite fixture ledger**, not a working Herdr execution adapter. Five offline tests pass. Two actual independent Python subprocess deliveries (PIDs 82157 / 82158) of `r9-offline-01` with SHA-256 `04a58ec822b244fce1f535278ecfe251bb517ee7a4aadff7089db465bac0df00` exited 0; exact ledger readback found **1 job, 2 deliveries, 1 attempt, 1 event**. This event is the entire bounded side effect; it is not a completed external command, render or reviewer receipt.

See `provenance.json` for exact URLs, hashes, versions, environment allowlist, commands, source identities, receipts and preservation guards. Private evidence, binaries, licenses, upstream source and terminal-tool results remain in:

`/Users/germanbryzgalov/.hermes/cache/scratch/r9-herdr-4tid44cw`

## Native start blocker — do not run the matrix below yet

Initial research pin: `c0a21b938794657b4a1a02325d220c349630ef8d`.
The actual release tag `v0.1.22` resolves through the official GitHub ref API to **`6e2984629fcd600b0165f69b2e5b0bda5985ec1c`**. Release-specific startup code was inspected; the newer master README's login-environment behavior was not attributed to the older binary.

At the release commit:

- [`client.rs:194–220`](https://github.com/herdrdev/herdr-core/blob/6e2984629fcd600b0165f69b2e5b0bda5985ec1c/crates/herdr-core/src/client.rs) routes core spawning through the macOS launch adapter.
- [`platform/macos_launchd.rs:119–146`](https://github.com/herdrdev/herdr-core/blob/6e2984629fcd600b0165f69b2e5b0bda5985ec1c/crates/herdr-core/src/platform/macos_launchd.rs#L119-L146) makes even directly invoked `serve` launch through launchd unless an internal sentinel/direct mark or SSH context applies.
- That file's **177–185** calls global stale-job cleanup, global `/tmp/hc-launchd-*` cleanup and creates a hardcoded `/tmp/hc-launchd-*` directory before startup. **383–431** contains the cross-session cleanup. HOME/XDG/TMP/HC_SESSION/HC_SOCKET do not relocate those operations.
- `serve` is hidden (`cli.rs:112–113`). Public `docs/commands.md` exposes start/status/restart but no foreground/no-launchd option. A source-reviewed direct-serve alternative therefore has the same blocker. The internal `HC_LAUNCHD_DIRECT` fallback exists, but is not a documented user setting; it was not set to turn this constrained pilot into a different startup mode. SSH indicators were not fabricated, and no SSH/remote host was used.

This is a **scope/isolation incompatibility**, not an observed permission refusal, missing binary, failure of persistence or assertion that Herdr is generally unsafe. The authorised scope excludes global temporary state, launchd jobs and touching another session's bookkeeping. No potentially unsafe start was attempted just to produce a failure log.

Concrete next prerequisite: an upstream-supported foreground/direct mode that avoids launchd and global stale cleanup (including during restart), or a separately authorised truly isolated OS host/account/VM. Review that exact release's holder/restart paths before executing. Do not patch the official binary/source or spoof SSH as a workaround. The owner has not authorised an expanded global launch scope here.

## Predeclared native acceptance matrix and actual dispositions

| Scenario | Required observation | Actual result |
|---|---|---|
| Private environment/bootstrap | Private HOME/XDG/TMP/socket/session; no real startup-file import or global service activity | Filtered environment used for version only; **core bootstrap BLOCKED** |
| Native fixture run/read/wait/exit | Actual terminal ID, program PID, fresh heartbeat and artifact hash | **BLOCKED**, no terminal IDs |
| Disconnect/reconnect | New output and increasing live heartbeat from same PID/job | **BLOCKED**, not simulated |
| Owner-only core restart | Core identity changes, original job PID unchanged and heartbeat advances | **BLOCKED**, not attempted |
| Unexpected holder loss with keep | Old job stops; fresh shell has new PID; original command never replays | **BLOCKED**, not attempted |
| Program OSC 7501 | Actual idle/working/blocked/error status events, not screen-text inference | **BLOCKED**, no fabricated status |
| Parent/child lifecycle | Parent completion, child cancellation/outlive-parent, explicit receipts | **BLOCKED** |
| Native duplicate delivery | Two hc attempts, one bounded ledger effect | **BLOCKED**; local-process component result only below |
| Useful Friday readonly E2E through hc | Source-bound clean-export validator and native exit receipt | **BLOCKED**, not substituted by direct Node execution |
| Same-account non-sandbox probe | Only own nonsecret scratch canary outside fake HOME | **NOT RUN**; upstream trust contract retained, not experimentally certified |
| Cleanup | No owned native processes/services/sockets | **PASS for actual scope**: core never started; private-prefix process/socket inventories empty |
| OS reboot, sleep, power failure | Out of scope | **NOT COVERED** |

## Offline fixture ledger contract

`adapter.py DB_PATH JOB_ID INPUT_SHA256 [OUTCOME]` accepts a trusted caller-owned private DB path, restricted job identifier and lowercase SHA-256 token. Job IDs are parameterized SQL values and are never paths or shell commands. The hash is supplied by the caller; the adapter does not establish that it corresponds to any external repository revision or artifact.

`BEGIN IMMEDIATE` serializes the job lookup, immutable revision check, delivery counter and event insertion. The only successful side effect is an `effects` row committed in the **same database transaction**. A first outcome of `done`, `error`, `blocked`, `cancelled` or `unknown` is final. Attempts are bounded at **one**, automatic retries **zero**; subsequent deliveries observe the final state and increment delivery count, never replay the operation. A different revision is rejected and rolled back. Error/blocked/unknown/cancelled cannot be changed to done by a redelivery. Recovery of a future fresh shell must not bypass that rule; no external-command replay mechanism is implemented here.

This small component intentionally does not execute a command, claim an hc transport result, implement native cancellation/waits, certify arbitrary exactly-once effects, or test a crash between an external effect and commit. It trusts the same user's private ledger location; it is not a hardened multi-user endpoint or sandbox. No shell evaluation, network or dependencies are used.

### Reproduce the offline suite

Choose the explicit existing Python 3 executable recorded in `provenance.json` (the exercised interpreter was CPython 3.14.9; `/usr/local/bin/python3.14` does **not** exist on this host). Create a fresh mode-0700 scratch root, then run from that root with only this allowlist:

```sh
# P is a fresh canonical directory under ~/.hermes/cache/scratch.
# PY is an existing absolute interpreter path, not a guessed installation.
env -i PATH=/usr/bin:/bin HOME="$P/home" SHELL=/bin/sh \
  TMPDIR="$P/tmp" TMP="$P/tmp" TEMP="$P/tmp" \
  "$PY" -I -B /Users/germanbryzgalov/Friday-claude/docs/research/design-agent-upgrade/rollout/herdr-pilot/test_adapter.py
```

Create `home` and `tmp` under P with mode 0700 first. Tests use fresh private temporary ledgers and subprocess environments built from scratch, so no GIT_*, PYTHONPATH, NODE_PATH or inherited secrets reach children. `-I -B` avoids Python import-path inheritance and repository bytecode writes. Each subprocess has a 10-second timeout; SQLite lock wait is 5 seconds. No background runtime remains.

Five RED→GREEN slices were actually executed, with intermediate full-suite checks, in private `tdd-01-...` through `tdd-05-...` receipts:

1. Missing adapter rejected both deliveries → durable deduplicated event.
2. Wrong revision originally succeeded → now rejected without ledger-byte changes.
3. Traversal/shell-shaped job IDs and malformed revision originally succeeded → now rejected before ledger creation; disposable canary unchanged.
4. Negative outcomes originally produced done/effects → now remain final negative states with zero effects.
5. New DB originally had mode 0644 → now mode 0600.

Final suite: **5 tests, 0 failures**, exit 0. An earlier guessed interpreter path failed before tests started; retained as setup failure, not product RED. No success threshold was changed and no native scenario was rerun until green.

## Preservation, licensing and admission

Before/after HEAD `be14f8ec6a35f87889d6aa8becbc729343ba5489`, `refs/heads/claude/greeting-nnz368`, Git config SHA-256 and semantic index SHA-256 match. Tracked-byte inventory, including core, R7/R8 and dirty role/client/journal bodies, changed only in coordinator-owned `rollout/FOLLOWUP-PLAN.md` during the worker run; that known plan update was excluded, not reset. The leaf made no Git writes and did not close the gate.

Official archive retains `LICENSE` (Apache-2.0) and `THIRD-PARTY-NOTICES` byte-for-byte in the private prefix; source archive retains its upstream licenses. No upstream implementation excerpt, binary, runtime history or third-party source is copied into this repository packet. This folder's adapter and tests are newly authored fixture code.

Friday/Джарвис remains the job/immutable-input and admission owner. Herdr is an optional execution/observation host, not a new coordinator, security broker or prerequisite for all Friday jobs. Same-user filesystem/network access remains; templates are prompts, sessions separate state, and histories are private unencrypted state. Independent review, publication and task-gate completion remain **parent-owned and pending**. R9 execution-host integration is **not accepted** by these offline checks.
