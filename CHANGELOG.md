# Changelog

## 2026-12-15 — Stage 1C C1 isolated VM provisioning plan (plan only)

- Added `STAGE1C-C1-ISOLATED-VM-PROVISIONING-PLAN-2026-12-15.md`:
  - proposed isolated Windows 11 Pro VM specification and isolation requirements;
  - required environment table: VM ID, hypervisor, `C1-BASELINE` snapshot, `runId`, evidence VHDX paths, host-side evidence destination — PENDING VM delivery;
  - written scope/isolation declaration and `VM_READINESS_GATE` checks before C1 start;
  - owner/admin actions for VM creation/delivery (developer makes no host changes).
- Updated README/STATUS/CHANGELOG.
- No VM created, no accounts/ACLs/host/OpenClaw/Jarvis/production changes; C1 execution NOT STARTED.
- C2/C3 remain NOT APPROVED; integration/activation NOT APPROVED.

## 2026-12-15 — Stage 1C C1/C2 PoC plan revision R6 (documentation only)

- Added `STAGE1C-C1-C2-POC-EXECUTION-PLAN-R6-2026-12-15.md`:
  - Successful `UnloadUserProfile(hToken, hProfile)` closes `hProfile`; no second `CloseHandle` after success.
  - On `FALSE`, immediate `GetLastError`, record error code and `PROFILE_UNLOAD_FAILED`/`CLEANUP_INCOMPLETE`; no arbitrary handle manipulation.
  - Distinct `PROFILE_UNLOAD_SUCCEEDED` / `PROFILE_UNLOAD_FAILED`; updated §5.4.0 table and acceptance tests (including no-double-close confirmation).
- Added `STAGE1C-C1-C2-POC-REVISION-REPORT-R6-2026-12-15.md`.
- Updated README/STATUS/CHANGELOG; R1–R5 preserved as history.
- No changes to dispatcher, registry, source, tests, OpenClaw, Gateway, Windows settings, or production.
- C1/C2/C3 remain NOT APPROVED; integration/activation NOT APPROVED.

## 2026-12-15 — Stage 1C C1/C2 PoC plan revision R5 (documentation only)

- Added `STAGE1C-C1-C2-POC-EXECUTION-PLAN-R5-2026-12-15.md`:
  - Clarified §5.4 step 6: `hProfile` returned by `LoadUserProfile` is retained open until `UnloadUserProfile` and not closed prematurely; other registry handles to `HKCU`/`HKEY_USERS` close before unload.
  - Added §5.4.0 handle-semantics table and post-unload handling: record actual `BOOL`/`LastError`, then perform/record handle disposition.
  - Added premature `hProfile` close fault-injection test and retained all prior R1–R4 requirements.
- Added `STAGE1C-C1-C2-POC-REVISION-REPORT-R5-2026-12-15.md`.
- Updated README/STATUS/CHANGELOG; R1/R2/R3/R4 preserved as history.
- No changes to dispatcher, registry, source, tests, OpenClaw, Gateway, Windows settings, or production.
- C1/C2/C3 remain NOT APPROVED; integration/activation NOT APPROVED.

## 2026-12-15 — Stage 1C C1/C2 PoC plan revision R4 (documentation only)

- Added `STAGE1C-C1-C2-POC-EXECUTION-PLAN-R4-2026-12-15.md`:
  - `BROKER_PROFILE_UNLOAD_AND_RESOURCE_CLEANUP`: mandatory 12-step shutdown/unload sequence, discrete states (`PROFILE_LOADED` … `PROFILE_UNLOAD_FAILED`, `CLEANUP_INCOMPLETE`), fail-closed behavior and acceptance tests; no generic `CLEANUP_SUCCESS`.
  - Split post-rollback verification into **Guest OS Absence Verification** (`guest-absence-verification.json`) and **Hypervisor Snapshot Attestation** (`hypervisor-snapshot-attestation.json`), plus **Independent correlation** (`independent-rollback-verification.json`) with `VERIFIED`/`FAILED`/`INCOMPLETE` and fail-closed rules.
  - Updated Phase 2 layout/final manifest to include all four phase2 files and their SHA-256.
- Added `STAGE1C-C1-C2-POC-REVISION-REPORT-R4-2026-12-15.md`.
- Updated README/STATUS/CHANGELOG; R1/R2/R3 preserved as history.
- No changes to dispatcher, registry, source, tests, OpenClaw, Gateway, Windows settings, or production.
- C1/C2/C3 remain NOT APPROVED; integration/activation NOT APPROVED.

## 2026-12-15 — Stage 1C C1/C2 PoC plan revision R3 (documentation only)

- Added `STAGE1C-C1-C2-POC-EXECUTION-PLAN-R3-2026-12-15.md`:
  - DPAPI CurrentUser/Windows profile loading: launcher calls `LoadUserProfile` for `AIONPoC-Broker` before `CreateProcessAsUser`/broker DPAPI decrypt; broker verifies profile/HKCU and DPAPI before opening IPC, fails closed on failure; `UnloadUserProfile` after broker + Job Object/children termination; test with real batch token and no preloaded profile.
  - Phase 2 second evidence collection/transfer cycle after rollback: second dedicated `phase2.vhdx`, independent verifier absence checks in restored VM, phase2 `rollback-result.json`/`absence-verification.json`, host read-only import, final manifest/SHA256SUMS covering phase1+phase2, independent verification, fail-closed `INCOMPLETE`.
  - Minimal privilege rule: default only `SeIncreaseQuotaPrivilege` if required; `SeAssignPrimaryTokenPrivilege` only if isolated test proves necessary.
- Added `STAGE1C-C1-C2-POC-REVISION-REPORT-R3-2026-12-15.md`.
- Updated README/STATUS/CHANGELOG; R2 and earlier revisions preserved as history.
- No changes to dispatcher, registry, tests, OpenClaw, Gateway, Windows tasks/services/accounts/ACLs, or production.
- C1/C2/C3 remain NOT APPROVED; integration/activation NOT APPROVED.

## 2026-12-15 — Stage 1C C1/C2 PoC plan revision R2 final (documentation only)

- Reworked `STAGE1C-C1-C2-POC-EXECUTION-PLAN-R2-2026-12-15.md` to fully close the four review corrections:
  1. Evaluated offline virtual disk vs hypervisor export vs other mechanisms; selected offline dedicated evidence virtual disk (VHDX/VMDK) with principals, flow diagram, SHA-256 verification, fail-closed rules and stop gate.
  2. Defined two-phase finalization with `pre-rollback-manifest.json`, `final-evidence-manifest.json`, `SHA256SUMS`; Phase 2 covers rollback-result/absence verification and all final payload; FINAL/VERIFIED only after Phase 2; failure => INCOMPLETE; manifest protection limits documented.
  3. Added `CREDENTIAL_PROTECTION_AND_BROKER_LAUNCH_MODEL`: CurrentUser vs LocalMachine DPAPI comparison, CurrentUser-only selected, exact credentials/ACLs/decryptors, lifecycle, batch-logon launcher, SID/integrity verification; `REQUIRES_C1_VALIDATION` labels.
  4. Defined independent C1/C2 lifecycles with `C1-BASELINE`/`C2-BASELINE`, unique runIds/evidence destinations, repeat approved C1 provisioning for C2, separate approval gates and lifecycle table.
- Updated `STAGE1C-C1-C2-POC-REVISION-REPORT-R2-2026-12-15.md` with required findings table, document section references and `REQUIRES_C1_VALIDATION` list.
- Updated README/STATUS/CHANGELOG; STATUS last-updated date corrected to R2.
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
