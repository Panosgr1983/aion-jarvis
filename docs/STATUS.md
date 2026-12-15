# Project Status

**Last updated:** 2026-12-15 (Stage 1C C1 isolated VM provisioning plan; execution not started)

## Current status

| Area | Status |
|---|---|
| P1 dispatcher and registry | Implemented in isolated worktree |
| Private/workspace test suite | 31/31 PASS |
| Public self-contained security suite | 28/28 PASS |
| Real dispatcher execution of four tools | 4/4 exit 0 |
| Live read-only snapshot (prior Stage 1 run) | 2,631 files, 0 changed |
| F1 — admin-owned protected control path | **OPEN / HIGH** |
| F2 — runtime execution policy / bypass prevention | **OPEN / HIGH** |
| F3 — stdin transport | Accepted (bounded streaming + stalled timeout) |
| F4 — verified process termination | **PARTIAL** (3-level descendants + taskkill failure injection; independent OS-level proof pending) |
| F5 — audit integrity | **PARTIAL** (control-lock serialization + multi-process tests; independent/WORM sink pending) |
| F6 — path/output safety | **PARTIAL** (stalled timeout + junction tests; full filesystem race coverage pending) |
| F7 — OS-level read-only | **OPEN / HIGH** (feasibility assessment only) |
| Integration readiness | **NOT READY** |
| Live Jarvis activation | **Not approved / not done** |

## Stage 1B R4 response

- **Lock atomicity (F5):** added a short-lived control lock that serializes stale recovery and ownership-verified release of the main audit lock. Multi-process public tests cover 4 concurrent calls and 3 concurrent callers recovering one dead-owner lock, with valid audit chains.
- **Stalled stdin (F6):** stdin reading is now async event-based with a 5-second total timeout; small input that never reaches EOF returns `INVALID_ARGS` without spawning. Bounded 64 KiB streaming remains.
- **Process descendants (F4):** timeout fixture now creates parent → child → grandchild and verifies all three PIDs are dead. Failure injection still confirms `terminationVerified: false`.
- **Symlink/filesystem (F6):** registry and audit-state directory junction tests remain; control-lock symlink checks added. File symlinks are unavailable in this environment (EPERM).
- **Audit protection:** added [`audit/P1-AUDIT-PROTECTION-ASSESSMENT-2026-12-15.md`](audit/P1-AUDIT-PROTECTION-ASSESSMENT-2026-12-15.md).

## Why integration is not ready

- **F1:** Registry, SHA-256 anchor, and audit files remain in an agent-writable path. The control root must move to an admin-owned location with restrictive ACLs and an admin-only update procedure; filesystem TOCTOU and external lock bypass remain until then.
- **F2:** The installed runtime still allows generic exec, direct script execution, and auto-index discovery outside the dispatcher.
- **F7:** The approved tools do not run under an OS-enforced read-only identity or sandbox.

## Residual R4 limitations

- The control lock itself still relies on revalidated delete for its rare stale recovery; Node's filesystem API does not provide a fully atomic conditional unlink on Windows. A protected OS-level service is required for complete atomicity.
- Parent/child/grandchild termination proof is test-level, not an independent OS-level process-table/ETW audit.
- Audit hash chain + lock remains tamper-evident, not tamper-proof.

## Roadmap (order accepted from independent review)

1. **F1** — Admin-owned Control Plane: registry, integrity anchor, ACLs, admin-only update mechanism.
2. **F5** — Independent Audit Service: protected audit sink, external trust anchor, transactional appends.
3. **F4** — Verified Process Termination: independent OS-level descendants/orphan proof.
4. **F6** — Resource and Path Safety: full filesystem race/TOCTOU handling and reparse coverage.
5. **F7** — OS-level Read-only: restricted execution identity/sandbox and negative filesystem tests.
6. **F2** — Runtime Enforcement: mandatory dispatcher use and technical blocking of alternate execution paths.
7. **Independent Review** — fresh source inspection, adversarial tests, and isolated runtime verification.

No integration or activation work starts before these steps close.

## Update policy

Each material update to this public repository is recorded in [`../CHANGELOG.md`](../CHANGELOG.md) and this status page.

## Update log

- **2026-12-15 — Stage 1C C1 isolated VM provisioning plan (documentation only):** added plan for VM/hypervisor/baseline/runId/evidence VHDX/host destination, written isolation scope and `VM_READINESS_GATE` prerequisites. C1 execution NOT STARTED; no VM, accounts, ACLs, host, OpenClaw, Jarvis or production changes. C2/C3/integration/activation remain NOT APPROVED.
- **2026-12-15 — Stage 1C C1/C2 PoC plan revision R6 (documentation only):** clarified that successful `UnloadUserProfile(hToken, hProfile)` closes `hProfile` and no second `CloseHandle` is called; on `FALSE` record immediate `GetLastError` and do not arbitrarily manipulate the handle; distinct `PROFILE_UNLOAD_SUCCEEDED`/`PROFILE_UNLOAD_FAILED` states and updated acceptance tests. R4 hypervisor separation retained. C1/C2/C3 remain NOT APPROVED; no execution; status remains **NOT READY**.
- **2026-12-15 — Stage 1C C1/C2 PoC plan revision R5 (documentation only):** clarified `hProfile` semantics — retained open and available until `UnloadUserProfile`; other registry handles to `HKCU`/`HKEY_USERS` close before unload; after `UnloadUserProfile` record actual result/LastError and handle disposition; added §5.4.0 handle table and premature-close fault-injection test. R4 hypervisor separation retained. C1/C2/C3 remain NOT APPROVED; no execution; status remains **NOT READY**.
- **2026-12-15 — Stage 1C C1/C2 PoC plan revision R4 (documentation only):** added `BROKER_PROFILE_UNLOAD_AND_RESOURCE_CLEANUP` with 12-step lifecycle, discrete states, fail-closed unload behavior and validation tests; split Phase 2 evidence into Guest OS Absence Verification (`guest-absence-verification.json`) and Hypervisor Snapshot Attestation (`hypervisor-snapshot-attestation.json`), with independent correlation (`independent-rollback-verification.json`) and fail-closed rules; final manifest covers all four phase2 files. R1/R2/R3 preserved. C1/C2/C3 remain NOT APPROVED; no execution; status remains **NOT READY**.
- **2026-12-15 — Stage 1C C1/C2 PoC plan revision R3 (documentation only):** added explicit `LoadUserProfile` before broker DPAPI CurrentUser decrypt and `UnloadUserProfile` after broker/Job Object termination, with batch-token test and fail-closed behavior; added Phase 2 second evidence collection/transfer cycle via dedicated phase2 VHDX with independent verifier absence checks and final manifest coverage; added minimal-privileges rule (`SeAssignPrimaryTokenPrivilege` only if isolated test proves necessary). R1/R2 corrections preserved. C1/C2/C3 remain NOT APPROVED; no execution; status remains **NOT READY**.
- **2026-12-15 — Stage 1C C1/C2 PoC plan revision R2 final (documentation only):** assessed transfer options and selected offline dedicated evidence virtual disk (VHDX/VMDK) with fail-closed flow; two-phase manifests (`pre-rollback-manifest.json`, `final-evidence-manifest.json`, `SHA256SUMS`) finalized only after rollback; CurrentUser DPAPI vs LocalMachine comparison, exact credential lifecycle and batch-logon broker launch model (no `Start-Process -Credential`/`runas`); independent C1/C2 VM/snapshot/run/evidence lifecycle; status header date corrected. C1/C2/C3 remain NOT APPROVED; no execution; status remains **NOT READY**.
- **2026-12-15 — Stage 1C C1/C2 PoC plan revision R1 (documentation only):** VM-only baseline; `LOCALLY_PROTECTED_CHECKPOINT` classification; explicit broker identity/pipe SIDs/IPC validation; mandatory evidence export before rollback. C1/C2/C3 remain NOT APPROVED; no system changes; status remains **NOT READY**.
- **2026-12-15 — Stage 1C C1/C2 PoC execution plan (plan only):** added exact target paths, test accounts, ACLs, actions, tests, rollback and approval checklist for C1 Protected Control Plane and C2 OS-isolated Runner. No changes executed; C1/C2/C3 not approved; status remains **NOT READY**.
- **2026-12-15 — Stage 1C design & feasibility (no implementation):** published Protected Execution Architecture, Protected Control Plane design, Runtime Enforcement inventory/design, OS Isolation design, and read-only feasibility evidence. No live OpenClaw/Gateway/Windows/ACL/account/production changes; status remains **NOT READY**; no activation.
- **2026-12-15 — Stage 1B R4 atomicity & runtime boundary proof:** control-lock serialization, multi-process concurrency tests, stalled stdin timeout, 3-level process descendant tests, audit protection assessment. Private 31/31, public 28/28, real tools 4/4. Integration **NOT READY**; no activation.
- **2026-12-15 — Stage 1B R3 reliability & resource hardening:** bounded streaming stdin; owner-token audit lock and safer stale recovery; taskkill failure injection; registry/audit junction tests; F7 feasibility assessment. Private 31/31, public 26/26, real tools 4/4. Integration **NOT READY**; no activation.
- **2026-12-15 — Independent review response (R2):** responded to independent review of commit `617e2f4`; added termination verification, audit locking, bounded output/input, public self-contained test suite, and F7 documentation. No activation.
- **2026-12-15 — Initial public release:** published sanitized P1 dispatcher source, registry, tests, and audit reports. No activation or runtime change.
