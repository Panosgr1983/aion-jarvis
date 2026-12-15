# Stage 1C — C1/C2 PoC Execution Plan Revision Report R3

**Τύπος εργασίας:** Documentation-only revision  
**Ημερομηνία:** 2026-12-15  
**Repository:** `Panosgr1983/aion-jarvis`  
**Βάση εργασίας:** commit `3a2ea5b96e0a547eae34e522aa3e79b7c56ecf6c` (final R2)  
**Final R3 plan:** [`STAGE1C-C1-C2-POC-EXECUTION-PLAN-R3-2026-12-15.md`](STAGE1C-C1-C2-POC-EXECUTION-PLAN-R3-2026-12-15.md)  
**Status:** PLAN ONLY — C1 NOT APPROVED · C2 NOT APPROVED · C3 NOT APPROVED · Integration NOT APPROVED · Activation NOT APPROVED.

## 1. Findings table

| Finding | R2 problem | R3 correction | Evidence in document | Status |
|---|---|---|---|---|
| 1 — DPAPI CurrentUser / Windows profile loading | R2 επέλεγε DPAPI CurrentUser για broker-runner credential, αλλά `CreateProcessAsUser` δεν φορτώνει αυτόματα το user profile· δεν οριζόταν `LoadUserProfile`/`UnloadUserProfile` ή fail-closed όταν λείπει το profile | Ρητό profile model: ο launcher μετά `LogonUser(LOGON32_LOGON_BATCH)` και **πριν** `CreateProcessAsUser` καλεί `LoadUserProfile` για τον `AIONPoC-Broker` (environment από `CreateEnvironmentBlock`)· ο broker ελέγχει profile/HKCU και DPAPI decrypt πριν ανοίξει IPC και σταματά fail-closed σε αποτυχία· `UnloadUserProfile` μόνο μετά τον τερματισμό broker + Job Object/children· isolated test με πραγματικό batch token χωρίς προϋπάρχον profile | `§5.3 Windows profile loading`, `§5.4`, `§5.5` | PASS (documentation) · `REQUIRES_C1_VALIDATION` |
| 2 — Phase 2 post-rollback evidence collection | R2 δημιουργούσε `rollback-result.json`/`absence-verification.json` χωρίς πλήρη μηχανισμό συλλογής/μεταφοράς μετά το snapshot restore· κίνδυνος να βασιστεί σε δήλωση ότι το VM καθάρισε | Δεύτερος κύκλος συλλογής: restored VM → attach δεύτερου dedicated `phase2.vhdx` → **independent verifier** (όχι broker/test harness) εκτελεί πραγματικούς absence checks (accounts/processes/pipe/artifacts/services/tasks/firewall/credentials/snapshot ID) → γράφει phase2 artifacts στο VHD → flush/detach → host read-only import → SHA-256 verify → `final-evidence-manifest.json`/`SHA256SUMS` καλύπτουν phase1+phase2 → independent verification· fail-closed `INCOMPLETE` | `§6.2 Phase 2`, `§6.2.1`, `§6.2.2`, `§6.3`, `§6.4` | PASS (documentation) · `REQUIRES_C1_VALIDATION` |
| 3 — Minimal privileges for C2 runner launch | R2 ανέφερε και `SeAssignPrimaryTokenPrivilege` + `SeIncreaseQuotaPrivilege` ως απαιτούμενα χωρίς διάκριση αναγκαιότητας | Default αρχικά μόνο `SeIncreaseQuotaPrivilege` αν απαιτείται· `SeAssignPrimaryTokenPrivilege` χορηγείται μόνο εφόσον η isolated δοκιμή αποδείξει ότι είναι αναγκαίο (π.χ. μη assignable token), με καταγραφή/έγκριση· κανένα admin group/SeDebug/SeImpersonate/SeTcb· αφαίρεση στο cleanup | `§5.3` (C2 runner launch), `§5.5`, `§10` | PASS (documentation) · `REQUIRES_C1_VALIDATION` |

## 2. `REQUIRES_C1_VALIDATION`

Δεν παρουσιάζονται ως VERIFIED πριν από πραγματική εκτέλεση σε εγκεκριμένη isolated VM:

- `LoadUserProfile` με πραγματικό batch logon token χωρίς προϋπάρχον profile· DPAPI CurrentUser decrypt μετά load· fail-closed χωρίς profile· `UnloadUserProfile` σειρά/έλεγχος.
- Batch-logon launcher (`LOGON32_LOGON_BATCH` + `CreateProcessAsUser` + Job Object), `SeBatchLogonRight` και πραγματικά privileges.
- `SeIncreaseQuotaPrivilege` αναγκαιότητα· `SeAssignPrimaryTokenPrivilege` μόνο αν αποδειχθεί αναγκαίο.
- Broker token SID/integrity level Medium/non-admin· startup verification πριν από IPC.
- Offline VHDX transfer phase1 και phase2 (attach/detach/read-only import/hash verification).
- Phase2 absence verification σε restored VM (accounts/processes/pipe/artifacts/services/tasks/firewall/credentials/snapshot ID)· independent verifier identity.
- Host-side phase2 import, final manifest/`SHA256SUMS` coverage, archive verification, independent verification.
- C1/C2 lifecycle/snapshot restore/evidence independence.
- Network isolation stop gate, pipe DACL/SID/IPC limits/audit, Job Object process-tree semantics.

## 3. Document consistency review

- **R2 corrections preserved:** offline VM→host virtual-disk transfer; two-phase manifest; DPAPI CurrentUser model; C1/C2 independent lifecycle.
- **VM-only baseline:** καμία πρόσβαση σε live `.openclaw`/production sessions/memory/credentials/client data· `C:\ProgramData\AION\` forbidden.
- **Checkpoint:** παραμένει `LOCALLY_PROTECTED_CHECKPOINT` χωρίς external/immutable ισχυρισμό.
- **Evidence:** phase1 transfer/verification πριν από rollback· phase2 second collection/transfer μετά το rollback· `final-evidence-manifest.json` καλύπτει rollback-result/absence και όλα τα phase1 payload· FINAL/VERIFIED μόνο μετά Phase2· αποτυχία → `INCOMPLETE`.
- **DPAPI/profile:** ρητό `LoadUserProfile` πριν από DPAPI decrypt, `UnloadUserProfile` μετά τον τερματισμό, fail-closed, test χωρίς προϋπάρχον profile· `CurrentUser` only, όχι `LocalMachine`.
- **Broker:** non-admin, batch logon, όχι `Start-Process -Credential`/`runas`, SID/integrity verification πριν από IPC.
- **Privileges:** ελάχιστα· `SeAssignPrimaryTokenPrivilege` μόνο αν αποδειχθεί αναγκαίο.
- **C1/C2:** `C1-BASELINE`/`C2-BASELINE`, unique runIds/evidence destinations, new VM/clean pre-C1 snapshot, repeat approved C1 provisioning, C1 evidence read-only/untouched.
- **History:** R1/R2 παραμένουν διαθέσιμα· R3 είναι το τρέχον plan.
- **Docs:** README/STATUS/CHANGELOG συμφωνούν· STATUS last-updated σε R3.
- **No source/config/test changes.**

**Consistency result:** PASS (documentation-only).

## 4. Changed files (public repo commit)

- Added: `docs/audit/STAGE1C-C1-C2-POC-EXECUTION-PLAN-R3-2026-12-15.md`
- Added: `docs/audit/STAGE1C-C1-C2-POC-REVISION-REPORT-R3-2026-12-15.md`
- Updated: `README.md`, `docs/STATUS.md`, `CHANGELOG.md`
- Unchanged: `ops/run.mjs`, `ops/registry/*`, `ops/tests/*`, `SECURITY.md`, `docs/ARCHITECTURE.md`, `docs/TEST-RESULTS.md`, R1/R2 plans/reports, all prior audit reports.

## 5. Τελική δήλωση

- **Documentation-only changes.**
- **No C1/C2/C3 execution.**
- **No Windows/VM/account/ACL/firewall/service/task/registry changes.**
- **No OpenClaw/Gateway/Telegram/hooks/plugins/dispatcher/test changes.**
- **No production access.**
- **C1 NOT APPROVED · C2 NOT APPROVED · C3 NOT APPROVED · Integration NOT APPROVED · Activation NOT APPROVED.**

**Απαιτείται νέα, ξεχωριστή έγκριση από τον ιδιοκτήτη του συστήματος πριν από οποιαδήποτε C1 execution.**
