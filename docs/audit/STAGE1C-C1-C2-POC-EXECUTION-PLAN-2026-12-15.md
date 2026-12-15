# Stage 1C — C1/C2 PoC Execution Plan

**Ημερομηνία:** 2026-12-15  
**Status:** Plan only. **Δεν εγκρίνεται και δεν εκτελείται καμία αλλαγή** μέχρι ρητή ξεχωριστή έγκριση για C1 και C2.  
**Baseline:** Stage 1C design commit `5eb9342858ec3bdd3569918ae3fc0080c644401b`.  
**Σχετιζόμενα:** [`STAGE1C-PROTECTED-EXECUTION-ARCHITECTURE-2026-12-15.md`](STAGE1C-PROTECTED-EXECUTION-ARCHITECTURE-2026-12-15.md), [`STAGE1C-PROTECTED-CONTROL-PLANE-DESIGN-2026-12-15.md`](STAGE1C-PROTECTED-CONTROL-PLANE-DESIGN-2026-12-15.md), [`STAGE1C-OS-ISOLATION-DESIGN-2026-12-15.md`](STAGE1C-OS-ISOLATION-DESIGN-2026-12-15.md)

## 1. Σκοπός και σειρά

Το plan καλύπτει **C1 (Protected Control Plane PoC)** και **C2 (OS-isolated Runner PoC)** πριν από το C3 (Isolated OpenClaw PoC). Η σειρά είναι σκόπιμη: δεν δοκιμάζεται adapter πάνω σε control plane/runner που δεν έχουν ακόμη αποδειχθεί.

Κάθε φάση έχει δικό της approval gate:

```text
Design approved with conditions
        │
        ▼
C1 approval ──► C1 PoC ──► C1 evidence + rollback verification
        │
        ▼
C2 approval ──► C2 PoC ──► C2 evidence + rollback verification
        │
        ▼
C3 approval ──► Isolated OpenClaw PoC (όχι μέρος αυτού του plan)
        │
        ▼
C4 Independent Review ──► C5 Live Integration (ξεχωριστή τελική έγκριση)
```

## 2. Target environment και ρητά όρια

### Προτεινόμενο περιβάλλον
- **Isolated Windows 11 Pro VM** με snapshot πριν από οποιαδήποτε αλλαγή. Προτιμάται έναντι του κύριου μηχανήματος.
- Εναλλακτικά, τοπικό test root μόνο με **ξεχωριστή ρητή έγκριση** για αλλαγές στο κύριο μηχάνημα· το plan δεν αποτελεί τέτοια έγκριση.

### Ρητά forbidden zones (καμία αλλαγή)
- `<openclaw-home>\` (live config, credentials, sessions, memory, hooks, plugins, cron).
- Ενεργό OpenClaw Gateway/processes, Telegram, μοντέλα/providers, live tasks.
- `<workspace>\` και οποιοδήποτε production/client data.
- Το μελλοντικό production root `C:\ProgramData\AION\` — το PoC χρησιμοποιεί **διαφορετικό** test namespace `C:\ProgramData\AION-PoC\`.
- Δίκτυο/production endpoints· κανένα πραγματικό credential ή secret σε test fixtures.

### PoC namespace
- Test root: `C:\ProgramData\AION-PoC\`
- Test named pipe: `\\.\pipe\aion-poc-control`
- Test local accounts: `AIONPoC-Agent` (simulates unprivileged agent), `AIONPoC-Runner` (low-privilege tool runner).
- Test service/broker process: `aion-poc-broker` (elevated protected process· **δεν** εγκαθίσταται ως μόνιμο Windows service στο C1).
- Κωδικοί: τυχαίοι PoC-only, αποθηκευμένοι μόνο σε admin-only DPAPI file `C:\ProgramData\AION-PoC\config\*.cred`, ποτέ σε repo/log.

## 3. C1 — Protected Control Plane PoC

### 3.1 Ακριβή αρχεία/objects που θα δημιουργηθούν

| Path | Σκοπός | Περιεχόμενο/σημείωση |
|---|---|---|
| `C:\ProgramData\AION-PoC\` | Test control root | Ownership Administrators/SYSTEM, inheritance disabled |
| `...\bin\aion-poc-broker.mjs` | Protected broker/audit process | Named pipe server, policy/registry load, audit append, approval check (minimal PoC) |
| `...\bin\aion-poc-audit-verify.mjs` | Independent audit verifier | Admin-run read-only verifier: chain/head/anchor/sequence/request coverage |
| `...\bin\aion-poc-provision.ps1` | Provisioning script (admin) | Δημιουργεί accounts, dirs, ACLs, DPAPI creds, seed files· idempotent/check mode |
| `...\bin\aion-poc-cleanup.ps1` | Rollback script (admin) | Αφαιρεί μόνο PoC objects· verification mode |
| `...\config\poc-config.json` | Test config | Paths, pipe name, test timeouts· χωρίς secrets |
| `...\config\agent.cred`, `runner.cred` | DPAPI-protected PoC passwords | Admin/SYSTEM read only· deleted on rollback |
| `...\control\registry\tool-registry.json` | Test registry | Copies approved 4-tool registry |
| `...\control\registry\tool-registry.sha256` | Registry anchor | Admin-owned |
| `...\control\policy\tool-policy.json` | Test policy | `allowedPermissions`, `allowedRisk`, approval rules |
| `...\control\policy\policy.sha256` | Policy anchor | Admin-owned |
| `...\control\audit\audit.jsonl` | Protected audit log | Append via broker only; `seq`, `prevHash`, `recordHash`, requestId |
| `...\control\audit\head.json` | Protected head | `count`, `lastHash`, `anchorVersion` |
| `...\control\audit\anchors\checkpoint.json` | External test anchor | Admin-owned checkpoint digest outside audit writer scope (for tamper test) |
| `...\control\audit\journal\open-requests.json` | Interrupted-execution journal | Tracks in-flight requestIds; startup writes `interrupted` outcomes |
| `...\control\approvals\requests\` | Approval requests | Sample request/decision files (nonce/input digest/expiry) |
| `...\control\approvals\decisions\` | Approval decisions | Admin-only writes |
| `...\control\admin\update-log.jsonl` | Admin change audit | Registry/policy update records, rollback point IDs |
| `...\control\admin\state.json` | Current version/anchor state | Admin-only |
| `...\fake-workspace\` | Simulated agent-writable workspace | Canary files μόνο για ACL tests· καμία σχέση με live workspace |
| `...\evidence\c1\` | C1 evidence | JSON/MD logs: ACL checks, tamper tests, audit tests |

### 3.2 Accounts και permissions

| Principal | `control\` | `bin\` | `fake-workspace\` | `evidence\` |
|---|---|---|---|---|
| `BUILTIN\Administrators` | Full (UAC) | Full | Full | Full |
| `NT AUTHORITY\SYSTEM` | Full | Full (Read/Execute) | Full | Full |
| `AIONPoC-Agent` (non-admin) | **Deny all** (no read/write/delete/ACL) | No access | Read/Write (simulated agent) | No access |
| `AIONPoC-Runner` (non-admin) | **Deny all** | No access | **No access/Deny** | No access |
| Broker process (elevated) | Read/append audit via broker | Read/Execute | Read/Write only test canary | Read/Write test evidence |
| Interactive admin | Full via UAC | Full | Full | Full |

- `control\` inheritance disabled· explicit deny ACEs για agent/runner.
- Broker γράφει audit/head/anchors/journal· runner/agent δεν έχουν write.
- Named pipe ACL: μόνο authenticated admin/broker/test client επιτρέπεται· agent/runner deny.
- Καμία χρήση `icacls`/ACL change εκτός `C:\ProgramData\AION-PoC\`.
- Δεν δημιουργείται Windows service ή scheduled task στο C1· ο broker ξεκινά ως elevated προστατευόμενη διεργασία από το test harness και σταματά στο τέλος.

### 3.3 C1 actions (μετά από έγκριση)

1. **Snapshot/record baseline:** λίστα existing local users/groups, scheduled tasks/services, firewall rules, `C:\ProgramData\AION*`, hashes/settings of live `openclaw.json` (read-only, χωρίς να εκτυπώνονται secrets).
2. **Provision:** δημιουργία `AION-PoC` root/subdirs, test accounts, ACLs, DPAPI credentials, named pipe config, seed registry/policy/audit/approvals/canary fixtures.
3. **ACL verification:** effective ACL audit (`icacls`/PowerShell) για admin/SYSTEM/agent/runner· αρχείο evidence.
4. **Start broker:** elevated protected broker ακούει στο named pipe.
5. **Negative access tests:** agent/runner δοκιμάζουν read/write/delete/rename/change-perms σε control/bin/audit/anchors/journal → expected denial.
6. **Tamper tests:** admin/test harness αλλοιώνει registry-only, registry+hash, audit-only, audit+head, ολόκληρο audit+head → anchor/verifier εντοπίζει.
7. **Audit lifecycle tests:** success/failure/denied/approval-replay/expired/duplicate request, broker restart recovery from journal, verifier coverage report.
8. **Admin update test:** test registry/policy update μέσω admin script/tool με validation, hash/anchor update, update-log record, rollback point.
9. **Collect evidence** σε `evidence\c1\`.
10. **Stop broker, run cleanup/rollback verification** (βλ. §5) και καταγραφή αποτελέσματος.

### 3.4 C1 tests / expected evidence

- `acl-effective.json`: agent/runner read/write/delete/rename/chmod denied.
- `tamper-tests.json`: registry, hash, audit, head, checkpoint tamper detected· καμία αποδοχή.
- `audit-chain.json`: chain/head/anchor valid· requestId coverage.
- `audit-failures.json`: denied/invalid/expired/replayed/interrupted requests καταγράφηκαν.
- `broker-auth.json`: unauthorized pipe caller rejected.
- `admin-update.json`: validated update + update-log + rollback.
- `rollback.json`: PoC objects removed· baseline unchanged.

## 4. C2 — OS-isolated Runner PoC

### 4.1 Ακριβή αρχεία/objects που θα δημιουργηθούν

| Path | Σκοπός |
|---|---|
| `C:\ProgramData\AION-PoC\bin\aion-poc-runner-helper.ps1` | Protected helper: create runner process/token + Job Object, capture output/exit, terminate job, return OS-level verification facts |
| `...\runner\scripts\ops\poc-read-only.mjs` | Synthetic read-only tool fixture (reads allowed data only, no network/write) |
| `...\runner\data\allowed\sample.json` | Readable test data root |
| `...\runner\data\denied\canary.txt` | Runner-denied canary (ACL) |
| `...\fake-workspace\agent-canary.txt` | Canary readable by agent, denied to runner |
| `...\fake-workspace\secret-canary.txt` | Simulated secret-only admin/agent canary, denied to runner |
| `...\control\` | Existing C1 control root: runner must have **no access** |
| `...\evidence\c2\` | C2 evidence: runner tests, process-tree tests, network tests, audit-interruption tests |

Προαιρετικά μόνο αν εγκριθεί ρητά: αντίγραφα των 4 πραγματικών read-only scripts σε admin-owned `runner\scripts\` με δικά τους synthetic data fixtures· όχι σε αυτό το αρχικό C2 scope.

### 4.2 Runner identity / permissions

| Resource | `AIONPoC-Runner` access |
|---|---|
| `control\` (registry/policy/audit/anchors/journal/approvals) | **Deny all** |
| `bin\` | No access/Deny (helper/broker only) |
| `runner\scripts\` | Read & Execute |
| `runner\data\allowed\` | Read-only |
| `runner\data\denied\`, `fake-workspace\`, `.openclaw\` (test canary) | Deny |
| `evidence\` | No access |
| Temp / user profile / network | No write / no access where not required |
| `AIONPoC-Runner` groups | none privileged· no Administrators/Backup/Power Users |
| Logon rights | deny interactive logon· only batch/process creation as needed |

### 4.3 C2 actions (μετά από έγκριση)

1. Provision runner account/ACLs/DPAPI credential/Job Object helper (test namespace only).
2. Verify runner token/groups via helper (non-admin, no extra privileges).
3. Start broker/helper, assign runner process to Job Object με `KILL_ON_JOB_CLOSE`.
4. Negative filesystem tests: runner write/delete/rename σε workspace/control/scripts/evidence/denied canaries → denied.
5. Negative read tests: runner read denied canaries (agent canary, secret canary, control files) → denied.
6. Positive test: synthetic read-only tool reads allowed data, returns output/digest/exit 0.
7. Process-tree tests: parent→child→grandchild· timeout/forced terminate· verify `parentTerminationVerified` και `processTreeTerminationVerified` μέσω Job Object/OS query.
8. Broker crash test: kill broker while runner tree runs → Job Object kill-on-close· restart broker· journal recovery writes `interrupted` audit records for open requests· verify no descendants alive.
9. Audit independence tests: runner cannot read/write/delete audit· broker records every request event (received, validation, approval, started, finished/failed/timeout/interrupted)· verifier checks coverage.
10. Network isolation test: runner attempt outbound TCP/DNS σε controlled test endpoint → expected denied. **Gate:** αν ο local-account μηχανισμός δεν μπορεί να επιβάλλει αξιόπιστο user-scoped outbound block, το C2 δεν δηλώνει network isolation και απαιτείται AppContainer/VM εναλλακτική πριν το C3.
11. Collect evidence, stop broker, rollback/verify.

### 4.4 C2 tests / expected evidence

- `runner-identity.json`: non-admin, group/privilege verification.
- `fs-negative.json`: write/read/delete/rename/chmod denied σε control/workspace/canaries.
- `fs-positive.json`: read allowed fixture + output digest.
- `process-tree.json`: parent/child/grandchild terminated· `processTreeTerminationVerified=true` από Job Object/OS evidence· `parentTerminationVerified` ξεχωριστό.
- `broker-crash.json`: job kill-on-close + journal/audit recovery `interrupted`.
- `audit-isolation.json`: runner write/read denied· audit coverage every request/outcome.
- `network.json`: allowed/denied result + μηχανισμός/περιορισμός.
- `rollback-c2.json`: PoC objects removed· baseline unchanged.

## 5. Rollback plan

### Prefer: VM snapshot restore
Σε isolated Windows 11 Pro VM: revert to snapshot πριν από C1/C2. Αυτό είναι το primary rollback και ελέγχεται πρώτο.

### Αν εκτελεστεί σε test host (μόνο μετά από ρητή έγκριση): `aion-poc-cleanup.ps1`
1. Σταμάτα broker/helper/runner processes (και ό,τι έχει Job Object).
2. Διαγραφή τυχόν named pipe endpoint (γίνεται με τερματισμό process).
3. Διαγραφή τυχόν PoC firewall rules (prefix `AION-PoC-`) — αν δημιουργήθηκαν.
4. Διαγραφή τυχόν PoC scheduled tasks/services (prefix `AIONPoC`/`AION-PoC`) — αν δημιουργήθηκαν.
5. Διαγραφή test accounts `AIONPoC-Agent`, `AIONPoC-Runner` και των credentials.
6. Admin take ownership μόνο στο `C:\ProgramData\AION-PoC\`· αφαίρεση root χωρίς follow reparse points.
7. Verification:
   - κανένα PoC account/group/rule/task/service/pipe/process,
   - `C:\ProgramData\AION-PoC` δεν υπάρχει,
   - live `.openclaw` config/tasks/services/Gateway untouched (before/after comparison),
   - κανένα νέο listening port ή network rule,
   - `C:\ProgramData\AION` (production-proposed path) untouched/absent.
8. Καταγραφή `rollback.json` στο evidence πριν το τελικό delete.

**Απαγόρευση:** το cleanup δεν αγγίζει τίποτα έξω από `C:\ProgramData\AION-PoC`, PoC accounts/prefixes και δεν κάνει rollback σε live OpenClaw.

## 6. Audit independent verification (condition 4)

- **Runner/agent δεν έχουν access** στο audit· μόνο broker γράφει.
- Broker καταγράφει κάθε request με μοναδικό `requestId` σε όλα τα στάδια:
  `request_received`, `validation_failed|policy_allowed`, `approval_required|approval_denied|approval_granted`, `execution_started`, `execution_completed|execution_failed|execution_timeout|execution_interrupted`.
- Πριν το spawn γράφει `execution_started` + journal entry· μετά writes outcome + clears journal. Σε crash/restart, ό,τι είναι ανοιχτό στο journal γράφεται ως `execution_interrupted` (unknown outcome) και επισημαίνεται για investigation.
- Ο ανεξάρτητος verifier `aion-poc-audit-verify.mjs` (admin-run) ελέγχει:
  - schema/sequence/hash chain/head,
  - checkpoint/external anchor,
  - κάθε `requestId` έχει αρχικό και τελικό event,
  - denied/failed/interrupted δεν λείπουν,
  - καμία ασυνέχεια/διπλό sequence,
  - runner/agent δεν μπορούν να αλλοιώσουν/διαγράψουν.
- Το `control\audit\anchors\checkpoint.json` είναι εκτός audit writer scope (admin-owned) και χρησιμοποιείται για ανίχνευση rewrite ολόκληρου του history+head.

## 7. C3 prerequisites (δεν εγκρίνονται τώρα — μόνο καταγραφή όρων)

Για να ξεκινήσει C3 αργότερα, απαιτούνται τα 4 conditions του design review:

1. **Truly isolated OpenClaw:** ξεχωριστό profile/state dir, workspace, loopback port (π.χ. 18790 — να επιβεβαιωθεί ελεύθερο), temporary credentials, **χωρίς** ενεργό Telegram, χωρίς production sessions, χωρίς κοινά secrets/tokens.
2. **`/tools/invoke`:** να αποδειχθεί ότι επιτρέπει μόνο ό,τι επιτρέπει το protected policy, ότι τα danger tools είναι denied και ότι δεν υπάρχει invocation εκτός protected adapter· εξέταση απενεργοποίησης/περιορισμού endpoint.
3. **Control UI insecure auth:** στο isolated profile `controlUi.allowInsecureAuth=false` και αρνητικό test ότι insecure access απορρίπτεται· καμία αλλαγή στο live config τώρα.
4. **Audit:** C1/C2 audit verification evidence να καλύπτει και αποτυχημένα/διακοπείσα requests πριν συνδεθεί adapter.

## 8. Approval checklist

### Τι θα εγκριθεί για C1 (ξεχωριστά)
- [ ] Target environment: isolated VM (προτεινόμενο) ή local test host με ρητό scope
- [ ] Δημιουργία `C:\ProgramData\AION-PoC\` και των ακριβών files/subdirs του §3.1
- [ ] Δημιουργία test accounts `AIONPoC-Agent` / `AIONPoC-Runner` (ή μόνο agent για C1)
- [ ] ACL changes μόνο στο PoC root
- [ ] Εκτέλεση elevated broker process (χωρίς μόνιμο service/task)
- [ ] Tests/evidence §3.4 και rollback verification

### Τι θα εγκριθεί για C2 (ξεχωριστά, μετά το C1 evidence)
- [ ] Runner helper + Job Object implementation
- [ ] Runner account/ACL/DPAPI credential
- [ ] Network restriction mechanism (firewall/AppContainer/VM) — αν δεν επιτευχθεί, stop gate
- [ ] Tests/evidence §4.4 και rollback verification

### Δεν εγκρίνονται με αυτό το plan
- C3 isolated OpenClaw profile, adapter, ή οποιαδήποτε αλλαγή OpenClaw.
- Οποιαδήποτε αλλαγή σε live Gateway, Telegram, cron, hooks, plugins, tasks/services, `.openclaw`, `C:\ProgramData\AION`, production data.
- Ενεργοποίηση/merge/integration του dispatcher.
- Δημιουργία μόνιμου service/account έξω από PoC namespace.

## 9. Exit criteria πριν από C3

1. C1 evidence πλήρες και ανεξάρτητα επαληθεύσιμο (ACL, tamper, audit chain/anchor, broker auth, admin update).
2. C2 evidence πλήρες (runner identity, filesystem denial, read allowed fixture, Job Object process-tree, broker crash/journal audit, audit isolation, network result).
3. Rollback verification επιτυχής (VM revert ή cleanup).
4. Καμία αλλαγή σε live OpenClaw/Windows/production.
5. Νέο ανεξάρτητο review των C1/C2 αποτελεσμάτων πριν από έγκριση C3.

**Τελική θέση:** `C1/C2 PLAN ONLY` · **καμία ενέργεια δεν έχει εκτελεστεί** · Integration NOT APPROVED · Activation NOT APPROVED.
