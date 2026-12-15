# P1 — Allowlisted Tool Registry & Dispatcher Implementation Report

**Ημερομηνία:** 2026-12-15  
**Branch:** `feature/p1-tool-registry-20261215`  
**Worktree:** `<worktree>`  
**Base:** `a63ed009`  
**Node:** `v24.15.0`

## 1. Scope / status

- Implemented in isolated worktree only.
- **Δεν** έγινε merge, activation στον Jarvis, αλλαγή ενεργού runtime, models/providers, schedulers, production ή υφιστάμενων scripts/docs.
- **Status:** `IMPLEMENTED` / `VERIFIED` (isolated dev worktree).

## 2. Deliverables

| Deliverable | Path |
|---|---|
| Dispatcher | `ops/run.mjs` |
| Explicit registry (4 IDs only) | `ops/registry/tool-registry.json` |
| Test suite | `ops/tests/p1-tool-registry/test-dispatcher.mjs` |
| Test fixture | `ops/tests/p1-tool-registry/fixtures/marker.mjs` |
| This report | `ops/audit/P1-IMPLEMENTATION-REPORT-2026-12-15.md` |
| SHA-256 manifest | `ops/audit/P1-IMPLEMENTATION-MANIFEST-2026-12-15.json` |

Allowlist:
- `aion.aion-search`
- `aion.verify`
- `aion.tool-registry.find`
- `aion.tools-index.check`

## 3. Implementation controls

- Exact tool ID matching + hardcoded `APPROVED_IDS`; registry extra/unknown IDs rejected.
- Explicit registry; auto-index `ops/state/tool-registry.json` is not read.
- JSON Schema validation before spawn; unknown fields rejected.
- Permissions: `workspace.read` only· risk `READ` only· approval required if configured.
- Fixed executable mapping (`node` → `process.execPath`; `powershell.exe` → system path) and fixed `cwd=workspace`.
- `spawn` with `shell:false`; argv arrays; no arbitrary paths/commands; sanitized env.
- Timeout + process-tree kill (`taskkill /PID /T /F`).
- Audit log preflight; if audit is unavailable, execution is rejected before spawn.
- Audit log for successes, validation failures, permission denial, registry errors and timeout.
- Redaction of sensitive keys/token-like strings in audit input.
- Fail-closed on missing/malformed registry, missing schema, missing permission, audit failure, extra registry ID.

## 4. Test report — real results

Command:

```powershell
node ops/tests/p1-tool-registry/test-dispatcher.mjs
```

PowerShell output summary:

```text
PASS positive aion.aion-search
PASS positive aion.verify
PASS positive aion.tool-registry.find
PASS positive aion.tools-index.check
PASS positive verify strict gate returns TOOL_EXIT_NONZERO
PASS audit log written for positive calls
PASS unknown tool ID rejected before spawn
PASS malformed JSON rejected
PASS unknown CLI argument rejected
PASS path traversal field rejected
PASS missing required input field rejected
PASS shell metacharacters are not executed
PASS permission denial rejects before spawn
PASS timeout kills tool and audits TIMEOUT
PASS audit log failure rejects before spawn
PASS missing registry rejected
PASS malformed registry rejected
PASS missing schema rejected
PASS auto-index entry cannot bypass explicit registry
PASS extra registry ID rejected

SUMMARY total=20 passed=20 failed=0
```

Notes:
- First run: 17/20. Failures: optional schema properties (`aion.verify`) and audit preflight when audit path is a directory. Fixed and rerun: 20/20.
- Test fixtures live under `ops/tests/p1-tool-registry/.tmp` (removed after tests).
- `aion.verify --strict` returns dispatcher exit 6 with `toolExitCode=1` (gate failure), not a dispatcher crash.
- Positive candidate scripts read the existing read-only data sources; P1 verification results (2,631-file snapshot, 0 changes) remain the read-only evidence for the four commands.

## 5. Security review

| Requirement | Evidence |
|---|---|
| Unknown IDs rejected before spawn | `aion.nope` → exit 2, TOOL_NOT_FOUND; audit entry |
| Invalid JSON/args/extra fields rejected | exit 2; no spawn |
| Path traversal rejected | extra `path` field → INVALID_ARGS |
| Shell injection blocked | semicolon/command string → no injected file |
| Permission denial | fixture `workspace.write` → exit 3, marker absent |
| Timeout | fixture sleep + 300ms timeout → exit 5, audit TIMEOUT, marker proves spawn |
| Audit failure | audit path directory → exit 8, marker absent |
| Missing/malformed registry | exit 8, marker absent |
| Missing schema | exit 8, marker absent |
| Auto-index bypass | fake auto-index entry → aion.evil TOOL_NOT_FOUND |
| Extra registry ID | exit 8 REGISTRY_INVALID, marker absent |
| Audit trail | positive + failed calls produce JSONL records |

Residual risks / limits:
- Positive tests use copied scripts in fixture; data reads use existing absolute paths.
- No full OS-level network/filesystem trace was performed in this implementation test run; P1 read-only snapshot evidence covers selected roots.
- If audit write fails *after* a tool already started (e.g., disk full), the executed side effect cannot be undone; preflight protects the normal failure mode.
- Registry is local file; production integration must ensure it is not agent-writable.

## 6. Compatibility report

Untouched in this worktree:
- `ops/tool-registry.mjs` — remains auto-index/discovery; not modified.
- `ops/TOOL-REGISTRY.md`, `TOOLS.md`, `AGENTS.md`, `MEMORY.md` — not modified.

Notes for future integration:
- Existing `tool-registry.mjs find` is still discovery-only; new `ops/run.mjs` does not call `scan` or auto-index.
- `MEMORY.md` currently references `ops/run.mjs`; implementation exists only in worktree, not live runtime.
- Future docs update must explicitly distinguish `tool-registry.mjs` (auto-index) from `registry/tool-registry.json` (allowlist/permissions).

## 7. Rollback

No live workspace changes were made. To discard the isolated implementation:

```powershell
git -C <workspace> worktree remove --force <worktree>
git -C <workspace> branch -D feature/p1-tool-registry-20261215
```

If kept for review, no runtime impact.

## 8. Activation decision

- **Not activated** in Jarvis.
- Separate approval required for integration and activation.
