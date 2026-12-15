# Project Status

**Last updated:** 2026-12-15

## Current status

| Area | Status |
|---|---|
| P1 dispatcher and registry | Implemented in isolated worktree |
| Dispatcher tests | 25/25 PASS |
| Real dispatcher execution of four tools | 4/4 exit 0 |
| Live read-only snapshot | 2,631 files, 0 changed |
| F3 — JSON stdin transport | Closed |
| F4 — timeout termination | Closed (local evidence) |
| F5 — tamper-evident audit chain | Closed (local evidence) |
| F6 — realpath containment / output cap | Closed (local evidence) |
| F1 — admin-owned protected control path | **Partial / not closed** |
| F2 — runtime execution policy / bypass prevention | **Open / not closed** |
| Integration readiness | **NOT READY** |
| Live Jarvis activation | **Not approved / not done** |

## Why integration is not ready

- **F1:** Registry, SHA-256 anchor, and audit files remain in an agent-writable path. Integrity checks detect some tampering but cannot prevent an agent from modifying or deleting these files. The control root must move to an admin-owned location with restrictive ACLs and an admin-only update procedure.
- **F2:** The installed runtime still allows generic exec, direct script execution, and auto-index discovery outside the dispatcher. Runtime-level execution policy changes are required; prompts are not accepted as an enforcement boundary.

## Roadmap

1. **Control-plane hardening (requires separate authorization):** implement admin-owned registry/anchor/audit storage, ACL verification, and admin-only update procedure.
2. **Runtime policy integration (requires separate authorization):** expose the four approved operations through the dispatcher and block bypass paths in an isolated configuration profile; add adversarial bypass tests.
3. **Independent readiness review:** re-audit the hardened implementation and runtime integration.
4. **Activation:** only after separate explicit approval.

## Update policy

Each material update to this public repository is recorded in [`../CHANGELOG.md`](../CHANGELOG.md) and this status page.

## Update log

- **2026-12-15 — Initial public release:** published sanitized P1 dispatcher source, registry, tests, and audit reports. No activation or runtime change.
