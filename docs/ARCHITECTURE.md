# Architecture — AION/Jarvis Tool Control Plane (P1)

## Purpose

Provide a fail-closed, auditable boundary around a small set of approved tool operations before any Jarvis integration. The P1 scope is intentionally limited to four read-only tools.

## Trust boundary

```text
Caller (Jarvis / operator)
        │  stdin JSON + tool ID
        ▼
ops/run.mjs (allowlisted dispatcher)
        │  1. acquire audit lock (owner token)
        │  2. audit preflight + chain verification
        │  3. symlink-component checks + registry SHA-256 integrity check
        │  4. ID / risk / permission / approval checks
        │  5. bounded streaming stdin read + JSON Schema validation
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
- **Fail-closed preflight:** missing or malformed registry, missing hash, hash mismatch, symlinked/junctioned registry/hash/audit paths, missing audit, corrupted audit chain, audit head mismatch, or lock acquisition failure causes rejection before spawn.
- **Schema validation:** object schemas only; unknown properties rejected where `additionalProperties: false`; bounded string/integer/boolean values.
- **Bounded stdin:** reads 16 KiB chunks and stops immediately once total stdin exceeds 64 KiB, returning `INVALID_ARGS` without waiting for EOF.
- **Process isolation:** fixed executable mapping (`node` and `powershell.exe`), fixed `cwd` at the workspace root, `shell: false`, argv arrays, sanitized environment variable allowlist.
- **Path checks:** script arguments must be relative `ops/...` paths; traversal and shell metacharacters are rejected; `realpath` must stay inside `ops/`; directory components reject symlinks/junctions.
- **Timeout and termination:** one `taskkill /PID <pid> /T /F` attempt with exit status/error checked, PID liveness check, and a 2-second grace period. Result includes `terminationVerified`. Fault-injection tests confirm failure is not reported as verified.
- **Output cap:** 1 MiB combined stdout/stderr; buffering stops when the limit is exceeded, one termination attempt is made, and `OUTPUT_TOO_LARGE` is reported.
- **Audit locking:** exclusive lock file with PID, timestamp, and unique token; failed-owner stale recovery is revalidated; live-owner locks are never reclaimed based on age; release removes only this process's lock.
- **Audit:** append-only JSONL records with `seq`, `prevHash`, `recordHash`, redacted input, duration, exit code, error, tool exit code, and result digest; a head file stores the expected sequence count and last hash.
- **Input transport:** JSON on stdin via `--stdin`; inline shell arguments are forbidden.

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

## Hardening status after Stage 1B R3

| Finding | Status | Notes |
|---|---|---|
| F1 — protected control path | **OPEN** | integrity anchor detects simple tampering; registry/hash/audit remain agent-writable; filesystem TOCTOU |
| F2 — runtime enforcement | **OPEN** | generic exec/direct-script/auto-index bypass not blocked by the live runtime |
| F3 — JSON quoting | Accepted | stdin transport validated by tests |
| F4 — verified termination | **Partial** | normal path + taskkill failure injection tested; independent all-descendants/orphan proof pending |
| F5 — audit integrity | **Partial** | owner-token lock and stale recovery; independent/WORM sink pending |
| F6 — resource/path safety | **Partial** | bounded streaming stdin + junction tests; full filesystem race/reparse coverage pending |
| F7 — OS-level read-only | **Open** | policy metadata only; feasibility assessment added, no OS changes |

## Required work before integration (order accepted from review)

1. **F1:** move registry, integrity anchor, and audit sink to an admin-owned control root outside the agent-writable workspace, with verified ACLs and an admin-only update procedure.
2. **F5:** independent/protected audit service or WORM sink with external trust anchor.
3. **F4:** independent proof of descendant/orphan termination and additional fault tests.
4. **F6:** filesystem race/TOCTOU handling and exhaustive reparse-point coverage.
5. **F7:** restricted OS execution identity/sandbox with negative filesystem tests.
6. **F2:** enforce the dispatcher through a runtime policy/adapter and block generic exec, direct script execution, and auto-index bypass paths; prove with negative tests.
7. **Independent review**, then separate activation approval.

No live runtime configuration or activation is represented by this repository.
