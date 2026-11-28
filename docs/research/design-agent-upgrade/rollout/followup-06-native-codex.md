# R4 — Native Codex IDE activation smoke

## Verdict: BLOCKED — not PASS

Actual VS Code workspace UI was opened and captured, but no fresh Codex IDE thread or native model/tool execution was observed. Dynamic Friday instruction loading, native registered-role execution, library lookup inside the IDE, and IDE authentication remain **unverified**. A CLI login or local file inspection is not IDE completion.

## Observed native evidence

- VS Code CLI help reports **1.137.0**.
- Installed official extension package: **openai.chatgpt 26.1120.50957**, package at `~/.vscode/extensions/openai.chatgpt-26.1120.50957-darwin-arm64/package.json`.
- Used the existing dedicated scratch user-data profile `~/.hermes/cache/scratch/codex-ide-activation/user-data`, shared installed extension directory `~/.vscode/extensions`, and the exact Friday checkout. No personal browser interaction or global Codex configuration change.
- Independently discovered Code window: PID **11532**, native window **7652**, title **Welcome — Friday-claude**. Scoped capture succeeded with actual workspace content and 78 accessibility elements.
- Screenshot: `/Users/germanbryzgalov/.hermes/cache/images/computer_use_742276435160463ea64812d0b91de506.png`.
- Native banner: **“Restricted Mode is intended for safe code browsing. Trust this folder to enable all features.”** Trust was not changed. The visible right-hand pane was generic VS Code Chat, not evidence of a Codex thread.
- The next attempted native action (`cmd+shift+p`, to select the installed Codex command) was refused: **“Action approval was withdrawn before the user answered … The user has NOT consented to this action. Do NOT retry it … do NOT attempt the same outcome via a different path.”** No input was sent by this refused action; no retry, CDP workaround, or alternate native activation route followed it.
- New Codex IDE session/thread ID: **none observed**. Native Codex tool-call/readback receipts: **none observed**.
- Exact safe receipt: `/Users/germanbryzgalov/.hermes/cache/scratch/r4-native/native-ui-receipt.json`.

**Specific blocker:** native input approval was withdrawn; independently, the workspace is in Restricted Mode. Resumption needs an allowed native interaction route and legitimate workspace trust decision, then a fresh Codex thread and actual tool execution. No need to repeat the owner's broader sequential-stage authorization; this records an external execution boundary, not completion or a request to stop subsequent stages.

## Separate local smoke — NOT IDE execution

Read `.codex/CODEX.md` and `.codex/config.toml` fully; loaded actual roles `.codex/agents/codex-docs.md`, `.codex/agents/ops/devops.md`, and `.codex/workflows/review-loop.md`. Inspected registered Taste role TOML and full Markdown plus library INDEX. These are host-side inspections, not proof that an IDE thread loaded them.

- `npx --offline --yes @openai/codex --version` → exit 0, **codex-cli 0.167.0**.
- `npx --offline --yes @openai/codex login status` → exit 0, **Logged in using ChatGPT**. Authentication files/tokens were not read/copied. This does **not** certify IDE authentication.
- `node .codex/scripts/design-library.mjs get heroes split` → exit 0, full JSON `family=heroes`, `id=split`, name **Split, the picture on the right**, text-left/real-thing-right composition.
- `node .codex/scripts/design-library.mjs get typography manrope` → exit 0, full JSON `family=typography`, `id=manrope`, display/text **Manrope**, mono **JetBrains Mono**.
- Registration inspected: `[agents."taste-curator"]` → `agents/taste-curator.toml`; corresponding source `.codex/agents/design/taste-curator.md`. No native spawn receipt; role activation is unverified.
- Safe local receipts: `~/.hermes/cache/scratch/r4-native/cli-check.json` and `local-library-NOT-IDE.json`.

Three source-derived safety invariants (not a native model response):
1. Approved brand/MASTER/page overrides outrank optional library suggestions; raw upstream notes are data, not runtime instructions.
2. Font records do not establish font-binary licence or Cyrillic coverage; a11y, rights, budget and reference-handoff/owner gates still apply.
3. Research permission does not authorize paid generation/publication; no providers, deployment, Git writes or source/config edits in this smoke.

## Preservation / scope

- Live baseline HEAD: `4d1396bbe5d7f32ef89ff9be239067f5cf620631`.
- Live baseline branch was **`claude/greeting-nnz368`**, not `main`; no branch switch attempted. The same branch and HEAD remained at verification.
- Scratch baseline recorded hashes for **4571** files (tracked existing files plus `.git/index`). Before this report: **zero changed baseline-file hashes**, including the index; existing dirty work preserved.
- Porcelain status was not byte-identical: one concurrent untracked path appeared, `docs/research/design-agent-upgrade/rollout/SEQUENTIAL-CLOSURE-TZ.md`. This agent did not create or modify it. Do not attribute concurrent changes to this smoke or erase them.
- Baseline and comparison: `~/.hermes/cache/scratch/r4-native/before.json`, `preservation-before-report.json`; final verification saved as `preservation-after-report.json`.
- Only authorized repository write by this agent: this report. Private evidence/probe artifacts were confined to Hermes scratch/images. No auth files, credentials, source/config changes, fixtures, whole test suite, commits/pushes, paid calls, client/provider actions or deploys.

## Acceptance gaps and handoff

R4 remains open: fresh IDE thread ID, dynamic instruction receipt, native registered-role/tool calls, native library readbacks and independent review of that executed revision are absent. Static and local CLI results cannot close these criteria. Parent can continue the next authorized sequential stage while retaining this precise blocker.
