# Stage 1C — C1/C2 PoC Execution Plan Revision Report (R1)

**Ημερομηνία:** 2026-12-15  
**Baseline commit:** `6459bb6acdf595dcf37dd8d713883fa7e10312cd`  
**Revision deliverable:** [`STAGE1C-C1-C2-POC-EXECUTION-PLAN-R1-2026-12-15.md`](STAGE1C-C1-C2-POC-EXECUTION-PLAN-R1-2026-12-15.md)  
**Scope:** Documentation-only revision. Καμία εκτέλεση PoC, καμία αλλαγή σε σύστημα/OpenClaw/Gateway/Windows/production.  
**Execution status:** C1 NOT APPROVED · C2 NOT APPROVED · C3 NOT APPROVED · Integration NOT APPROVED · Activation NOT APPROVED.

## 1. Πίνακας διορθώσεων

| Finding | Original state | Revision | Verification |
|---|---|---|---|
| A — Live baseline access | Previous plan §3.3 προέβλεπε λήψη hashes/settings του live `openclaw.json` και το rollback σύγκρινε live `.openclaw` κατάσταση | **Corrected:** baseline αφορά αποκλειστικά την isolated VM· ρητή απαγόρευση πρόσβασης/ανάγνωσης/σύγκρισης live OpenClaw, sessions, memory, Telegram creds, API keys, production workspace/client data· rollback verification μόνο VM-local | Document review §2.2, §3.3, §6.3 του R1 |
| B — Checkpoint classification | Previous plan χαρακτήριζε το `control\audit\anchors\checkpoint.json` ως «external test anchor» / ανεξάρτητο | **Corrected:** ονομάζεται `LOCALLY_PROTECTED_CHECKPOINT`· τεκμηριώνονται ownership/ACLs, principals, μηχανισμός ελέγχου, όρια σε admin/host compromise, independent evidence verification, μελλοντικό external/WORM· ρητός διαχωρισμός hash-chain, local checkpoint, independent verification, external storage | Terminology/threat-model review §5 του R1 |
| C — Broker identity / IPC | Previous plan έλεγε «elevated protected process», «authenticated test client» χωρίς συγκεκριμένο principal/SID ή IPC limits | **Corrected:** `AIONPoC-Broker` dedicated local non-admin identity· `AIONPoC-Client` μόνος μη-admin allowed client· explicit pipe DACL με SIDs (SYSTEM, Administrators, Broker, Client· Deny Agent/Runner/Everyone/AuthUsers/Users)· authentication ≠ authorization· schema/toolId validation, 16 KiB max request, 2s read timeout, 1 request/connection, rate limit, audit κάθε αποτυχίας· γνώση pipe name ≠ πρόσβαση | SID/IPC review §4 του R1 |
| D — Evidence preservation | Previous plan έγραφε `rollback.json` μέσα στο `evidence\c1`, ενώ το cleanup διέγραφε όλο το `C:\ProgramData\AION-PoC\` | **Corrected:** υποχρεωτικό `EVIDENCE_EXPORT_AND_VERIFICATION` πριν από cleanup/snapshot restore· export σε `C:\AION-PoC-Evidence\<runId>\` εκτός PoC root, SHA-256 manifest, host-side copy πριν από restore, independent hash verification, `rollback-result.json` στο evidence destination, rollback success = absence + preserved verifiable evidence | Export/rollback sequence review §6 του R1 |

## 2. Πρόσθετες απαιτήσεις — έλεγχος

| Απαίτηση | Αποτέλεσμα |
|---|---|
| Συνέπεια paths | `C:\ProgramData\AION-PoC\` (PoC root), `C:\AION-PoC-Evidence\<runId>\` (εξωτερικό evidence destination), `\\.\pipe\aion-poc-control` (pipe)· δεν χρησιμοποιείται `C:\ProgramData\AION\` |
| Forbidden zones | Διατηρούνται ρητά: live OpenClaw/Gateway/Telegram, sessions/memory, credentials/API keys, production workspace/client data, `C:\ProgramData\AION\` |
| Ξεχωριστά approval gates | C1, C2, C3 παραμένουν ξεχωριστές εγκρίσεις· C2 μόνο μετά από C1 review· C3 δεν εγκρίνεται |
| Scope | Δεν επεκτάθηκε· C1/C2 PoC μόνο· C3 prerequisites καταγράφονται μόνο ως όροι |
| Credentials/production data | Κανένα πραγματικό credential ή production data· μόνο DPAPI-protected PoC credentials και synthetic fixtures |
| Υπάρχων dispatcher | Δεν άλλαξε (`ops/run.mjs`, registry, tests παραμένουν ως είχαν) |
| OpenClaw/Gateway/Windows | Καμία αλλαγή σε OpenClaw, Gateway, Telegram, tasks, services, accounts, ACLs, firewall |
| C1/C2 execution | Δεν ξεκίνησε καμία ενέργεια· plan-only |

## 3. Document consistency review

Ελέγχθηκαν στο R1 plan:

- **Baseline:** §3.3 αναφέρει μόνο VM-local facts· δεν υπάρχει εντολή ανάγνωσης/σύγκρισης live `openclaw.json` ή `.openclaw`.
- **Checkpoint:** όλες οι αναφορές στο `anchors\checkpoint.json` το ταξινομούν ως `LOCALLY_PROTECTED_CHECKPOINT`· δεν υπάρχει ισχυρισμός external/immutable. Οι τέσσερις έννοιες (§5.2) διαχωρίζονται ρητά.
- **Broker/IPC:** `AIONPoC-Broker` (non-admin) είναι ο broker· `AIONPoC-Client` είναι ο allowed client· Agent/Runner/Everyone/AuthUsers/Users απορρίπτονται· τα SIDs επιλύονται στο provisioning και καταγράφονται· το pipe DACL, request limits, validation, timeouts, rate limit και audit failures ορίζονται.
- **Evidence:** η ροή είναι export → manifest/SHA-256 → verify → host copy → independent verification → rollback → `rollback-result.json` στο evidence destination· κανένα βήμα δεν αφαιρεί το evidence πριν την επαλήθευση.
- **Paths:** C1/C2 artifacts κάτω από `C:\ProgramData\AION-PoC\`· exported evidence κάτω από `C:\AION-PoC-Evidence\<runId>\`· `runner.cred` δημιουργείται στη C2· 3 C1 accounts + runner στη C2.
- **Approval wording:** C1/C2/C3 NOT APPROVED, Integration/Activation NOT APPROVED παντού· δεν υπάρχει δήλωση έγκρισης/εκτέλεσης.
- **Grep checks στο R1:** δεν βρέθηκαν `external test anchor`, `authenticated test client`, `hashes/settings of live`, `C1 APPROVED`, `C2 APPROVED`, `C3 APPROVED`.

Αποτέλεσμα: **document consistency review PASS** (documentation-only).

## 4. Αρχεία που άλλαξαν (public repo commit)

- **Added:** `docs/audit/STAGE1C-C1-C2-POC-EXECUTION-PLAN-R1-2026-12-15.md`
- **Added:** `docs/audit/STAGE1C-C1-C2-POC-REVISION-REPORT-2026-12-15.md`
- **Updated (record only):** `README.md`, `docs/STATUS.md`, `CHANGELOG.md`
- **Unchanged:** `ops/run.mjs`, `ops/registry/*`, `ops/tests/*`, `SECURITY.md`, `docs/ARCHITECTURE.md`, `docs/TEST-RESULTS.md`, όλα τα προηγούμενα audit reports.
- Το αρχικό plan `STAGE1C-C1-C2-POC-EXECUTION-PLAN-2026-12-15.md` διατηρείται ως ιστορικό baseline· το R1 είναι το αναθεωρημένο plan.

## 5. Τελική δήλωση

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
