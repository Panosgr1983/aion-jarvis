# AION/Jarvis Control Plane

Public, sanitized source release of the **P1 allowlisted tool dispatcher** for the AION/Jarvis operating layer.

> **Status:** isolated implementation and Stage 1 hardening only. **Not activated in Jarvis.** Integration readiness is **NOT READY** because F1 (protected admin-owned control path) is **PARTIAL** and F2 (runtime execution policy / bypass prevention) is **OPEN**.

## What this repository contains

- The allowlisted tool dispatcher: [`ops/run.mjs`](ops/run.mjs)
- The explicit four-tool registry: [`ops/registry/tool-registry.json`](ops/registry/tool-registry.json)
- The registry SHA-256 integrity anchor: [`ops/registry/tool-registry.sha256`](ops/registry/tool-registry.sha256)
- The 25-test security/regression suite: [`ops/tests/p1-tool-registry/test-dispatcher.mjs`](ops/tests/p1-tool-registry/test-dispatcher.mjs)
- Test fixture: [`ops/tests/p1-tool-registry/fixtures/marker.mjs`](ops/tests/p1-tool-registry/fixtures/marker.mjs)
- Public documentation and recorded audit reports under [`docs/`](docs/)

## At a glance

| Item | Status |
|---|---|
| Allowlist | 4 read-only tool IDs |
| Dispatcher tests | **25/25 PASS** (recorded 2026-12-15) |
| Real dispatcher executions | **4/4 exit 0** (recorded 2026-12-15) |
| Read-only snapshot | 2,631 files, **0 changed** |
| Stage 1 hardening | F3–F6 closed with local evidence; F1 partial; F2 open |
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

1. Checks the audit log and registry integrity before executing anything.
2. Accepts only a hardcoded set of four tool IDs that also exist in the explicit registry.
3. Enforces risk (`READ`), permissions (`workspace.read`), and approval policy.
4. Validates JSON input against each tool's schema; unknown fields are rejected.
5. Spawns a fixed executable and fixed argv with `shell: false`, fixed cwd, and a sanitized environment.
6. Enforces timeout with a process-tree kill and post-kill grace period.
7. Caps output and returns explicit `OUTPUT_TOO_LARGE` errors.
8. Writes a redacted, hash-chained audit record and a protected head record.

The registry is the authority for allowed tools. The existing auto-generated tool index is not read by the dispatcher.

## Test evidence

Full recorded results are in [`docs/TEST-RESULTS.md`](docs/TEST-RESULTS.md) and the audit reports under [`docs/audit/`](docs/audit/).

```text
SUMMARY total=25 passed=25 failed=0
```

The test suite is published as the exact suite used in the private development workspace. It creates isolated fixtures by copying the dispatcher and supporting scripts from the host workspace; those private underlying scripts are not included in this public repository. See [Test results](docs/TEST-RESULTS.md) for recorded outputs and limitations.

## Security model and known limitations

Implemented controls include explicit allowlisting, schema validation, fail-closed registry/audit checks, no-shell spawning, timeout termination, output limits, registry SHA-256 verification, and a tamper-evident audit chain.

**Not yet enforced in the live runtime:**

- **F1 — PARTIAL:** the registry and audit files are still under an agent-writable worktree path. An admin-owned control directory outside the agent workspace with restrictive ACLs is required before integration.
- **F2 — OPEN:** the active OpenClaw/Jarvis runtime can still bypass the dispatcher through generic shell access, direct script execution, or auto-index discovery. Enforcing the dispatcher requires a runtime execution policy, which has not been applied.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`SECURITY.md`](SECURITY.md), and [`docs/audit/P1-STAGE1B-CONTROL-PLANE-GAP-REPORT-2026-12-15.md`](docs/audit/P1-STAGE1B-CONTROL-PLANE-GAP-REPORT-2026-12-15.md).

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
│     └─ P1-STAGE1B-CONTROL-PLANE-GAP-REPORT-2026-12-15.md
└─ ops/
   ├─ run.mjs
   ├─ registry/
   │  ├─ tool-registry.json
   │  └─ tool-registry.sha256
   └─ tests/
      └─ p1-tool-registry/
         ├─ test-dispatcher.mjs
         └─ fixtures/marker.mjs
```

## Public scope

This is a curated public release of the new Jarvis control-plane component. It **does not** contain the live Jarvis workspace, private runtime configuration, sessions, memory or conversation files, credentials, client data, private projects, or the full internal script inventory. Audit reports are included as sanitized copies with local paths replaced by placeholders.

Changes are tracked in [`CHANGELOG.md`](CHANGELOG.md) and [`docs/STATUS.md`](docs/STATUS.md).
