# Stage 1C — C1/C2 PoC Execution Plan R2

**Ημερομηνία:** 2026-12-15  
**Revision:** R2 (documentation-only revision of R1 at commit `aac1eadfa74681a39939bbb7b091b647415c6d2e`)  
**Status:** PLAN ONLY — **C1, C2, C3 NOT APPROVED**. Καμία εκτέλεση PoC, καμία αλλαγή συστήματος.  
**Σχετιζόμενα:** [`STAGE1C-PROTECTED-EXECUTION-ARCHITECTURE-2026-12-15.md`](STAGE1C-PROTECTED-EXECUTION-ARCHITECTURE-2026-12-15.md), [`STAGE1C-PROTECTED-CONTROL-PLANE-DESIGN-2026-12-15.md`](STAGE1C-PROTECTED-CONTROL-PLANE-DESIGN-2026-12-15.md), [`STAGE1C-OS-ISOLATION-DESIGN-2026-12-15.md`](STAGE1C-OS-ISOLATION-DESIGN-2026-12-15.md), [`STAGE1C-C1-C2-POC-REVISION-REPORT-R2-2026-12-15.md`](STAGE1C-C1-C2-POC-REVISION-REPORT-R2-2026-12-15.md)

## 1. Σκοπός και σειρά

Το R2 ενσωματώνει τις τέσσερις διορθώσεις του review του R1:
- **(1) ασφαλής offline evidence transfer VM→host**,
- **(2) δεύτερος κύκλος manifest/verification μετά το rollback**,
- **(3) ακριβής DPAPI/credential/launch μοντέλο**,
- **(4) σαφής διαχωρισμός C1/C2 μετά το rollback**.

Δεν αλλάζει το scope και δεν αποτελεί έγκριση εκτέλεσης.

```text
C1 Plan R2 review/approval ──► C1 PoC (ξεχωριστή έγκριση) ──► C1 evidence ──► C1 rollback
        │
        ▼
C2 approval (ξεχωριστή, μόνο μετά από C1 review) ──► fresh VM snapshot + approved provisioning ──► C2 PoC ──► C2 evidence ──► C2 rollback
        │
        ▼
C3 approval ──► Isolated OpenClaw PoC (δεν εγκρίνεται ακόμη) ──► C4 Independent Review ──► C5 (ξεχωριστή έγκριση)
```

## 2. Target environment και ρητά όρια

### 2.1 Περιβάλλον
- **Isolated Windows 11 Pro VM** με snapshot πριν από οποιαδήποτε αλλαγή· μοναδικό εγκεκριμένο προς σχεδιασμό περιβάλλον για C1/C2.
- Η VM δεν έχει shared folders, host clipboard/drive access, RDP drive redirection ή δίκτυο προς production. Μόνο synthetic test artifacts.
- **Μοναδική επιτρεπτή διαδρομή μεταφοράς VM→host:** **offline dedicated evidence virtual disk** (VHDX/VMDK) που δημιουργείται/διαχειρίζεται από τον hypervisor admin, προσαρτάται προσωρινά στη VM μόνο κατά το evidence export, και αποσυνδέεται πριν από το snapshot restore/rollback. Δεν επιτρέπονται shared folders, clipboard, network share ή δίκτυο ως εναλλακτική. Αν ο hypervisor δεν υποστηρίζει offline virtual-disk attach, ισχύει stop gate (κανένα C1/C2).

### 2.2 Ρητά forbidden zones — καμία πρόσβαση/ανάγνωση/αλλαγή
- Live OpenClaw configuration, Gateway, Telegram.
- Production sessions, memory, prompts, logs, workspace και client data.
- Live credentials, bot tokens, API keys, shared secrets, DPAPI stores πραγματικού συστήματος.
- `C:\ProgramData\AION\` (production-proposed path).
- Το `.openclaw` του πραγματικού μηχανήματος ή οποιαδήποτε live συνεδρίαση.
- Κάθε production/network υπηρεσία ή πραγματικό endpoint.

**Το PoC baseline αφορά αποκλειστικά την isolated VM και τα δικά της test artifacts.** Δεν διαβάζεται/καταγράφεται/συγκρίνεται live `.openclaw` configuration.

### 2.3 Paths / namespaces

| Path / object | Χρήση |
|---|---|
| `C:\ProgramData\AION-PoC\` | Test PoC root (control, bin, runner, config, admin, broker, evidence staging) |
| `C:\AION-PoC-Evidence\<runId>\` | VM-internal evidence staging, admin/SYSTEM only, agent/runner deny |
| `C:\AION-PoC-Evidence-Transfer\` | Folder mount point για το dedicated evidence virtual disk **μόνο κατά το export**· admin/SYSTEM only· agent/runner deny |
| `\\.\pipe\aion-poc-control` | Named pipe broker |
| `<HOST_EVIDENCE_ROOT>\AION-PoC-Evidence-<runId>.vhdx` | Host/admin-owned offline evidence disk image (VHDX/VMDK)· temporary attach only |
| `<HOST_EVIDENCE_ROOT>\AION-PoC-Evidence-<runId>\` | Host-side persistent evidence destination (phase1/ + phase2/)· admin-only, εκτός VM· agent/runner no access |
| `C:\ProgramData\AION\` | **FORBIDDEN production-proposed path** |

Test local accounts:
- `AIONPoC-Broker` (dedicated non-admin broker identity)
- `AIONPoC-Client` (dedicated non-admin allowed pipe client)
- `AIONPoC-Agent` (simulated unprivileged agent)
- `AIONPoC-Runner` (C2 only)

## 3. C1 — Protected Control Plane PoC

### 3.1 Ακριβή αρχεία/objects (μετά από έγκριση)

| Path | Σκοπός |
|---|---|
| `C:\ProgramData\AION-PoC\` | Test root· Administrators/SYSTEM ownership· inheritance disabled |
| `...\bin\aion-poc-broker.mjs` | Protected broker/audit process· named pipe server |
| `...\bin\aion-poc-process-launcher.ps1` | PoC launcher: `LogonUser(LOGON32_LOGON_BATCH)` + `CreateProcessAsUser` + Job Object· **όχι** `Start-Process -Credential`/`runas` |
| `...\bin\aion-poc-audit-verify.mjs` | Admin-run verifier: chain/head/`LOCALLY_PROTECTED_CHECKPOINT`/request coverage |
| `...\bin\aion-poc-export-evidence.ps1` | Export, phase manifests/SHA-256, transfer/verify |
| `...\bin\aion-poc-provision.ps1` | Admin provisioning (accounts, dirs, ACLs, credentials, seed) |
| `...\bin\aion-poc-cleanup.ps1` | Rollback (PoC namespace only) |
| `...\config\poc-config.json` | Paths, pipe name, SIDs, limits/timeouts· χωρίς secrets |
| `...\admin\cred\admin-broker.cred`, `admin-client.cred`, `admin-agent.cred` | DPAPI **CurrentUser** of provisioning admin· ACL μόνο provisioning admin + Administrators/SYSTEM· decrypted μόνο από admin harness |
| `...\broker\runner.cred` (C2) | DPAPI **CurrentUser** of `AIONPoC-Broker`· ACL Broker read + Administrators/SYSTEM Full· decrypted μόνο από broker· admin δεν μπορεί να το αποκρυπτογραφήσει, μπορεί να το διαγράψει |
| `...\control\registry\tool-registry.json`, `tool-registry.sha256` | Test registry + anchor |
| `...\control\policy\tool-policy.json`, `policy.sha256` | Test policy + anchor |
| `...\control\audit\audit.jsonl`, `head.json` | Protected audit log + head |
| `...\control\audit\journal\open-requests.json` | In-flight journal για interrupted executions |
| `...\control\audit\anchors\checkpoint.json` | **`LOCALLY_PROTECTED_CHECKPOINT`** (§5) |
| `...\control\approvals\requests\`, `decisions\` | Approval request/decision records (admin-only decisions) |
| `...\control\admin\update-log.jsonl`, `state.json` | Admin change log/state (Broker no access) |
| `...\fake-workspace\` | Agent-writable simulated workspace· μόνο canaries |
| `...\evidence\c1\`, `...\evidence\c2\` | Proof-run evidence πριν την εξαγωγή |

### 3.2 Accounts / ACLs

| Principal | `control\` | `bin\` | `fake-workspace\` | `evidence\` staging | `admin\cred\` | `broker\` |
|---|---|---|---|---|---|---|
| `BUILTIN\Administrators` (`S-1-5-32-544`) | Full (UAC) | Full | Full | Full | Full | Full |
| `NT AUTHORITY\SYSTEM` (`S-1-5-18`) | Full | Read/Execute | Full | Full | Full | Full |
| `AIONPoC-Broker` (non-admin) | Read registry/policy· Modify audit/journal· Read checkpoint· No access admin/approvals decisions | Read/Execute | No access | Modify broker logs only | No access | Read (C2 cred) |
| `AIONPoC-Client` (non-admin) | No access / Deny | No access | No access | No access | No access | No access |
| `AIONPoC-Agent` (non-admin) | **Deny all** | No access | Read/Write | No access | No access | No access |
| `AIONPoC-Runner` (C2, non-admin) | **Deny all** | No access | **Deny** | No access | No access | No access |

- `control\` inheritance disabled· no `Everyone`/`Authenticated Users`/`Users` allow.
- `admin\cred\` and `control\admin\` δεν είναι προσβάσιμα από broker/client/agent/runner.
- Test accounts: non-admin, no privileged groups· **interactive logon denied**· μόνο `SeBatchLogonRight` (και για C2 broker τα ελάχιστα privileges του §4.1).

### 3.3 C1 baseline — μόνο isolated VM

Καταγράφονται μόνο VM-local facts: VM name/OS build, snapshot ID πριν από C1, local accounts/groups, scheduled tasks/services/firewall rules της VM, ύπαρξη/κατάσταση `C:\ProgramData\AION-PoC` και `C:\AION-PoC-Evidence` (αναμένεται absent), PoC fixture hashes. **Καμία** ανάγνωση/σύγκριση live OpenClaw/production.

### 3.4 C1 actions (μετά από έγκριση)

1. VM snapshot & VM-only baseline.
2. Provision: root/subdirs, 3 C1 accounts (`AIONPoC-Broker`, `AIONPoC-Client`, `AIONPoC-Agent`), ACLs, DPAPI admin creds, pipe config, seed registry/policy/audit/approvals/canaries.
3. Effective ACL/SID evidence (`accounts-sids.json`).
4. Start broker ως `AIONPoC-Broker` μέσω `aion-poc-process-launcher.ps1` (batch logon token· χωρίς admin token, χωρίς interactive logon).
5. C1 tests: ACL denial, pipe authz, IPC validation/limits, tamper, audit lifecycle, admin update, broker identity.
6. Admin verifier/checkpoint.
7. Evidence export/transfer/verification cycles (§6) **πριν** από rollback.
8. Stop broker, rollback, phase2 manifest/verification, absence verification.

### 3.5 C1 tests (expected evidence)
- `acl-effective.json`, `accounts-sids.json`, `broker-auth.json` (broker non-admin/expected token)
- `pipe-authz.json`: allowed Client/Admin connect· Agent/Runner/unauthorized rejected· κάθε received/rejected request audit.
- `ipc-validation.json`: 16 KiB max, 2s read timeout, 1 req/connection, 10 req/min/client, malformed/invalid toolId/extra fields/depth/property/oversized/rate-limit rejected + audit.
- `tamper-tests.json`: registry-only, registry+hash, audit-only, audit+head, full audit+head vs `LOCALLY_PROTECTED_CHECKPOINT` (χωρίς external immutability claim).
- `audit-chain.json`: chain/head/coverage; denied/failed/interrupted recorded.
- `admin-update.json`, `evidence-export-phase1.json`, `rollback-result.json`, `evidence-export-phase2.json`.

## 4. Broker identity, DPAPI credentials, launch και IPC security

### 4.1 Broker identity & launch (DPAPI technical model)
- **Identity:** `AIONPoC-Broker` — dedicated local account, non-admin, no privileged groups· interactive logon denied· `SeBatchLogonRight` only.
- **Credential encryption:** μόνο **DPAPI CurrentUser scope**. **Δεν χρησιμοποιείται LocalMachine DPAPI.**
  - `admin-broker.cred`, `admin-client.cred`, `admin-agent.cred`: κρυπτογραφούνται στο provisioning από τον provisioning admin με CurrentUser DPAPI· ACL admin/SYSTEM only· decrypt μόνο από τον admin test harness.
  - Client/Agent δεν έχουν δικά τους credential files· τα launchάρει ο admin test harness με τα decrypted SecureStrings.
  - `broker\runner.cred` (C2): δημιουργείται μία φορά από one-time broker-context provisioning helper που τρέχει ως `AIONPoC-Broker` (batch logon) και κρυπτογραφεί το runner password με **broker CurrentUser DPAPI**· ACL `AIONPoC-Broker` Read + Administrators/SYSTEM Full· μόνο ο broker το decryptάρει· admin μπορεί να το διαγράψει αλλά όχι να το decryptάρει.
- **Launch:** απαγορεύονται `Start-Process -Credential` και `runas.exe` (interactive logon/desktop). Ο `aion-poc-process-launcher.ps1`:
  1. παίρνει password ως SecureString μέσω stdin/secure channel (ποτέ argv/env/log/file plaintext),
  2. καλεί `LogonUser` με `LOGON32_LOGON_BATCH` (απαιτεί `SeBatchLogonRight` του target account),
  3. δημιουργεί process με `CreateProcessAsUser` μέσα σε Job Object,
  4. επιστρέφει PID/Job handle για έλεγχο.
- **C1:** ο elevated admin test harness τρέχει τον launcher για broker/client/agent (διαθέτει τα απαραίτητα privileges).
- **C2:** ο broker χρειάζεται να ξεκινήσει runner. Για τον σκοπό αυτό του εκχωρούνται **μόνο** τα `SeAssignPrimaryTokenPrivilege` και `SeIncreaseQuotaPrivilege` (local user rights, όχι admin group, όχι SeDebug/SeImpersonate/SeTcb) ώστε ο launcher υπό broker να κάνει batch logon + `CreateProcessAsUser` για τον runner. Τα rights καταγράφονται στο evidence και αφαιρούνται στο cleanup. Εναλλακτικά (αν ο reviewer δεν εγκρίνει τα δύο rights) απαιτείται ξεχωριστός protected launcher helper — νέα έγκριση πριν C2.
- Τα passwords είναι τυχαία PoC-only· δεν γράφονται σε scripts/logs/evidence.

### 4.2 Named pipe DACL — explicit SIDs

Pipe: `\\.\pipe\aion-poc-control`

| Principal | SID | Pipe access |
|---|---|---|
| `NT AUTHORITY\SYSTEM` | `S-1-5-18` | Full |
| `BUILTIN\Administrators` | `S-1-5-32-544` | Full |
| `AIONPoC-Broker` | resolved PoC SID, recorded in `accounts-sids.json` | Full (server/owner) |
| `AIONPoC-Client` | resolved PoC SID | Read/Write (call only) |
| `AIONPoC-Agent` | resolved PoC SID | Deny / no access |
| `AIONPoC-Runner` | resolved PoC SID | Deny / no access |
| Everyone / Authenticated Users / Users | `S-1-1-0` / `S-1-5-11` / `S-1-5-32-545` | No allow / explicit deny |

- Η γνώση του pipe name **δεν** παρέχει δικαίωμα πρόσβασης.
- **Authentication:** επιβεβαίωση ταυτότητας client από OS token/SID· **Authorization:** έλεγχος SID allowlist + operation/tool permission. Αποτυχία οποιουδήποτε → reject χωρίς εκτέλεση + audit `ipc_unauthorized`/`ipc_rejected` με client SID/reason (όπου διαθέσιμο).
- OS-level pipe DACL connect denials δεν φαίνονται στον broker· το test harness καταγράφει το αποτέλεσμα της απόπειρας.

### 4.3 IPC validation / limits

- Max request **16 KiB** (envelope+input)· oversized → reject + audit.
- Envelope strict: `{version:"1", requestId:<uuid>, toolId:<approved>, input:{...}, approvalId?:<...>}`· no extra fields.
- Tool ID: exact `APPROVED_IDS`/registry match· max 64 chars· `^aion\.[a-z0-9.-]+$`.
- Input: object, depth ≤8, max 32 properties, schema validation πριν από κάθε ενέργεια.
- Read timeout **2s**· max **1 request/connection**· processing timeout per tool (PoC ≤30s)· idle close.
- Rate limit **10 requests/min per allowed client SID**· υπέρβαση → reject + audit· repeated malformed/unauthorized → temporary reject/close + audit.
- Approval: approvalId nonce/expiry/inputDigest/session binding.
- Audit: κάθε received request και κάθε validation/authz/rate/approval/execution outcome/interruption· κάθε requestId έχει τελικό event.

## 5. Audit integrity & `LOCALLY_PROTECTED_CHECKPOINT`

- `control\audit\anchors\checkpoint.json` = **`LOCALLY_PROTECTED_CHECKPOINT`** (όχι external/immutable).
- ACL: Administrators/SYSTEM Full· `AIONPoC-Broker` Read only· Client/Agent/Runner No access/Deny.
- Ελέγχεται από admin-run `aion-poc-audit-verify.mjs` έναντι audit chain/head· admin ενημερώνει checkpoint μετά από verification και καταγράφει στο `control\admin\update-log.jsonl`.
- Αν παραβιαστεί ολόκληρο το PoC host ή δράσει admin με πλήρη πρόσβαση, audit+checkpoint μπορούν να ξαναγραφτούν· καμία εγγύηση αμεταβλητότητας.
- Ρητός διαχωρισμός: (1) hash-chain integrity, (2) local checkpoint protection, (3) independent evidence verification, (4) external/WORM audit storage (δεν υλοποιείται σε C1/C2).
- Interrupted executions: `execution_started` + journal πριν το spawn· σε restart γράφεται `execution_interrupted` (unknown outcome)· verifier απαιτεί αρχικό+τελικό event για κάθε requestId.

## 6. Evidence preservation, transfer και rollback (R2)

### 6.1 Offline VM→host transfer — μοναδικός επιτρεπτός μηχανισμός
- Host evidence disk image: `<HOST_EVIDENCE_ROOT>\AION-PoC-Evidence-<runId>.vhdx` (ή VMDK) — admin-owned/encrypted at rest optional· καμία πρόσβαση agent/runner.
- Κατά το export:
  1. Ο hypervisor admin δημιουργεί/προσαρτά το dedicated evidence disk στη VM ως ξεχωριστό virtual disk (χωρίς shared folder/clipboard/network).
  2. Mount point στη VM: `C:\AION-PoC-Evidence-Transfer\` (NTFS ACL Administrators/SYSTEM only· agent/runner Deny).
  3. Admin αντιγράφει το phase1 evidence από `C:\AION-PoC-Evidence\<runId>\` στο transfer disk, επαληθεύει hashes από το transfer disk, κάνει flush/dismount.
  4. Hypervisor admin detachάρει το disk από τη VM· η VM δεν έχει πλέον πρόσβαση.
  5. Host admin mount/diattach-read το VHDX offline (read-only) και αντιγράφει στο `<HOST_EVIDENCE_ROOT>\AION-PoC-Evidence-<runId>\phase1\`· επαληθεύει hashes.
- Αν δεν είναι εφικτό offline VHD attach: **STOP GATE**· δεν επιτρέπεται εναλλακτική μέσω shared folder/clipboard/network χωρίς νέα σχεδίαση/έγκριση.

### 6.2 Phase 1 — πριν από rollback
1. **Freeze** producers (stop broker/test harness writes).
2. **Export VM staging:** `C:\AION-PoC-Evidence\<runId>\` με evidence/logs/ACL/SID reports/VM snapshot ID/commit/runId/timestamps (χωρίς credentials/secrets).
3. **Phase1 manifest:** `phase1/evidence-manifest.json` + `phase1/SHA256SUMS` για κάθε payload file.
4. **Verify phase1 hashes** εντός VM.
5. **Offline transfer** (§6.1) → host `<HOST_EVIDENCE_ROOT>\AION-PoC-Evidence-<runId>\phase1\`· verify hashes στο transfer disk και στο host.
6. **Independent verification phase1:** reviewer επανυπολογίζει SHA-256/ελέγχει manifest/chain/checkpoint από το host copy.

### 6.3 Rollback
- VM: restore στο προ-C1 snapshot (primary) ή cleanup script (αν εγκριθεί local test host).
- Host harness επιβεβαιώνει αποκατάσταση/απουσία PoC artifacts **μόνο εντός VM**.

### 6.4 Phase 2 — μετά το rollback (υποχρεωτικός δεύτερος κύκλος)
1. Host harness γράφει **στο host evidence destination** (όχι μέσα στο PoC root):
   - `phase2/rollback-result.json` (snapshot restore/cleanup result, timestamp, operator, absence check),
   - `phase2/absence-verification.json` (VM state, PoC accounts/processes/dirs/rules/tasks/services verified absent).
2. **Phase2 manifest:** `phase2/evidence-manifest.json` + `phase2/SHA256SUMS` που καλύπτουν **όλα** τα τελικά evidence payload files: όλα τα phase1 files + phase2 files (rollback-result/absence), με relative path/bytes/SHA-256/phase/runId. (Το manifest/SHA256SUMS δεν περιλαμβάνει τον εαυτό του· ο reviewer επαληθεύει ότι καλύπτονται όλα τα payload files.)
3. **Verify phase2 hashes** στο host.
4. **Host archive/copy:** δημιουργία `AION-PoC-Evidence-<runId>.zip` + `.sha256` σε τελικό admin-controlled review archive (εκτός VM)· verify archive hashes.
5. **Independent verification phase2:** reviewer επανυπολογίζει hashes, επιβεβαιώνει ότι το phase2 manifest καλύπτει και το `rollback-result.json` και όλα τα phase1 files, και ότι δεν άλλαξε κανένα phase1 payload.
6. **Rollback success** μόνο όταν: VM restored/cleaned, absence verified, phase2 manifest/archive verified, independent verification ολοκληρωμένη, evidence preserved.

## 7. C1/C2 separation

- **C1:** τρέχει από pre-C1 snapshot· μετά το evidence phase1/independent verification γίνεται rollback (VM restore/cleanup), phase2 manifest/independent verification· C1 evidence archive κλειδώνει (read-only/admin archive) και δεν τροποποιείται από C2.
- **C2:** ξεκινά **πάντα από νέο καθαρό VM snapshot** (ισοδύναμο του pre-C1 baseline ή εγκεκριμένο `C2-Baseline` snapshot) και **επαναλαμβάνει το εγκεκριμένο C1 provisioning** (ίδια scripts, νέο `runId`, καθόλου C1 accounts/credentials/processes/locks) πριν από το C2 provisioning. Δεν συνεχίζει στο ίδιο VM state μετά το C1 rollback.
- Κάθε run έχει μοναδικό `runId` (π.χ. `C1-<date>-01`, `C2-<date>-01`), δικό του host evidence folder `<HOST_EVIDENCE_ROOT>\AION-PoC-Evidence-<runId>\`, δικά του manifests/archives.
- Το C2 δεν γράφει/αλλάζει τίποτα στο C1 evidence folder· C1 evidence παραμένει διατηρημένο και ανεξάρτητα επαληθεύσιμο.
- Το C2 ακολουθεί τα ίδια βήματα evidence transfer/phase1/rollback/phase2/independent verification (§6).

## 8. C2 — OS-isolated Runner PoC (ξεχωριστή έγκριση)

### 8.1 Objects
- `...\bin\aion-poc-runner-helper.ps1`: protected helper (Job Object + runner process creation/capture/termination).
- `...\runner\scripts\ops\poc-read-only.mjs`: synthetic read-only fixture tool.
- `...\runner\data\allowed\sample.json`; `...\runner\data\denied\canary.txt`.
- `...\fake-workspace\agent-canary.txt`, `secret-canary.txt`.
- `...\broker\runner.cred` (DPAPI broker CurrentUser) & `AIONPoC-Runner` account (C2 provisioning).
- `...\evidence\c2\` before export; host evidence separate `<runId>`.

### 8.2 Runner permissions / rights
- `AIONPoC-Runner`: non-admin, no privileged groups· interactive logon denied· SeBatchLogonRight only· no admin token.
- ACLs: read/execute runner scripts· read-only allowed data· deny control/bin/evidence/fake-workspace/denied/canaries/credentials.
- Broker launches runner via helper using `LogonUser(LOGON32_LOGON_BATCH)` + `CreateProcessAsUser` + Job Object· απαιτούνται μόνο τα ελάχιστα broker rights του §4.1.

### 8.3 C2 tests
- Runner identity/SIDs/groups/privileges.
- Filesystem negative/positive (write/delete/rename/chmod denied· read allowed fixture).
- Job Object process-tree: parent→child→grandchild· **`parentTerminationVerified`** vs **`processTreeTerminationVerified`** (Job Object/OS evidence).
- Broker crash: job kill-on-close· restart → journal `execution_interrupted` audit· no descendants.
- Audit isolation: runner cannot read/write/delete audit· broker logs all requests/outcomes· verifier coverage.
- Network isolation **stop gate**: outbound TCP/DNS attempt from runner to controlled test endpoint must be denied· αν ο local-account μηχανισμός δεν επιβάλλει αξιόπιστο outbound block, δεν δηλώνεται network isolation και απαιτείται AppContainer/VM εναλλακτική πριν C3.
- Evidence phase1/transfer/rollback/phase2/independent verification (§6).

## 9. C3 prerequisites (δεν εγκρίνονται τώρα)
1. Truly isolated OpenClaw: νέο profile/state dir/workspace/loopback port/temp credentials· no Telegram/prod sessions/shared secrets.
2. `/tools/invoke`: πλήρης έλεγχος/απόδειξη ότι δεν επιτρέπει invocation εκτός protected adapter· deny danger/unauthorized tools· εξέταση απενεργοποίησης/περιορισμού.
3. Control UI: `controlUi.allowInsecureAuth=false` στο isolated profile + negative test insecure access rejected· καμία αλλαγή live config τώρα.
4. Audit: C1/C2 evidence για chain, `LOCALLY_PROTECTED_CHECKPOINT`, independent verification, failed/interrupted requests.

## 10. Approval checklist & ρητά όρια
- **C1 ξεχωριστή έγκριση:** isolated VM snapshot· `C:\ProgramData\AION-PoC\` + `C:\AION-PoC-Evidence\` + dedicated evidence VHDX· 3 accounts + ACLs + DPAPI creds· broker launch/pipe/IPC tests· evidence phase1/transfer/rollback/phase2· hypervisor offline VHD mechanism.
- **C2 ξεχωριστή έγκριση (μόνο μετά C1 review):** fresh clean VM snapshot + repeat approved C1 provisioning· `AIONPoC-Runner` + helper + broker current-user DPAPI runner cred + minimal broker rights· network stop gate· C2 tests/evidence cycles.
- **Δεν εγκρίνονται:** C3/OpenClaw changes, live Gateway/Telegram/tasks/services/accounts/ACLs/production, `C:\ProgramData\AION\`, integration/activation, permanent services/accounts.
- **Exit criteria:** C1/C2 evidence exported/verified phase2, C1/C2 independent verification, rollback verified, no live changes, new independent review before C3.

**Τελική θέση:** `C1/C2 PLAN R2 — PLAN ONLY` · **καμία ενέργεια δεν έχει εκτελεστεί** · C1 NOT APPROVED · C2 NOT APPROVED · C3 NOT APPROVED · Integration NOT APPROVED · Activation NOT APPROVED.
