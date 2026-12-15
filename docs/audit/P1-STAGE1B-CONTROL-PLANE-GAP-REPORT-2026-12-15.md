# P1 — Stage 1B Control-Plane Hardening: Gap Report

**Ημερομηνία:** 2026-12-15  
**Branch:** `feature/p1-tool-registry-20261215`  
**Worktree:** `<worktree>`  
**Scope:** isolated worktree only. Καμία activation, merge, live runtime/config αλλαγή.

## 1. Status

- **F3–F6:** CLOSED (dispatcher hardening, 25/25 tests).
- **F1:** **PARTIAL / NOT CLOSED** — υπάρχει SHA-256 integrity check, αλλά registry/hash/audit βρίσκονται ακόμη σε agent-writable worktree path· δεν υπάρχει admin-owned ACL.
- **F2:** **OPEN / NOT CLOSED** — δεν υπάρχει runtime execution policy που να επιβάλλεται από το OpenClaw πριν το `run.mjs`.
- **Stage 1B:** **NOT READY**.
- **Activation:** NOT APPROVED / NOT DONE.

## 2. F1 — Protected Control Path

### Current state (failure)
- `ops/run.mjs` uses `ops/registry/tool-registry.json`, `ops/registry/tool-registry.sha256`, and `ops/state/tool-audit.jsonl`.
- Same Windows account can write/delete these files. Hash verification detects tampering, but does not prevent it (as required by F1).
- No admin-owned directory/ACL, no effective-permission verification, no agent-side adversarial write test.

### Required design (not implemented)
- Production control root: `C:\ProgramData\AION\control\` (outside agent workspace).
- Ownership: `BUILTIN\Administrators`; `SYSTEM` full control.
- ACL: Administrators/SYSTEM FullControl; agent/User ReadAndExecute only on `registry\` and `audit\`; no Write/Delete/ChangePermissions.
- Registry and integrity anchor: admin-only write, atomic replace; hash stored in protected anchor.
- Audit history: append-only sink (or admin-owned audit service) with chain/head protected from agent modification.
- Admin update procedure: dedicated elevated command/script; validate schema + tests + update hash + audit admin change; no agent invocation.
- Required tests: non-admin write/replace/delete/rename attempts denied; inherited ACL audit; ownership check; agent-side tampering attempt; admin update success; rollback.

**Why not done here:** creating an admin-owned path outside the agent-writable worktree requires changing ACLs outside the authorized isolated worktree and/or an admin control-plane setup. That was not authorized in this stage. No ACL changes were made.

## 3. F2 — Runtime Execution Surface Inventory

| Surface | Current status | Can bypass dispatcher? |
|---|---|---|
| OpenClaw `exec` / shell | Available to Jarvis via runtime tools | **YES** — direct `node ops/...` allowed |
| Direct script execution | `ops/verify.mjs`, `ops/aion-search.ps1`, etc. executable | **YES** |
| Auto-index `ops/tool-registry.mjs` | Discovery of 3,370 scripts; `find` read-only | **YES** for discovery; scripts can be run manually |
| `ops/run.mjs` | New allowlisted dispatcher in worktree | Only if used |
| OpenClaw tool registry / native tools | Existing runtime tools unchanged | **YES** until runtime policy integration |
| Cron/schedulers | Disabled | No active job path; not an enforcement boundary |

### Bypass evidence
- Real direct tool execution outside `ops/run.mjs` succeeded (e.g. `node ops/verify.mjs --no-security`, `node ops/aion-search.ps1 ...`).
- `ops/run.mjs` is not registered/activated in OpenClaw; the active runtime does not know it.
- 25/25 dispatcher tests prove the dispatcher behaves correctly when used; they do **not** prove Jarvis cannot bypass it.

## 4. F2 Enforcement Architecture (design; not activated)

1. Add a runtime policy boundary in the OpenClaw integration layer, not in prompts.
2. Expose only the four approved operations via an OpenClaw tool adapter that invokes `run.mjs` with stdin JSON.
3. Restrict/deny generic exec and direct script execution for the Jarvis execution context; auto-index remains discovery-only and cannot execute.
4. Enforce permissions/approval in the adapter before spawning; dispatcher re-validates (defense in depth).
5. Keep existing tools intact; no live config change without separate approval.
6. Prove negative paths: direct exec, auto-index, shell, alternate wrapper, model tool override — all rejected by the runtime boundary.

**Architectural limitation:** the installed OpenClaw runtime can be configured/enforced only by changing active runtime configuration/permissions. That is explicitly prohibited in Stage 1B. Therefore F2 cannot be closed in this isolated worktree. No prompt-only workaround is claimed.

## 5. Threat model update

- **Adversary:** Jarvis/agent with exec/write access to workspace; compromised tool output; accidental registry/audit tampering.
- **Assets:** registry, integrity anchor, audit log/head, approved tool scripts, runtime execution policy.
- **Trust boundary:** admin-owned control plane + runtime tool policy; current worktree does not provide that boundary.
- **Mitigations present:** allowlist, schema validation, permission/risk checks, fail-closed registry/hash/audit, no-shell spawn, timeout kill, output cap, read-only snapshot evidence (2,631 files → 0 changed).
- **Residual risks:** agent-writable registry/audit (F1), generic exec/auto-index bypass (F2), admin ACL/update procedure absent, no runtime policy activation.

## 6. Existing regression tests

- Dispatcher tests: **25/25 PASS** (stdin, hashes/tamper, audit chain, output cap, timeout, etc.).
- Real worktree dispatcher execution: 4/4 approved tools exit 0; live snapshot unchanged.
- F1/F2 enforcement tests: **NOT ADDED**, because the required admin-owned control path and runtime policy are not yet implemented/authorized.

## 7. Next step

Stage 3 / separate approval required:
1. Admin-owned control path + ACL implementation and effective-permissions tests.
2. OpenClaw runtime execution-policy integration in isolated configuration, with bypass tests.
3. New Integration Readiness Review with independent inspection.
4. Activation only after a separate human decision.

**Final status:** `STAGE 1B: NOT READY` · F1 PARTIAL · F2 OPEN · no activation.
