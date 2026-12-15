# Architecture — AION/Jarvis Tool Control Plane (P1)

## Purpose

Provide a fail-closed, auditable boundary around a small set of approved tool operations before any Jarvis integration. The P1 scope is intentionally limited to four read-only tools.

## Trust boundary

```text
Caller (Jarvis / operator)
        │  stdin JSON + tool ID
        ▼
ops/run.mjs (allowlisted dispatcher)
        │  1. audit preflight + chain verification
        │  2. registry load + SHA-256 integrity check
        │  3. ID / risk / permission / approval checks
        │  4. JSON Schema validation
        │  5. fixed executable + argv, shell:false, sanitized env
        ▼
Approved tool script (read-only)
        │
        ▼
Audit chain record + head update
```

## Registry model

`ops/registry/tool-registry.json` is the explicit allowlist. It contains only the four approved IDs, read-only risk, `workspace.read` permission, fixed executable/argv definitions, JSON input schemas, and timeouts.

`ops/registry/tool-registry.sha256` anchors the exact bytes of the registry file. Both must match before a tool can run. The legacy auto-index (`ops/state/tool-registry.json`) is discovery-only and is never consulted by the dispatcher.

## Dispatcher controls

- **Allowlist:** hardcoded `APPROVED_IDS` plus exact registry membership; unknown or extra IDs are rejected.
- **Fail-closed preflight:** missing or malformed registry, missing hash, hash mismatch, symlinked registry, missing audit, corrupted audit chain, or audit head mismatch causes rejection before spawn.
- **Schema validation:** object schemas only; unknown properties rejected where `additionalProperties: false`; bounded string/integer/boolean values.
- **Process isolation:** fixed executable mapping (`node` and `powershell.exe`), fixed `cwd` at the workspace root, `shell: false`, argv arrays, sanitized environment variable allowlist.
- **Path checks:** script arguments must be relative `ops/...` paths; traversal and shell metacharacters are rejected; `realpath` must stay inside `ops/`.
- **Timeout:** `taskkill /PID <pid> /T /F` on expiry, followed by a 2-second grace period before forced resolution.
- **Output cap:** 1 MiB combined stdout/stderr; exceeding it kills the process tree and reports `OUTPUT_TOO_LARGE`.
- **Audit:** append-only JSONL records with `seq`, `prevHash`, `recordHash`, redacted input, duration, exit code, error, tool exit code, and result digest; a head file stores the expected sequence count and last hash.
- **Input transport:** JSON on stdin via `--stdin`; inline shell arguments are forbidden to avoid quoting ambiguity.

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

## Hardening status

| Finding | Status | Notes |
|---|---|---|
| F3 — JSON quoting | Closed | stdin transport validated by tests |
| F4 — timeout termination | Closed (local evidence) | process-tree kill plus post-kill grace |
| F5 — tamper-evident audit | Closed (local evidence) | hash chain and head file |
| F6 — realpath / output cap | Closed (local evidence) | realpath containment and explicit output error; no dedicated symlink fixture test |
| F1 — protected control path | **Partial** | integrity anchor detects tampering; registry/audit are still agent-writable |
| F2 — runtime enforcement | **Open** | generic exec/direct-script bypass is not blocked by the live runtime |

## Required work before integration

1. Move the registry, integrity anchor, and audit sink to an admin-owned control root outside the agent-writable workspace, with verified ACLs and an admin-only update procedure.
2. Enforce the dispatcher through a runtime policy/adapter and block generic exec, direct script execution, and auto-index bypass paths; prove with negative tests.
3. Re-run security and regression tests, perform an independent integration readiness review, and obtain separate activation approval.

No live runtime configuration or activation is represented by this repository.
