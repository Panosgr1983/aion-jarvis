# Stage 1C — C1/C2 PoC Execution Plan R1

**Ημερομηνία:** 2026-12-15  
**Revision:** R1 (documentation-only revision of the plan at commit `6459bb6acdf595dcf37dd8d713883fa7e10312cd`)  
**Status:** PLAN ONLY — **C1, C2, C3 NOT APPROVED**. Καμία εκτέλεση PoC, καμία αλλαγή συστήματος.  
**Σχετιζόμενα:** [`STAGE1C-PROTECTED-EXECUTION-ARCHITECTURE-2026-12-15.md`](STAGE1C-PROTECTED-EXECUTION-ARCHITECTURE-2026-12-15.md), [`STAGE1C-PROTECTED-CONTROL-PLANE-DESIGN-2026-12-15.md`](STAGE1C-PROTECTED-CONTROL-PLANE-DESIGN-2026-12-15.md), [`STAGE1C-OS-ISOLATION-DESIGN-2026-12-15.md`](STAGE1C-OS-ISOLATION-DESIGN-2026-12-15.md), [`STAGE1C-C1-C2-POC-REVISION-REPORT-2026-12-15.md`](STAGE1C-C1-C2-POC-REVISION-REPORT-2026-12-15.md)

## 1. Σκοπός και σειρά

Το R1 ενσωματώνει τις τέσσερις υποχρεωτικές διορθώσεις του review: (A) απομόνωση baseline, (B) ακριβής ταξινόμηση checkpoint, (C) broker identity/IPC security, (D) evidence preservation πριν από rollback. Δεν αλλάζει το scope και δεν αποτελεί έγκριση εκτέλεσης.

```text
Design approved with conditions
        │
        ▼
C1 Plan R1 review/approval ──► C1 PoC (ξεχωριστή έγκριση) ──► C1 evidence
        │
        ▼
C2 approval (ξεχωριστή, μόνο μετά από C1 review) ──► C2 PoC ──► C2 evidence
        │
        ▼
C3 approval ──► Isolated OpenClaw PoC (δεν εγκρίνεται ακόμη)
        │
        ▼
C4 Independent Review ──► C5 Live Integration (ξεχωριστή τελική έγκριση)
```

## 2. Target environment και ρητά όρια

### 2.1 Περιβάλλον
- **Isolated Windows 11 Pro VM** με snapshot πριν από οποιαδήποτε αλλαγή. Προτεινόμενο και μοναδικό εγκεκριμένο προς σχεδιασμό περιβάλλον για C1/C2.
- Το local test host δεν είναι εγκεκριμένο· αν ζητηθεί αργότερα, απαιτεί ξεχωριστή ρητή έγκριση και νέο scope.
- Η VM δεν έχει shared folders, host clipboard/drive access ή δίκτυο προς production. Χρησιμοποιεί μόνο synthetic test artifacts.

### 2.2 Ρητά forbidden zones — καμία πρόσβαση/ανάγνωση/αλλαγή
- Live OpenClaw configuration, Gateway, Telegram.
- Production sessions, memory, prompts, logs, workspace και client data.
- Live credentials, bot tokens, API keys, shared secrets, DPAPI stores του πραγματικού συστήματος.
- `C:\ProgramData\AION\` (production-proposed path).
- Το `.openclaw` του πραγματικού μηχανήματος ή οποιαδήποτε live συνεδρίαση.
- Οποιαδήποτε production/network υπηρεσία ή πραγματικό endpoint.

**Το PoC baseline αφορά αποκλειστικά την isolated VM και τα δικά της test artifacts.** Δεν διαβάζεται, δεν καταγράφεται και δεν συγκρίνεται live `.openclaw` configuration.

### 2.3 PoC namespace
- Test root: `C:\ProgramData\AION-PoC\`
- Evidence destination (εκτός PoC namespace): `C:\AION-PoC-Evidence\<runId>\`
- Test named pipe: `\\.\pipe\aion-poc-control`
- Test local accounts: `AIONPoC-Broker`, `AIONPoC-Client`, `AIONPoC-Agent`, `AIONPoC-Runner`
- Test broker process: `aion-poc-broker` (τρέχει ως `AIONPoC-Broker`· δεν εγκαθίσταται μόνιμο Windows service στο C1/C2 χωρίς ξεχωριστή έγκριση)

## 3. C1 — Protected Control Plane PoC

### 3.1 Ακριβή αρχεία/objects που θα δημιουργηθούν (μετά από έγκριση)

| Path | Σκοπός |
|---|---|
| `C:\ProgramData\AION-PoC\` | Test control root· Administrators/SYSTEM ownership· inheritance disabled |
| `...\bin\aion-poc-broker.mjs` | Protected broker/audit process· named pipe server |
| `...\bin\aion-poc-audit-verify.mjs` | Admin-run independent verifier: chain/head/checkpoint/request coverage |
| `...\bin\aion-poc-export-evidence.ps1` | Υποχρεωτική εξαγωγή evidence + SHA-256 manifest + verification |
| `...\bin\aion-poc-provision.ps1` | Admin provisioning script (accounts, dirs, ACLs, DPAPI creds, seed files)· check/idempotent mode |
| `...\bin\aion-poc-cleanup.ps1` | Rollback script· ενεργεί μόνο στο PoC namespace |
| `...\config\poc-config.json` | Paths, pipe name, limits, timeouts· χωρίς secrets |
| `...\config\broker.cred`, `client.cred`, `agent.cred` (C1)· `runner.cred` (C2) | DPAPI-protected PoC credentials· μόνο οι απαιτούμενοι principals· deleted on rollback |
| `...\control\registry\tool-registry.json` | Test registry (4 approved IDs) |
| `...\control\registry\tool-registry.sha256` | Registry anchor |
| `...\control\policy\tool-policy.json` | Test policy, approval rules |
| `...\control\policy\policy.sha256` | Policy anchor |
| `...\control\audit\audit.jsonl` | Protected audit log· append via broker only |
| `...\control\audit\head.json` | Protected head (`count`, `lastHash`, `checkpointVersion`) |
| `...\control\audit\journal\open-requests.json` | In-flight request journal για interrupted executions |
| `...\control\audit\anchors\checkpoint.json` | **`LOCALLY_PROTECTED_CHECKPOINT`** (βλ. §5) |
| `...\control\approvals\requests\` | Approval requests (nonce/inputDigest/expiry/caller) |
| `...\control\approvals\decisions\` | Admin-only approval decisions |
| `...\control\admin\update-log.jsonl` | Registry/policy/checkpoint admin change audit |
| `...\control\admin\state.json` | Current version/checkpoint state (admin-only) |
| `...\fake-workspace\` | Simulated agent-writable workspace· μόνο canaries |
| `...\evidence\c1\`, `...\evidence\c2\` | Test-run evidence εντός PoC root πριν την εξαγωγή |
| `C:\AION-PoC-Evidence\<runId>\` | **Εξωτερικό του PoC namespace** evidence destination· Administrators/SYSTEM Full· agent/runner Deny· διατηρείται μετά το cleanup |

### 3.2 Accounts, identity και permissions

| Principal | `control\` | `bin\` | `fake-workspace\` | `evidence\` (PoC) | `C:\AION-PoC-Evidence\` |
|---|---|---|---|---|---|
| `BUILTIN\Administrators` (`S-1-5-32-544`) | Full (UAC) | Full | Full | Full | Full |
| `NT AUTHORITY\SYSTEM` (`S-1-5-18`) | Full | Read/Execute | Full | Full | Full |
| `AIONPoC-Broker` (dedicated local, non-admin) | Read registry/policy· Modify audit/journal· Read anchors· No access admin/approvals decisions | Read/Execute | No access | Modify (broker logs μόνο) | No access |
| `AIONPoC-Client` (dedicated local, non-admin) | **No access** | No access | No access | No access | No access |
| `AIONPoC-Agent` (dedicated local, non-admin) | **Deny all** | No access | Read/Write (simulated agent) | No access | No access |
| `AIONPoC-Runner` (dedicated local, non-admin) | **Deny all** | No access | **Deny** | No access | No access |

- `AIONPoC-Broker` είναι **dedicated local account, non-admin**, χωρίς privileged groups· interactive logon denied· μόνο οι απαιτούμενες logon rights για την εκκίνηση του PoC broker από το test harness.
- Δεν χρησιμοποιείται `SYSTEM`/Administrators token για τον broker στην κανονική λειτουργία του PoC· admin χρησιμοποιείται μόνο για provisioning, verification και export.
- `AIONPoC-Client` είναι ο **μόνος μη-admin client** που επιτρέπεται να καλέσει το named pipe.
- `control\`: inheritance disabled· explicit ACLs· κανένα `Everyone`/`Authenticated Users`/`Users` allow.
- `AIONPoC-Broker` δεν έχει πρόσβαση σε `control\admin\`, σε approval decisions ή σε `C:\AION-PoC-Evidence\`.
- Το `poc-config.json` περιέχει τα SIDs των PoC accounts όπως επιλύθηκαν στο provisioning; τα credentials αποθηκεύονται μόνο σε DPAPI files με restricted ACL και δεν καταγράφονται σε logs/evidence.

### 3.3 C1 baseline — μόνο isolated VM

Πριν από οποιαδήποτε αλλαγή, το test harness καταγράφει **μόνο** VM-local facts:

- VM identity/name, OS build, snapshot ID πριν από C1.
- Τοπικούς λογαριασμούς/ομάδες της VM.
- Scheduled tasks/services/firewall rules της VM.
- Ύπαρξη/κατάσταση `C:\ProgramData\AION-PoC` και `C:\AION-PoC-Evidence` (αναμένεται absent).
- PoC test artifact hashes (synthetic fixtures).

**Δεν** καταγράφονται/διαβάζονται/συγκρίνονται: live `.openclaw`, production sessions/memory, Telegram credentials, API keys, production workspace/client data. Η επιβεβαίωση απομόνωσης βασίζεται στην VM boundary και στα δικά της artifacts.

### 3.4 C1 actions (μετά από έγκριση)

1. **VM snapshot & VM-only baseline** (χωρίς πρόσβαση σε live OpenClaw).
2. **Provision:** root/subdirs, 3 C1 PoC test accounts (`AIONPoC-Broker`, `AIONPoC-Client`, `AIONPoC-Agent`) με τυχαία credentials, DPAPI credentials, ACLs, pipe config, seed registry/policy/audit/approvals/canaries· ο `AIONPoC-Runner` δημιουργείται μόνο στη C2.
3. **ACL/SID evidence:** effective ACL verification και καταγραφή των πραγματικών account SIDs στο `evidence\c1\accounts-sids.json`.
4. **Start broker** ως `AIONPoC-Broker` (χωρίς admin token), named pipe με το explicit DACL του §4.
5. **C1 tests** (βλ. §3.5): ACL denial, unauthorized pipe clients, malformed/oversized/replayed requests, tamper, audit lifecycle, admin update.
6. **Checkpoint/verifier:** admin-run verifier παράγει/ελέγχει `LOCALLY_PROTECTED_CHECKPOINT` και audit coverage.
7. **Evidence export** υποχρεωτικά πριν από rollback (§6).
8. **Stop broker, rollback/restore VM, verify absence & evidence preserved.**

### 3.5 C1 tests / expected evidence

- `acl-effective.json`: agent/runner/client/broker effective rights όπως ορίζονται· agent/runner Deny σε control/evidence.
- `accounts-sids.json`: resolved SIDs για broker/client/agent/runner + well-known SIDs.
- `pipe-authz.json`: `AIONPoC-Client`/admin connections επιτρέπονται· agent/runner/unauthorized SID απορρίπτονται (OS DACL ή server SID check)· καταγραφή κάθε received/rejected request.
- `ipc-validation.json`: max 16 KiB, invalid schema/toolId/extra fields/depth/property count, read timeout 2s, per-connection 1 request, rate limit, oversized/malformed/replayed απορρίπτονται και auditάρονται.
- `tamper-tests.json`: registry-only, registry+hash, audit-only, audit+head, ολόκληρο audit+head έναντι `LOCALLY_PROTECTED_CHECKPOINT` → εντοπισμός στο βαθμό που ισχύει (§5). Δεν ισχυρίζεται external immutability.
- `audit-chain.json`: chain/head/request coverage· denied/failed/interrupted καταγραφές.
- `broker-auth.json`: broker τρέχει ως `AIONPoC-Broker` (non-admin), χωρίς admin token.
- `admin-update.json`: validated admin update + update-log + rollback point.
- `evidence-export.json`, `rollback.json` στο evidence destination.

## 4. Broker identity, named pipe και IPC security

### 4.1 Broker identity
- **Windows identity:** `AIONPoC-Broker` (dedicated local account, non-admin, no privileged groups).
- **SID:** resolved at provisioning; recorded in `C:\ProgramData\AION-PoC\evidence\c1\accounts-sids.json` και στο exported evidence. Δεν hardcoded machine SID.
- **Launch:** από το admin test harness με τα credentials του broker (DPAPI/`Start-Process -Credential`), χωρίς admin token. Δεν εγκαθίσταται service/task.
- **Privileges:** μόνο ό,τι απαιτείται για local process/pipe/Job Object· όχι Administrators/SYSTEM token.

### 4.2 Named pipe DACL — explicit allowed SIDs

Pipe: `\\.\pipe\aion-poc-control`

| Principal | SID | Pipe access |
|---|---|---|
| `NT AUTHORITY\SYSTEM` | `S-1-5-18` | Full |
| `BUILTIN\Administrators` | `S-1-5-32-544` | Full (admin verification/test) |
| `AIONPoC-Broker` | resolved SID, recorded in `accounts-sids.json` | Full (server/owner) |
| `AIONPoC-Client` | resolved SID, recorded in `accounts-sids.json` | Read/Write (call only) |
| `AIONPoC-Agent` | resolved SID | **Deny / no access** |
| `AIONPoC-Runner` | resolved SID | **Deny / no access** |
| Everyone / Authenticated Users / Users | `S-1-1-0` / `S-1-5-11` / `S-1-5-32-545` | **No allow / explicit deny** |

- **Η γνώση του pipe name δεν παρέχει δικαίωμα πρόσβασης.** Η DACL απορρίπτει connect πριν φτάσει request στον broker.
- **Authentication ≠ authorization:** ο broker επιβεβαιώνει πρώτα την ταυτότητα του client από το OS token (SID claims) και μετά ελέγχει αν το SID είναι στο allowlist και αν το ζητούμενο operation επιτρέπεται από policy.
- Αν connection φτάσει στον broker αλλά το SID δεν είναι εξουσιοδοτημένο → immediate reject, audit event `ipc_unauthorized` με client SID (όσο διαθέσιμο από OS), χωρίς εκτέλεση.
- OS-level connect denials δεν φαίνονται στον broker· η ύπαρξη/αποτέλεσμα τους καταγράφεται από το test harness και, όπου είναι διαθέσιμο, από OS auditing (χωρίς να απαιτείται αλλαγή audit policy στο C1 χωρίς έγκριση).

### 4.3 IPC request validation & limits

- Max IPC request size: **16 KiB** (envelope + JSON input). Oversized → close + audit `ipc_rejected`/`request_too_large`.
- Envelope schema (strict, no extra fields):
  `{ "version": "1", "requestId": "<uuid>", "toolId": "<approved id>", "input": { ... }, "approvalId": "<optional>" }`
- Tool ID: exact match σε `APPROVED_IDS`/registry, max 64 chars, pattern `^aion\.[a-z0-9.-]+$`.
- Input: JSON object, depth ≤ 8, max 32 properties, schema validation πριν από οποιαδήποτε ενέργεια.
- Timeouts: connection/read timeout **2s**· max **1 request per connection**· processing/response timeout σύμφωνα με tool timeout (PoC ≤30s)· idle connection closed.
- Rate limit: max **10 requests/min per allowed client SID**· υπέρβαση → reject + audit· repeated malformed/unauthorized requests → temporary reject/close και audit.
- Authorization: tool permission/risk/approval checks όπως στο registry/policy· approvalId nonce/expiry/inputDigest/session binding.
- **Audit:** κάθε received request (allowed ή μη), validation failure, authorization failure, rate-limit rejection, approval failure, execution start/outcome/interruption → audit record με requestId, client SID, toolId, reason. Κάθε received request καταλήγει σε τελικό event (`completed|failed|timeout|rejected|interrupted`).

## 5. Audit integrity, checkpoint classification & independent verification

### 5.1 `LOCALLY_PROTECTED_CHECKPOINT`

Το `C:\ProgramData\AION-PoC\control\audit\anchors\checkpoint.json` είναι **`LOCALLY_PROTECTED_CHECKPOINT`** — τοπικά προστατευμένο, **όχι** εξωτερικό ή αμετάβλητο.

| Principal | Access στο checkpoint |
|---|---|
| `BUILTIN\Administrators`, `NT AUTHORITY\SYSTEM` | Full |
| `AIONPoC-Broker` | Read only |
| `AIONPoC-Client`, `AIONPoC-Agent`, `AIONPoC-Runner` | No access / Deny |

- **Ποιος το ελέγχει:** admin-run `aion-poc-audit-verify.mjs` ελέγχει ότι `checkpoint.count/lastHash` συμφωνούν με audit chain/head· admin ενημερώνει checkpoint μετά από verification και καταγράφει το γεγονός στο `control\admin\update-log.jsonl`.
- **Τι ανιχνεύει:** αλλαγή audit/head από agent/runner ή τοπική αλλοίωση που δεν συμφωνεί με το checkpoint.
- **Τι ΔΕΝ εγγυάται:** αν παραβιαστεί ολόκληρο το PoC host ή δράσει administrator με πλήρη πρόσβαση, μπορεί να ξαναγραφτεί και το audit και το checkpoint· δεν είναι immutable/external.
- **Independent evidence verification:** το exported evidence + SHA-256 manifest εξάγεται εκτός PoC namespace (§6) και ανεξάρτητος reviewer επανυπολογίζει hashes/ελέγχει chain/manifest από το exported copy.
- **External/WORM audit storage:** δεν υλοποιείται σε C1/C2· αποτελεί μελλοντική επιλογή.

### 5.2 Ρητός διαχωρισμός εννοιών

| Έννοια | Τι παρέχει | Τι δεν παρέχει |
|---|---|---|
| Hash-chain integrity | Ανίχνευση αλλαγής record αν το head/chain είναι ακέραιο | Δεν προστατεύει αν ξαναγραφτεί όλο το history+head |
| Local checkpoint protection (`LOCALLY_PROTECTED_CHECKPOINT`) | Τοπική προστασία/ανίχνευση από agent/runner | Δεν είναι αμετάβλητο απέναντι σε admin/host compromise |
| Independent evidence verification | Εξωτερικός reviewer επαληθεύει exported manifest/chain | Δεν είναι runtime immutability |
| External/WORM audit storage | Υποψήφια εξωτερική αμεταβλητότητα/anchoring | Δεν υπάρχει ακόμη· εκτός C1/C2 scope |

### 5.3 Interrupted executions
- Πριν το spawn: audit `execution_started` + journal entry (`requestId`, toolId, inputDigest, startedAt).
- Σε crash/restart: broker διαβάζει journal, γράφει `execution_interrupted` (unknown outcome) για κάθε ανοιχτό request και κλείνει το journal entry.
- Ο verifier απαιτεί κάθε requestId να έχει αρχικό και τελικό event (συμπεριλαμβανομένων rejected/failed/timeout/interrupted).

## 6. Evidence preservation: `EVIDENCE_EXPORT_AND_VERIFICATION`

**Υποχρεωτικό πριν από οποιοδήποτε cleanup ή VM snapshot restore.** Το evidence δεν διαγράφεται μαζί με το PoC namespace.

### 6.1 Evidence destination
- Εντός VM, εκτός PoC namespace: `C:\AION-PoC-Evidence\<runId>\`
  - ACL: `Administrators`/`SYSTEM` Full· `AIONPoC-Broker`/`Client`/`Agent`/`Runner` **No access/Deny**.
  - Δεν αφαιρείται από `aion-poc-cleanup.ps1` και εξαιρείται από snapshot restore cleanup.
- Πριν από snapshot restore, το `<runId>` exported evidence αντιγράφεται σε **admin-controlled host destination εκτός VM** (π.χ. `AION-PoC-Evidence-<runId>\` στον test host) και επαληθεύεται ξανά. Η ακριβής host διαδρομή καταγράφεται στο approval/evidence manifest. Δεν είναι προσβάσιμη από agent/runner.

### 6.2 Υποχρεωτικά βήματα
1. **Freeze:** σταμάτημα broker/test producers· καμία νέα εγγραφή evidence.
2. **Export:** `aion-poc-export-evidence.ps1` (admin) αντιγράφει `evidence\c1`, `evidence\c2`, logs, ACL/SID reports, VM snapshot ID, commit SHA, timestamps, run IDs, test results → `C:\AION-PoC-Evidence\<runId>\` (χωρίς credentials/secrets).
3. **Manifest:** δημιουργία `evidence-manifest.json` + `SHA256SUMS` για κάθε αρχείο.
4. **Verify:** έλεγχος ότι όλα τα αναμενόμενα artifacts υπάρχουν και όλα τα SHA-256 έχει επαληθευτεί.
5. **Host copy:** αντιγραφή/επαλήθευση στο host-side admin destination πριν από snapshot restore.
6. **Independent check:** ανεξάρτητος reviewer επανυπολογίζει hashes/ελέγχει manifest/chain από το exported evidence.
7. **Rollback/cleanup:** μόνο μετά την επιτυχή εξαγωγή/επαλήθευση.
8. **Rollback result:** `rollback-result.json` γράφεται στο `C:\AION-PoC-Evidence\<runId>\` (όχι μέσα στο PoC root) και προστίθεται/επιβεβαιώνεται στο manifest.
9. **Post-rollback:** επιβεβαίωση απουσίας PoC artifacts στη VM· επιβεβαίωση ότι το exported evidence παραμένει διαθέσιμο/επαληθεύσιμο.

### 6.3 Rollback success criteria
- Το PoC περιβάλλον έχει επανέλθει στο αρχικό snapshot ή έχει καθαριστεί.
- Η απουσία PoC artifacts έχει επαληθευτεί **μόνο εντός VM** (χωρίς σύγκριση live OpenClaw).
- Το exported evidence παραμένει διαθέσιμο και επαληθεύσιμο εκτός PoC namespace/host copy.
- Κανένα PoC account/rule/task/service/pipe/process δεν απομένει.

## 7. C2 — OS-isolated Runner PoC (ξεχωριστή έγκριση)

### 7.1 Αρχεία/objects
- `...\bin\aion-poc-runner-helper.ps1`: protected helper (Job Object + runner process creation/capture/termination).
- `...\runner\scripts\ops\poc-read-only.mjs`: synthetic read-only fixture tool.
- `...\runner\data\allowed\sample.json`: allowed read data.
- `...\runner\data\denied\canary.txt`: runner-denied canary.
- `...\fake-workspace\agent-canary.txt`, `secret-canary.txt`: denied-to-runner canaries.
- `...\evidence\c2\`: C2 evidence (πριν την εξαγωγή).
- `AIONPoC-Runner` ACLs: read/execute scripts, read-only allowed data· Deny control/bin/evidence/fake-workspace/denied.
- Runner logon: non-admin, deny interactive· no privileged groups.

### 7.2 C2 tests
- Runner identity/SIDs/privileges non-admin.
- Filesystem write/delete/rename/chmod denied σε workspace/control/scripts/evidence/allowed data.
- Read denied canaries/control → denied· read allowed fixture → success.
- Job Object: parent→child→grandchild termination· **`parentTerminationVerified`** (parent PID check) και **`processTreeTerminationVerified`** (Job Object/OS evidence) ως ξεχωριστά πεδία.
- Broker crash: Job Object kill-on-close· restart → journal `execution_interrupted` audit· no descendants alive.
- Audit independence: runner cannot read/write/delete audit· broker logs all request/outcomes· verifier coverage.
- Network isolation stop gate: runner outbound TCP/DNS attempt προς controlled test endpoint → expected denied· αν ο local-account μηχανισμός δεν μπορεί να επιβάλλει αξιόπιστο outbound block, **δεν δηλώνεται network isolation** και απαιτείται AppContainer/VM εναλλακτική πριν το C3.
- Evidence export/verification πριν από rollback (§6).

## 8. C3 prerequisites (δεν εγκρίνονται τώρα)

1. **Truly isolated OpenClaw:** νέο profile/state dir, νέο workspace, νέο loopback port, temporary credentials· **χωρίς** ενεργό Telegram, production sessions, κοινά secrets/tokens.
2. **`/tools/invoke`:** έλεγχος ότι κάθε invocation περνά από protected policy/adapter· απόρριψη danger/unauthorized tools· εξέταση απενεργοποίησης/περιορισμού endpoint.
3. **Control UI insecure auth:** στο isolated profile `controlUi.allowInsecureAuth=false` και αρνητικό test ότι insecure access απορρίπτεται· καμία αλλαγή στο live config τώρα.
4. **Audit:** C1/C2 evidence για chain, `LOCALLY_PROTECTED_CHECKPOINT`, independent verification και failed/interrupted requests πριν συνδεθεί adapter.

## 9. Approval checklist

### C1 — ξεχωριστή ρητή έγκριση (δεν δίνεται με αυτό το έγγραφο)
- [ ] Isolated Windows 11 VM με snapshot
- [ ] Δημιουργία `C:\ProgramData\AION-PoC\` + `C:\AION-PoC-Evidence\<runId>\`
- [ ] Δημιουργία accounts: `AIONPoC-Broker`, `AIONPoC-Client`, `AIONPoC-Agent` (runner στο C2)
- [ ] ACLs/pipe DACL/DPAPI credentials μόνο στο PoC namespace/VM
- [ ] Εκτέλεση protected broker ως `AIONPoC-Broker` (χωρίς μόνιμο service/task)
- [ ] Tests §3.5 + evidence export/verification + rollback

### C2 — ξεχωριστή ρητή έγκριση, μόνο μετά από C1 review
- [ ] `AIONPoC-Runner` + runner helper/Job Object + ACLs
- [ ] Network restriction mechanism/stop gate
- [ ] C2 tests §7.2 + evidence export + rollback

### Δεν εγκρίνονται εδώ
- C3 isolated OpenClaw/adapter/οποιαδήποτε αλλαγή OpenClaw.
- Live OpenClaw/Gateway/Telegram/cron/hooks/plugins/tasks/services/accounts/ACLs/production.
- `C:\ProgramData\AION\`, ενεργοποίηση/merge/integration.
- Μόνιμα services/accounts εκτός PoC namespace.

## 10. Exit criteria πριν από C3
1. C1 + C2 evidence πλήρη, exported, hashed και ανεξάρτητα επαληθεύσιμα (§6).
2. Rollback verification επιτυχής (VM restore/cleanup· absence verified· evidence preserved).
3. Καμία αλλαγή σε live OpenClaw/Windows/production.
4. Νέο ανεξάρτητο review των C1/C2 αποτελεσμάτων πριν από έγκριση C3.

**Τελική θέση:** `C1/C2 PLAN R1 — PLAN ONLY` · **καμία ενέργεια δεν έχει εκτελεστεί** · C1 NOT APPROVED · C2 NOT APPROVED · C3 NOT APPROVED · Integration NOT APPROVED · Activation NOT APPROVED.
