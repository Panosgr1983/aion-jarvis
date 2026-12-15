# Architecture — AION/Jarvis Tool Control Plane (P1)

## Purpose

Provide a fail-closed, auditable boundary around a small set of approved tool operations before any Jarvis integration. The P1 scope is intentionally limited to four read-only tools.

## Trust boundary

```text
Caller (Jarvis / operator)
        │  stdin JSON + tool ID
        ▼
ops/run.mjs (allowlisted dispatcher)
        │  1. acquire audit lock (owner token; control-lock serialized mutations)
        │  2. audit preflight + chain verification
        │  3. symlink-component checks + registry SHA-256 integrity check
        │  4. ID / risk / permission / approval checks
        │  5. bounded streaming stdin (64 KiB, 5s stalled timeout) + schema validation
        │  6. fixed executable + argv, shell:false, sanitized env
        ▼
Approved tool script (read-only policy metadata only)
        │
        ▼
Audit chain record + head update + owner-verified lock release
```

## Registry model

`ops/registry/tool-registry.json` is the explicit allowlist. It contains only the four approved IDs, read-only risk, `workspace.read` permission, fixed executable/argv definitions, JSON input schemas, and timeouts.

`ops/registry/tool-registry.sha256` anchors the exact bytes of the registry file. Both must match before a tool can run. Registry, hash, and audit path components are checked for symlinks/junctions before use. The legacy auto-index (`ops/state/tool-registry.json`) is discovery-only and is never consulted by the dispatcher.

## Dispatcher controls

- **Allowlist:** hardcoded `APPROVED_IDS` plus exact registry membership; unknown or extra IDs are rejected.
- **Fail-closed preflight:** missing/malformed registry, missing/mismatched hash, symlinked/junctioned registry/hash/audit paths, missing/corrupt audit, head mismatch, or lock acquisition failure causes rejection before spawn.
- **Schema validation:** object schemas only; unknown properties rejected where `additionalProperties: false`; bounded string/integer/boolean values.
- **Bounded stdin:** async stream read in 16 KiB chunks; stops immediately once total input exceeds 64 KiB; stalled input times out after 5 seconds; both return `INVALID_ARGS`.
- **Process isolation:** fixed executable mapping (`node` and `powershell.exe`), fixed cwd at workspace root, `shell: false`, argv arrays, sanitized environment allowlist.
- **Path checks:** script arguments must be relative `ops/...` paths; traversal and shell metacharacters rejected; `realpath` must stay inside `ops/`; path components reject symlinks/junctions.
- **Timeout and termination:** one `taskkill /PID <pid> /T /F` attempt with exit status/error check, PID liveness check, and 2-second grace period; result includes `terminationVerified`; fault-injection tests cover failure; tree tests cover parent→child→grandchild.
- **Output cap:** 1 MiB combined stdout/stderr; buffering stops at the limit, one termination attempt, explicit `OUTPUT_TOO_LARGE`.
- **Audit locking:** main lock created with atomic `wx` and `{pid, ts, token}`. A short-lived control lock serializes stale recovery and ownership-verified release. Dead-owner locks are revalidated; live-owner locks are never reclaimed by age; release removes only this process's lock. Residual: control-lock recovery still uses revalidated delete because Node lacks an atomic conditional unlink on Windows.
- **Audit:** append-only JSONL records with `seq`, `prevHash`, `recordHash`, redacted input, duration, exit code, error, tool exit code, result digest; head file stores expected count and last hash.
- **Input transport:** stdin JSON via `--stdin`; inline shell arguments forbidden.

### Exit codes

| Code | Meaning |
|---:|---|
| 0 | OK |
| 2 | Invalid arguments / unknown tool |
| 3 | Permission denied |
| 4 | Approval required |
| 5 | Timeout |
| 6 | Tool failed / tool exit non-zero |
| 7 | Validation failed (including output too large) |
| 8 | Registry or audit failure |

## Hardening status after Stage 1B R4

| Finding | Status | Notes |
|---|---|---|
| F1 — protected control path | **OPEN** | registry/hash/audit remain agent-writable; filesystem TOCTOU |
| F2 — runtime enforcement | **OPEN** | generic exec/direct-script/auto-index bypass not blocked |
| F3 — JSON quoting | Accepted | bounded streaming + stalled timeout |
| F4 — verified termination | **Partial** | 3-level descendant test + taskkill failure injection; independent OS-level proof pending |
| F5 — audit integrity | **Partial** | control-lock serialized mutations + multi-process tests; independent/WORM sink pending |
| F6 — resource/path safety | **Partial** | stalled timeout + junction tests; full filesystem race/file-symlink coverage pending |
| F7 — OS-level read-only | **Open** | feasibility assessment only; no OS changes |

## Required work before integration (order accepted from review)

1. **F1:** admin-owned control root outside the agent workspace, verified ACLs, admin-only update procedure.
2. **F5:** protected/independent audit service or WORM sink with external trust anchor and transactional append.
3. **F4:** independent OS-level descendant/orphan proof.
4. **F6:** filesystem race/TOCTOU handling and exhaustive reparse coverage.
5. **F7:** restricted OS execution identity/sandbox with negative filesystem tests.
6. **F2:** enforce dispatcher through runtime policy/adapter and block generic exec, direct scripts, and auto-index bypass; prove with negative tests.
7. **Independent review**, then separate activation approval.

No live runtime configuration or activation is represented by this repository.
