# Changelog

## 2026-12-15 — Stage 1C C1/C2 PoC plan revision R2 (documentation only)

- Added `STAGE1C-C1-C2-POC-EXECUTION-PLAN-R2-2026-12-15.md` with:
  1. Offline VM→host evidence transfer via temporary dedicated evidence virtual disk (VHDX/VMDK); no shared folders/clipboard/network; stop gate if unsupported.
  2. Two manifest/verification cycles: phase1 pre-rollback and phase2 post-rollback covering rollback-result/absence-verification and all phase1 payload, host archive and independent verification.
  3. DPAPI CurrentUser credential model with exact files/ACLs/decryptors; batch-logon process launcher (`LogonUser(LOGON32_LOGON_BATCH)` + `CreateProcessAsUser` + Job Object); no `Start-Process -Credential`/`runas`; C2 broker minimal rights documented.
  4. C2 starts from fresh clean VM snapshot and repeats approved C1 provisioning with a new runId; C1 evidence preserved read-only and untouched.
- Added `STAGE1C-C1-C2-POC-REVISION-REPORT-R2-2026-12-15.md`.
- Updated README/STATUS/CHANGELOG; fixed STATUS last-updated date.
- No changes to dispatcher, registry, tests, OpenClaw, Gateway, Windows tasks/services/accounts/ACLs, or production.
- C1/C2/C3 remain NOT APPROVED; integration/activation NOT APPROVED.

## 2026-12-15 — Stage 1C C1/C2 PoC plan revision R1 (documentation only)

- Added `STAGE1C-C1-C2-POC-EXECUTION-PLAN-R1-2026-12-15.md` with four required corrections:
  - A: VM-only baseline, no access/read/compare of live OpenClaw or production data.
  - B: `LOCALLY_PROTECTED_CHECKPOINT` classification with explicit ACLs, limits, and four distinct integrity concepts.
  - C: dedicated `AIONPoC-Broker` identity, explicit named-pipe SID allow/deny list, authn vs authz, strict IPC schema/limits/timeouts/rate limits, failure audit.
  - D: mandatory `EVIDENCE_EXPORT_AND_VERIFICATION` to `C:\AION-PoC-Evidence\<runId>\` with SHA-256 manifest, host copy, independent verification, and rollback result outside PoC root.
- Added `STAGE1C-C1-C2-POC-REVISION-REPORT-2026-12-15.md` with findings table and consistency checks.
- Updated README/STATUS/CHANGELOG for the revision.
- No changes to dispatcher, registry, tests, OpenClaw, Gateway, Windows tasks/services/accounts/ACLs, or production.
- C1/C2/C3 remain NOT APPROVED; integration/activation NOT APPROVED.

## 2026-12-15 — Stage 1C C1/C2 PoC execution plan (plan only)

- Added `STAGE1C-C1-C2-POC-EXECUTION-PLAN-2026-12-15.md` with:
  - isolated VM-first target and explicit forbidden zones,
  - exact C1/C2 test root paths, files, accounts, ACLs, DPAPI credential handling,
  - broker/audit independent verification and interrupted-execution journal model,
  - C2 runner identity, Job Object process-tree contract, filesystem/network tests,
  - rollback and approval checklist.
- No changes executed; C1/C2/C3 not approved; status remains **NOT READY**; no activation.

## 2026-12-15 — Stage 1C protected execution architecture (design & feasibility)

- Added Stage 1C master architecture: Protected Control Plane, Runtime Enforcement, OS Isolation.
- Added Protected Control Plane design (admin-owned service, ACLs, approvals, protected audit/anchors, admin-only update procedure).
- Added Runtime Enforcement inventory/design based on read-only inspection of OpenClaw 2026.5.7 config/docs (coding profile, exec/elevated/sandbox defaults, hooks/plugins, cron/tasks, gateway `/tools/invoke` and Control UI) and bypass test plan.
- Added OS Isolation design (low-privilege runner identity, ACLs, Job Object process-tree contract distinguishing `parentTerminationVerified` vs `processTreeTerminationVerified`, network restrictions).
- Added read-only feasibility evidence. No live OpenClaw, Gateway, Windows tasks/services/accounts/ACLs, or production changes were made.
- Status remains **NOT READY**; F1/F2/F7 OPEN; F4/F5/F6 PARTIAL; no activation.

## 2026-12-15 — Stage 1B R4 atomicity & runtime boundary proof

- F5: added short-lived control lock serializing stale recovery and verified release of main audit lock; foreign/live-owner protections retained.
- Added adversarial public concurrency tests: 4 simultaneous calls, and 3 simultaneous callers recovering one dead-owner lock with valid audit chain.
- F6/F3: switched stdin to async event-based bounded streaming with a 5-second stalled-input timeout; added stalled small-input test.
- F4: marker tree now creates parent→child→grandchild; timeout test verifies all three are dead; fault-injection cleanup covers all three.
- F6: added control-lock symlink check; directory junction tests retained.
- Added `docs/audit/P1-AUDIT-PROTECTION-ASSESSMENT-2026-12-15.md`.
- Private/workspace suite 31/31 PASS; public self-contained suite 28/28 PASS; real approved tools 4/4 exit 0.
- Status remains **NOT READY**: F1/F2/F7 OPEN; F4/F5/F6 PARTIAL; no activation.

## 2026-12-15 — Stage 1B R3 reliability & resource hardening

- F6: replaced full stdin read with bounded streaming read (16 KiB chunks, stop immediately above 64 KiB); added no-EOF streaming test.
- F5: added per-process lock tokens, ownership-verified release, revalidated dead-owner stale recovery, and no age-only reclaim of live-owner locks.
- F4: added taskkill failure-injection test confirming `terminationVerified: false` on failure.
- F6: added registry and audit-state directory junction tests and symlink-component checks before registry/hash/audit use.
- Added F7 OS-level read-only feasibility assessment (no OS/ACL/account changes).
- Private/workspace suite 31/31 PASS; public self-contained suite 26/26 PASS; real approved tools 4/4 exit 0.
- Status remained **NOT READY**: F1/F2/F7 OPEN; F4/F5/F6 PARTIAL; no activation.

## 2026-12-15 — Independent review response (R2)

- Accepted independent review findings for commit `617e2f4`: F1 OPEN, F2 OPEN, F4/F5/F6 PARTIAL, F7 NEW OPEN.
- F4: added `taskkill` status/error checks, PID liveness verification, `terminationVerified`, single termination attempt, and parent/child process-tree test.
- F5: added exclusive audit lock with stale-lock recovery and a public concurrency test.
- F6: bounded output buffering, stdin 64 KiB limit, symlink checks; public self-contained test suite added.
- Private suite 26/26 PASS; public suite 19/19 PASS; real tools 4/4 exit 0.
- Documented F7 and updated status to **NOT READY**; no activation.

## 2026-12-15 — Initial public release

- Published the isolated P1 allowlisted tool dispatcher, registry, SHA-256 anchor, tests, fixture, and sanitized audit reports.
- Status: integration **NOT READY**; no live activation.
