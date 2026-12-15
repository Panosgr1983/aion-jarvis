# Stage 1C — C1/C2 PoC Execution Plan Revision Report R2

**Ημερομηνία:** 2026-12-15  
**Baseline commit:** `aac1eadfa74681a39939bbb7b091b647415c6d2e` (R1)  
**Revision deliverable:** [`STAGE1C-C1-C2-POC-EXECUTION-PLAN-R2-2026-12-15.md`](STAGE1C-C1-C2-POC-EXECUTION-PLAN-R2-2026-12-15.md)  
**Scope:** Documentation-only revision. Καμία εκτέλεση PoC, καμία αλλαγή συστήματος/OpenClaw/Gateway/Windows/production.  
**Status:** C1 NOT APPROVED · C2 NOT APPROVED · C3 NOT APPROVED · Integration NOT APPROVED · Activation NOT APPROVED.

## 1. Πίνακας διορθώσεων R1 → R2

| Finding | Original state (R1) | Revision (R2) | Verification |
|---|---|---|---|
| 1 — VM→host evidence transfer | R1 §2.1 απαγόρευε shared folders/clipboard/host drive/network, αλλά §6.1 απαιτούσε αντιγραφή evidence στον host χωρίς μηχανισμό | **Corrected:** μοναδική επιτρεπτή διαδρομή είναι **offline dedicated evidence virtual disk** (VHDX/VMDK) που προσαρτάται προσωρινά από hypervisor admin, με mount `C:\AION-PoC-Evidence-Transfer\` (admin/SYSTEM only), verify/flush/dismount/detach, host read-only copy σε `<HOST_EVIDENCE_ROOT>\AION-PoC-Evidence-<runId>\phase1\`. Αν δεν υποστηρίζεται virtual disk attach → STOP GATE· καμία εναλλακτική μέσω shared folder/clipboard/network | Document review §2.1, §2.3, §6.1 |
| 2 — Manifest / rollback-result ordering | R1 δημιουργούσε manifest/verify/host copy/independent check πριν το rollback, μετά έγραφε `rollback-result.json` και το προσέθετε στο ήδη επαληθευμένο manifest | **Corrected:** δύο κύκλοι. **Phase 1** pre-rollback: export → manifest/SHA256SUMS → verify → offline transfer → host copy/verify → independent verification. **Phase 2** post-rollback: host-side `rollback-result.json` + `absence-verification.json` → νέο phase2 manifest/SHA256SUMS που καλύπτει όλα τα phase1+phase2 files → verify → host archive/copy → independent verification. Rollback success μόνο μετά phase2 verification | Document review §6.2–§6.4 |
| 3 — DPAPI credential handling / launch | R1 ανέφερε γενικά DPAPI credentials και `Start-Process -Credential`, ενώ οι accounts είχαν interactive logon denied | **Corrected:** μόνο **DPAPI CurrentUser** scope (καθόλου LocalMachine). `admin-broker/client/agent.cred` κρυπτογραφούνται από provisioning admin (CurrentUser admin) και decrypt μόνο από admin harness· `broker\runner.cred` (C2) κρυπτογραφείται από broker-context helper με CurrentUser broker και decrypt μόνο από broker. Καμία χρήση `Start-Process -Credential`/`runas`: `aion-poc-process-launcher.ps1` χρησιμοποιεί `LogonUser(LOGON32_LOGON_BATCH)` + `CreateProcessAsUser` + Job Object, με SecureString μέσω stdin/secure channel (ποτέ argv/env/log/plaintext). Τα accounts έχουν `SeBatchLogonRight` μόνο· interactive logon denied παραμένει. C2 broker παίρνει μόνο `SeAssignPrimaryTokenPrivilege` + `SeIncreaseQuotaPrivilege` (όχι admin/SeDebug/SeImpersonate/SeTcb), με εναλλακτική νέα έγκριση αν δεν γίνουν δεκτά | Technical review §3.1, §3.2, §4.1 |
| 4 — C1/C2 separation after rollback | R1 C2 χρησιμοποιούσε κοινό PoC namespace μετά το C1 rollback χωρίς σαφή starting state | **Corrected:** C1 τελειώνει με rollback/VM restore και phase2 verified evidence archive. C2 ξεκινά **πάντα από νέο καθαρό VM snapshot** και επαναλαμβάνει το εγκεκριμένο C1 provisioning με δικό του `runId` πριν το C2 provisioning. Ξεχωριστά host evidence folders/manifests· C1 evidence read-only και άθικτο από C2 | Document review §7 |
| Minor — STATUS date | `docs/STATUS.md` header έλεγε «Last updated: Stage 1B R4» παρότι υπήρχαν R1 entries | **Corrected:** header updated σε `2026-12-15 (Stage 1C C1/C2 PoC plan revision R2)` και προστέθηκε R2 update log | File review `docs/STATUS.md` |

## 2. Document consistency review

- **Transfer vs isolation:** §2.1 και §6.1 συμφωνούν· η μόνη επιτρεπτή VM→host ροή είναι το offline dedicated evidence virtual disk· δεν υπάρχει αντίφαση με shared folders/clipboard/network.
- **Manifest coverage:** το phase1 manifest καλύπτει μόνο phase1 payload· το phase2 manifest καλύπτει όλα τα τελικά payload files συμπεριλαμβανομένου του `rollback-result.json`· το `rollback-result.json` γράφεται στο host evidence destination, όχι μέσα στο PoC root που διαγράφεται.
- **DPAPI scope:** δεν υπάρχει αναφορά σε LocalMachine DPAPI ή `Start-Process -Credential`/`runas` ως launch μηχανισμό· κάθε credential έχει σαφή encryptor/decryptor/ACL.
- **Interactive logon:** batch logon (`LOGON32_LOGON_BATCH`) + `CreateProcessAsUser` είναι συμβατά με interactive logon denied· τα απαιτούμενα rights καταγράφονται ρητά.
- **C1/C2 separation:** C2 δεν συνεχίζει σε C1 VM state· νέο snapshot + επανάληψη approved provisioning· ξεχωριστά runIds/evidence.
- **Paths:** PoC root `C:\ProgramData\AION-PoC\`· VM staging `C:\AION-PoC-Evidence\<runId>\`· transfer mount `C:\AION-PoC-Evidence-Transfer\`· host destination `<HOST_EVIDENCE_ROOT>\AION-PoC-Evidence-<runId>\`· production-proposed `C:\ProgramData\AION\` παραμένει forbidden.
- **Baseline:** R2 διατηρεί VM-only baseline, χωρίς live OpenClaw/production πρόσβαση.
- **Checkpoint:** R2 διατηρεί `LOCALLY_PROTECTED_CHECKPOINT` χωρίς external/immutable ισχυρισμό.
- **Approval gates:** C1/C2/C3, integration, activation παραμένουν NOT APPROVED παντού.

Αποτέλεσμα: **R2 document consistency review PASS** (documentation-only).

## 3. Αρχεία που άλλαξαν (public repo commit)

- **Added:** `docs/audit/STAGE1C-C1-C2-POC-EXECUTION-PLAN-R2-2026-12-15.md`
- **Added:** `docs/audit/STAGE1C-C1-C2-POC-REVISION-REPORT-R2-2026-12-15.md`
- **Updated (record only):** `README.md`, `docs/STATUS.md`, `CHANGELOG.md`
- **Unchanged:** `ops/run.mjs`, `ops/registry/*`, `ops/tests/*`, `SECURITY.md`, `docs/ARCHITECTURE.md`, `docs/TEST-RESULTS.md`, R1 plan/report, όλα τα προηγούμενα audit reports.
- R1 και αρχικό plan διατηρούνται ως ιστορικά· το R2 είναι το τρέχον σχέδιο.

## 4. Τελική δήλωση

- **Documentation-only changes.**
- **No PoC execution.**
- **No Windows configuration changes.**
- **No OpenClaw/Gateway changes.**
- **No new accounts, services or tasks.**
- **No production access.**
- **C1 remains NOT APPROVED.**
- **C2 remains NOT APPROVED.**
- **C3 remains NOT APPROVED.**
- **Integration and Activation remain NOT APPROVED.**

**Απαιτείται νέα, ξεχωριστή έγκριση από τον ιδιοκτήτη του συστήματος πριν από οποιαδήποτε C1 execution.**
