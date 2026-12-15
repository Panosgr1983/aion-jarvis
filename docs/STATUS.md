# Project Status

**Last updated:** 2026-12-15 (Stage 1B R3 reliability & resource hardening)

## Current status

| Area | Status |
|---|---|
| P1 dispatcher and registry | Implemented in isolated worktree |
| Private/workspace test suite | 31/31 PASS |
| Public self-contained security suite | 26/26 PASS |
| Real dispatcher execution of four tools | 4/4 exit 0 |
| Live read-only snapshot (prior Stage 1 run) | 2,631 files, 0 changed |
| F1 — admin-owned protected control path | **OPEN / HIGH** |
| F2 — runtime execution policy / bypass prevention | **OPEN / HIGH** |
| F3 — stdin transport | Accepted |
| F4 — verified process termination | **PARTIAL** (taskkill failure injection added; independent all-descendants proof pending) |
| F5 — audit integrity | **PARTIAL** (owner-token lock + safer stale recovery; independent/WORM sink pending) |
| F6 — path/output safety | **PARTIAL** (bounded stdin streaming + junction tests; filesystem race/TOCTOU pending) |
| F7 — OS-level read-only | **OPEN / HIGH** (feasibility assessment only) |
| Integration readiness | **NOT READY** |
| Live Jarvis activation | **Not approved / not done** |

## Stage 1B R3 response

R3 accepted and addressed the additional technical issues from the R2 review:

- **Bounded stdin streaming (F6):** `readStdinLimited()` reads 16 KiB chunks and stops immediately when input exceeds 64 KiB. A public test sends >64 KiB without EOF and verifies the dispatcher returns without waiting for the full input.
- **Lock ownership / stale recovery (F5):** locks include a unique `token`; `releaseAuditLock()` removes only this process's lock; live-owner locks are never reclaimed based on age alone; dead-owner locks are revalidated before removal. Tests cover dead-owner recovery, live-owner age case, and foreign-owner release.
- **Taskkill failure injection (F4):** fixture patches `taskkill.exe` to a missing executable; dispatcher reports `TIMEOUT` with `terminationVerified: false`, and cleanup is verified.
- **Symlink/junction fixtures (F6):** registry directory junction → `REGISTRY_INVALID`; audit state directory junction → `AUDIT_UNAVAILABLE`; no spawn occurs. Registry, hash, and audit state components are checked before use.
- **F7 feasibility assessment:** added [`audit/P1-F7-OS-READ-ONLY-FEASIBILITY-2026-12-15.md`](audit/P1-F7-OS-READ-ONLY-FEASIBILITY-2026-12-15.md); no OS/ACL/account changes were made.

## Why integration is not ready

- **F1:** Registry, SHA-256 anchor, and audit files remain in an agent-writable path. The control root must move to an admin-owned location with restrictive ACLs and an admin-only update procedure; filesystem TOCTOU remains until then.
- **F2:** The installed runtime still allows generic exec, direct script execution, and auto-index discovery outside the dispatcher.
- **F7:** The approved tools do not run under an OS-enforced read-only identity or sandbox.

## Roadmap (order accepted from independent review)

1. **F1** — Admin-owned Control Plane: registry, integrity anchor, ACLs, admin-only update mechanism.
2. **F5** — Independent Audit Service: protected audit sink, external trust anchor, locking, concurrency evidence.
3. **F4** — Verified Process Termination: independent all-descendants proof and orphan checks (failure injection now covered).
4. **F6** — Resource and Path Safety: full filesystem race/TOCTOU handling and exhaustive reparse audit.
5. **F7** — OS-level Read-only: restricted execution identity/sandbox and negative filesystem tests.
6. **F2** — Runtime Enforcement: mandatory dispatcher use and technical blocking of alternate execution paths.
7. **Independent Review** — fresh source inspection, adversarial tests, and isolated runtime verification.

No integration or activation work starts before these steps close.

## Update policy

Each material update to this public repository is recorded in [`../CHANGELOG.md`](../CHANGELOG.md) and this status page.

## Update log

- **2026-12-15 — Stage 1B R3 reliability & resource hardening:** bounded streaming stdin; owner-token audit lock and safer stale recovery; taskkill failure injection; registry/audit junction tests; F7 feasibility assessment. Private 31/31, public 26/26, real tools 4/4. Integration **NOT READY**; no activation.
- **2026-12-15 — Independent review response (R2):** responded to independent review of commit `617e2f4`; added termination verification, audit locking, bounded output/input, a public self-contained test suite, and F7 documentation. Statuses remained F1/F2/F7 open; F4/F5/F6 partial; integration **NOT READY**. No activation.
- **2026-12-15 — Initial public release:** published sanitized P1 dispatcher source, registry, tests, and audit reports. No activation or runtime change.
