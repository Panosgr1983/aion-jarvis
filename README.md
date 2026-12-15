# AION/Jarvis Control Plane

Public, sanitized source release of the **P1 allowlisted tool dispatcher** for the AION/Jarvis operating layer.

> **Status:** isolated implementation and Stage 1B hardening only. **Not activated in Jarvis.** Integration readiness is **NOT READY** after Stage 1B R4: **F1 OPEN**, **F2 OPEN**, **F4 PARTIAL**, **F5 PARTIAL**, **F6 PARTIAL**, **F7 OPEN**.

## Stage 1C — Protected Execution Architecture (design only)

The next phase is documented in:

- [Protected Execution Architecture](docs/audit/STAGE1C-PROTECTED-EXECUTION-ARCHITECTURE-2026-12-15.md)
- [Protected Control Plane Design](docs/audit/STAGE1C-PROTECTED-CONTROL-PLANE-DESIGN-2026-12-15.md)
- [Runtime Enforcement Inventory & Design](docs/audit/STAGE1C-RUNTIME-ENFORCEMENT-DESIGN-2026-12-15.md)
- [OS Isolation Design](docs/audit/STAGE1C-OS-ISOLATION-DESIGN-2026-12-15.md)
- [Feasibility Evidence](docs/audit/STAGE1C-FEASIBILITY-EVIDENCE-2026-12-15.md)
- [C1/C2 PoC Execution Plan](docs/audit/STAGE1C-C1-C2-POC-EXECUTION-PLAN-2026-12-15.md) — original plan only
- [C1/C2 PoC Execution Plan R1](docs/audit/STAGE1C-C1-C2-POC-EXECUTION-PLAN-R1-2026-12-15.md) — previous revision
- [C1/C2 PoC Revision Report R1](docs/audit/STAGE1C-C1-C2-POC-REVISION-REPORT-2026-12-15.md)
- [C1/C2 PoC Execution Plan R2](docs/audit/STAGE1C-C1-C2-POC-EXECUTION-PLAN-R2-2026-12-15.md) — previous revision
- [C1/C2 PoC Revision Report R2](docs/audit/STAGE1C-C1-C2-POC-REVISION-REPORT-R2-2026-12-15.md)
- [C1/C2 PoC Execution Plan R3](docs/audit/STAGE1C-C1-C2-POC-EXECUTION-PLAN-R3-2026-12-15.md) — previous revision
- [C1/C2 PoC Revision Report R3](docs/audit/STAGE1C-C1-C2-POC-REVISION-REPORT-R3-2026-12-15.md)
- [C1/C2 PoC Execution Plan R4](docs/audit/STAGE1C-C1-C2-POC-EXECUTION-PLAN-R4-2026-12-15.md) — previous revision
- [C1/C2 PoC Revision Report R4](docs/audit/STAGE1C-C1-C2-POC-REVISION-REPORT-R4-2026-12-15.md)
- [C1/C2 PoC Execution Plan R5](docs/audit/STAGE1C-C1-C2-POC-EXECUTION-PLAN-R5-2026-12-15.md) — previous revision
- [C1/C2 PoC Revision Report R5](docs/audit/STAGE1C-C1-C2-POC-REVISION-REPORT-R5-2026-12-15.md)
- [C1/C2 PoC Execution Plan R6](docs/audit/STAGE1C-C1-C2-POC-EXECUTION-PLAN-R6-2026-12-15.md) — current plan (documentation-only)
- [C1/C2 PoC Revision Report R6](docs/audit/STAGE1C-C1-C2-POC-REVISION-REPORT-R6-2026-12-15.md)

- [C1 Isolated VM Provisioning Plan](docs/audit/STAGE1C-C1-ISOLATED-VM-PROVISIONING-PLAN-2026-12-15.md) — plan only; C1 execution not started pending VM delivery and verification

R6 clarification: successful `UnloadUserProfile(hToken, hProfile)` closes `hProfile`; no second `CloseHandle`; on `FALSE`, immediate `GetLastError` and record code without arbitrary handle manipulation; distinct `PROFILE_UNLOAD_SUCCEEDED`/`PROFILE_UNLOAD_FAILED`. R4 hypervisor attestation separation remains intact.

These are design/feasibility/planning documents only. C1/C2/C3 are not approved and no execution has occurred. No live OpenClaw, Gateway, Windows tasks, ACLs, accounts, or production changes were made.

## What this repository contains

- The allowlisted tool dispatcher: [`ops/run.mjs`](ops/run.mjs)
- The explicit four-tool registry: [`ops/registry/tool-registry.json`](ops/registry/tool-registry.json)
- The registry SHA-256 integrity anchor: [`ops/registry/tool-registry.sha256`](ops/registry/tool-registry.sha256)
- The workspace/private integration test suite: [`ops/tests/p1-tool-registry/test-dispatcher.mjs`](ops/tests/p1-tool-registry/test-dispatcher.mjs)
- The public self-contained security suite: [`ops/tests/p1-tool-registry/test-dispatcher-public.mjs`](ops/tests/p1-tool-registry/test-dispatcher-public.mjs)
- Test fixture: [`ops/tests/p1-tool-registry/fixtures/marker.mjs`](ops/tests/p1-tool-registry/fixtures/marker.mjs)
- Public documentation and recorded audit reports under [`docs/`](docs/)

## At a glance

| Item | Status |
|---|---|
| Allowlist | 4 read-only tool IDs |
| Private/workspace suite | **31/31 PASS** (recorded 2026-12-15) |
| Public self-contained suite | **28/28 PASS** (reproducible from this repository) |
| Real dispatcher executions | **4/4 exit 0** (recorded 2026-12-15) |
| Read-only snapshot (prior Stage 1 run) | 2,631 files, **0 changed** |
| F1 — protected control path | **OPEN / HIGH** |
| F2 — runtime enforcement | **OPEN / HIGH** |
| F3 — stdin transport | Accepted (bounded streaming + stalled-input timeout) |
| F4 — verified process termination | **PARTIAL** (3-level descendant test + taskkill failure injection; independent OS-level proof pending) |
| F5 — audit integrity | **PARTIAL** (control-lock serialization + multi-process tests; independent/WORM sink pending) |
| F6 — path/output safety | **PARTIAL** (bounded input, junction tests; full filesystem race coverage pending) |
| F7 — OS-level read-only | **OPEN / HIGH** (feasibility assessment only) |
| Live Jarvis activation | **NOT DONE / NOT APPROVED** |

Approved tool IDs:

- `aion.aion-search`
- `aion.verify`
- `aion.tool-registry.find`
- `aion.tools-index.check`

## How the dispatcher works

```powershell
# stdin JSON only; arbitrary CLI arguments are rejected
'{"query":"AION","limit":3}' | node ops/run.mjs aion.aion-search --stdin
```

The dispatcher:

1. Acquires an exclusive audit lock with per-process owner token and fail-closed timeout; main lock mutations (stale recovery, release) are serialized through a short-lived control lock.
2. Checks the audit log and registry integrity before executing anything.
3. Accepts only a hardcoded set of four tool IDs that also exist in the explicit registry.
4. Enforces risk (`READ`), permissions (`workspace.read`), and approval policy.
5. Reads stdin as a bounded stream, stops as soon as input exceeds 64 KiB, and times out stalled input after 5 seconds; validates JSON against each tool's schema and rejects unknown fields.
6. Spawns a fixed executable and fixed argv with `shell: false`, fixed cwd, and a sanitized environment.
7. Enforces timeout with a single process-tree termination attempt, checks `taskkill` status/error and PID liveness, and applies a post-kill grace period.
8. Caps output without unbounded buffering and returns explicit `OUTPUT_TOO_LARGE` errors.
9. Writes a redacted, hash-chained audit record and a head record, then releases the lock only if it still belongs to this process.
10. Rejects registry, hash, and audit paths containing symlink/junction components.

The registry is the authority for allowed tools. The existing auto-generated tool index is not read by the dispatcher.

## Test evidence

Full recorded results are in [`docs/TEST-RESULTS.md`](docs/TEST-RESULTS.md) and the audit reports under [`docs/audit/`](docs/audit/).

```text
Private/workspace suite:  SUMMARY total=31 passed=31 failed=0
Public self-contained:    SUMMARY total=28 passed=28 failed=0
```

The public suite needs only files in this repository and runs against temporary fixtures. The private suite is published as the exact suite used in the private development workspace; it copies dispatcher and supporting scripts from the host workspace.

## Security model and known limitations

Implemented controls include explicit allowlisting, schema validation, fail-closed registry/audit checks, no-shell spawning, timeout termination with status/PID verification, bounded/stalled-input handling, registry SHA-256 verification, owner-token audit locking with control-lock serialization, and a tamper-evident audit chain.

**Not yet enforced in the live runtime:**

- **F1 — OPEN:** the registry, hash anchor, and audit files remain under an agent-writable worktree path; filesystem TOCTOU remains. An admin-owned control directory outside the agent workspace with restrictive ACLs and an admin-only update procedure is required before integration.
- **F2 — OPEN:** the active OpenClaw/Jarvis runtime can still bypass the dispatcher through generic shell access, direct script execution, or auto-index discovery. Enforcing the dispatcher requires a runtime execution policy, which has not been applied.
- **F7 — OPEN:** `READ`/`workspace.read` is policy metadata only. Tools execute in the same Windows user context as Jarvis, without OS-level read-only or sandbox enforcement. See the [F7 feasibility assessment](docs/audit/P1-F7-OS-READ-ONLY-FEASIBILITY-2026-12-15.md).
- **F4/F5/F6 — PARTIAL:** practical improvements and tests were added, but independent OS-level descendant proof, an independent audit sink, and full filesystem race coverage remain open.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`SECURITY.md`](SECURITY.md), the [Stage 1B R4 response](docs/audit/P1-STAGE1B-R4-REVIEW-RESPONSE-2026-12-15.md), and the [audit protection assessment](docs/audit/P1-AUDIT-PROTECTION-ASSESSMENT-2026-12-15.md).

## Repository layout

```text
.
├─ README.md
├─ SECURITY.md
├─ CHANGELOG.md
├─ docs/
│  ├─ ARCHITECTURE.md
│  ├─ STATUS.md
│  ├─ TEST-RESULTS.md
│  └─ audit/
│     ├─ P1-IMPLEMENTATION-REPORT-2026-12-15.md
│     ├─ P1-INTEGRATION-READINESS-REPORT-2026-12-15.md
│     ├─ P1-STAGE1-HARDENING-REPORT-2026-12-15.md
│     ├─ P1-STAGE1B-CONTROL-PLANE-GAP-REPORT-2026-12-15.md
│     ├─ P1-INDEPENDENT-REVIEW-RESPONSE-2026-12-15.md
│     ├─ P1-STAGE1B-R3-REVIEW-RESPONSE-2026-12-15.md
│     ├─ P1-STAGE1B-R4-REVIEW-RESPONSE-2026-12-15.md
│     ├─ P1-F7-OS-READ-ONLY-FEASIBILITY-2026-12-15.md
│     ├─ P1-AUDIT-PROTECTION-ASSESSMENT-2026-12-15.md
│     ├─ STAGE1C-PROTECTED-EXECUTION-ARCHITECTURE-2026-12-15.md
│     ├─ STAGE1C-PROTECTED-CONTROL-PLANE-DESIGN-2026-12-15.md
│     ├─ STAGE1C-RUNTIME-ENFORCEMENT-DESIGN-2026-12-15.md
│     ├─ STAGE1C-OS-ISOLATION-DESIGN-2026-12-15.md
│     ├─ STAGE1C-FEASIBILITY-EVIDENCE-2026-12-15.md
│     ├─ STAGE1C-C1-C2-POC-EXECUTION-PLAN-2026-12-15.md
│     ├─ STAGE1C-C1-C2-POC-EXECUTION-PLAN-R1-2026-12-15.md
│     ├─ STAGE1C-C1-C2-POC-REVISION-REPORT-2026-12-15.md
│     ├─ STAGE1C-C1-C2-POC-EXECUTION-PLAN-R2-2026-12-15.md
│     ├─ STAGE1C-C1-C2-POC-REVISION-REPORT-R2-2026-12-15.md
│     ├─ STAGE1C-C1-C2-POC-EXECUTION-PLAN-R3-2026-12-15.md
│     ├─ STAGE1C-C1-C2-POC-REVISION-REPORT-R3-2026-12-15.md
│     ├─ STAGE1C-C1-C2-POC-EXECUTION-PLAN-R4-2026-12-15.md
│     ├─ STAGE1C-C1-C2-POC-REVISION-REPORT-R4-2026-12-15.md
│     ├─ STAGE1C-C1-C2-POC-EXECUTION-PLAN-R5-2026-12-15.md
│     ├─ STAGE1C-C1-C2-POC-REVISION-REPORT-R5-2026-12-15.md
│     ├─ STAGE1C-C1-C2-POC-EXECUTION-PLAN-R6-2026-12-15.md
│     ├─ STAGE1C-C1-C2-POC-REVISION-REPORT-R6-2026-12-15.md
│     └─ STAGE1C-C1-ISOLATED-VM-PROVISIONING-PLAN-2026-12-15.md
└─ ops/
   ├─ run.mjs
   ├─ registry/
   │  ├─ tool-registry.json
   │  └─ tool-registry.sha256
   └─ tests/
      └─ p1-tool-registry/
         ├─ test-dispatcher.mjs
         ├─ test-dispatcher-public.mjs
         └─ fixtures/marker.mjs
```

## Public scope

This is a curated public release of the new Jarvis control-plane component. It **does not** contain the live Jarvis workspace, private runtime configuration, sessions, memory or conversation files, credentials, client data, private projects, or the full internal script inventory. Audit reports are included as sanitized copies with local paths replaced by placeholders.

Changes are tracked in [`CHANGELOG.md`](CHANGELOG.md) and [`docs/STATUS.md`](docs/STATUS.md).
