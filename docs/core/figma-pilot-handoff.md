# Bounded Figma pilot: discovery before write

This contract adds no runtime, credentials, permissions or publication authority.
Use only the owner's current bounded authorization; no existing client file writes,
shared-team writes, paid assets, generation, sharing or publication.

## Admission and stopping rules

1. Discover callable tools in the executing session and load their actual schemas.
   Connected configuration, a previous `whoami` success, provider documentation
   and a registered role are distinct evidence, not proof this session can call tools.
   If discovery is empty, record the exact lookup and hand off to the parent using
   supported discovery. Do not retry OAuth/install, build a manual MCP client,
   use REST/cookies, change configuration or substitute desktop/browser input.
   Missing tools do not establish revoked authentication.
2. Perform authenticated read only with a real exposed tool. Keep account/email/team
   identifiers out of repository evidence. A reported View seat alone proves neither
   write eligibility nor its impossibility; verify the actual permitted operation.
3. Before create, confirm from actual schemas/capabilities that the destination is
   the authenticated user's personal PRIVATE drafts and creation has no external
   cost. Unknown privacy, destination, billing or write rights means BLOCKED.
   Do not assume omission of a team selector or a successful creation means private.
4. Allow at most ONE new nonclient blank draft. Retain the operation receipt before
   any next step. If creation times out or has an ambiguous result, reconcile by
   read-only lookup; never issue a second create. No permission-changing workaround.
5. Read the exact new file and verify destination/ACL and editability before editing.
   Unknown post-create privacy stops editing; preserve the receipt and escalate
   without deletion, sharing or other automatic remediation.

## Design execution after admission

Before composing, load Friday's actual design roles in complete MD and parsed
registered TOML form: taste-curator for direction and component-curator for layout.
Read design-principles, design-surface-workflow, the applicable approved brand/MASTER
and selected design-library records. A nonclient technical specimen must explicitly
say no client brand or production identity is being adopted. Record surface mode,
content hierarchy, chosen token/typography sources and available font rights; do not
feed a bare provider prompt as a substitute for this design preparation.

Use native editable text and frames with auto-layout, not flattened SVG/image import.
Inspect new-file context, variables and components where supported; record empty
collections as empty, unsupported reads as NOTTESTED. Make one small structured layout
and one minimal targeted change on its exact new node. Do not create another file for
variants or attempt paid imagery. If required structural capability is absent, mark
that criterion BLOCKED rather than replacing it with a screenshot.

## Exact readback and output

- Retain the file URL and frame/node IDs privately; read the exact changed nodes back.
  Compare requested and actual text, layout properties, parent/child hierarchy,
  native auto-layout and any component/variable mapping. Record unmapped fields.
- Export/capture the exact changed frame with an exposed supported tool. Preserve
  actual bytes, format, dimensions and SHA256 in a fresh private artifact root.
  Signed URLs, account identifiers and access tokens do not belong in repo receipts.
- Load and inspect the actual exported image. An HTML mock, provider promise, node
  tree or successful job alone is not visual output. Preserve export/visual failures.
- Coordinator assigns a different design-reviewer for actual-image and structure
  review. The implementer's visual check is not independent review or owner acceptance.

## Handoff classification

Record found / configured / loaded / callable / authenticated / rights-confirmed /
created / structured-edited / exact-readback / exported / visually-inspected separately.
Use PASS only for observed scope; BLOCKED for a required unavailable prerequisite;
NOTTESTED for unexecuted downstream steps. Preserve prior failures and account-read
successes with their original context. This contract does not certify Figma readiness,
native Codex IDE activation, client design quality, font licensing or production rights.
Canva remains outside this Figma pilot; an owner-retained technical Canva draft is not
authorization to change or regenerate it.
