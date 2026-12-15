# AION/Jarvis Control Plane

Public, sanitized source release of the **P1 allowlisted tool dispatcher** for the AION/Jarvis operating layer.

> **Status:** isolated implementation and Stage 1B hardening only. **Not activated in Jarvis.** Integration readiness is **NOT READY** after independent review of commit `617e2f4`: **F1 OPEN**, **F2 OPEN**, **F4 PARTIAL**, **F5 PARTIAL**, **F6 PARTIAL**, **F7 OPEN**.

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
| Private/workspace suite | **26/26 PASS** (recorded 2026-12-15) |
| Public self-contained suite | **19/19 PASS** (reproducible from this repository) |
| Real dispatcher executions | **4/4 exit 0** (recorded 2026-12-15) |
| Read-only snapshot (prior Stage 1 run) | 2,631 files, **0 changed** |
| F1 — protected control path | **OPEN / HIGH** |
| F2 — runtime enforcement | **OPEN / HIGH** |
| F3 — stdin transport | Accepted |
| F4 — verified process termination | **PARTIAL** (taskkill failure injection pending) |
| F5 — audit integrity | **PARTIAL** (locking added; independent/WORM sink pending) |
| F6 — path/output safety | **PARTIAL** (bounded output/input added; symlink fixtures pending) |
| F7 — OS-level read-only | **OPEN / HIGH** (new independent-review finding) |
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

1. Acquires an exclusive audit lock (fail-closed on timeout), then checks the audit log and registry integrity before executing anything.
2. Accepts only a hardcoded set of four tool IDs that also exist in the explicit registry.
3. Enforces risk (`READ`), permissions (`workspace.read`), and approval policy.
4. Validates JSON input against each tool's schema; unknown fields are rejected; stdin input is capped at 64 KiB.
5. Spawns a fixed executable and fixed argv with `shell: false`, fixed cwd, and a sanitized environment.
6. Enforces timeout with a single process-tree termination attempt, checks termination status/PID state, and applies a post-kill grace period.
7. Caps output without unbounded buffering and returns explicit `OUTPUT_TOO_LARGE` errors.
8. Writes a redacted, hash-chained audit record and a head record, then releases the lock.

The registry is the authority for allowed tools. The existing auto-generated tool index is not read by the dispatcher.

## Test evidence

Full recorded results are in [`docs/TEST-RESULTS.md`](docs/TEST-RESULTS.md) and the audit reports under [`docs/audit/`](docs/audit/).

```text
Private/workspace suite:  SUMMARY total=26 passed=26 failed=0
Public self-contained:    SUMMARY total=19 passed=19 failed=0
```

The public suite needs only files in this repository and runs against temporary fixtures. The private suite is published as the exact suite used in the private development workspace; it copies dispatcher and supporting scripts from the host workspace, so the private underlying scripts are not required for the public suite but are required for the private integration suite.

## Security model and known limitations

Implemented controls include explicit allowlisting, schema validation, fail-closed registry/audit checks, no-shell spawning, timeout termination with PID verification, bounded output/input, registry SHA-256 verification, audit locking, and a tamper-evident audit chain.

**Not yet enforced in the live runtime:**

- **F1 — OPEN:** the registry, hash anchor, and audit files remain under an agent-writable worktree path. An admin-owned control directory outside the agent workspace with restrictive ACLs and an admin-only update procedure is required before integration.
- **F2 — OPEN:** the active OpenClaw/Jarvis runtime can still bypass the dispatcher through generic shell access, direct script execution, or auto-index discovery. Enforcing the dispatcher requires a runtime execution policy, which has not been applied.
- **F7 — OPEN:** `READ`/`workspace.read` is policy metadata only. Tools execute in the same Windows user context as Jarvis, without OS-level read-only or sandbox enforcement.
- **F4/F5/F6 — PARTIAL:** normal-path termination, locking, and bounded output are improved and tested, but failure injection, an independent audit sink, and dedicated symlink tests remain open.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`SECURITY.md`](SECURITY.md), and [`docs/audit/P1-INDEPENDENT-REVIEW-RESPONSE-2026-12-15.md`](docs/audit/P1-INDEPENDENT-REVIEW-RESPONSE-2026-12-15.md).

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
│     └─ P1-INDEPENDENT-REVIEW-RESPONSE-2026-12-15.md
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
