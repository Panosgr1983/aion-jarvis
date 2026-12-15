# Stage 1C — Protected Control Plane Design

**Ημερομηνία:** 2026-12-15  
**Status:** Design only. Καμία δημιουργία service/ACL/account/root, καμία αλλαγή σε live OpenClaw ή production.  
**Σχετιζόμενα:** [`STAGE1C-PROTECTED-EXECUTION-ARCHITECTURE-2026-12-15.md`](STAGE1C-PROTECTED-EXECUTION-ARCHITECTURE-2026-12-15.md), [`P1-AUDIT-PROTECTION-ASSESSMENT-2026-12-15.md`](P1-AUDIT-PROTECTION-ASSESSMENT-2026-12-15.md)

## 1. Σκοπός

Το Protected Control Plane είναι η έννοια «πηγή αλήθειας» και ο φύλακας για:

- το επιτρεπτό registry των tools,
- το policy/approval state,
- το integrity anchor,
- το audit history,
- τη διαδικασία admin-only αλλαγών.

Βρίσκεται **εκτός** του agent-writable workspace και δεν μπορεί να τροποποιηθεί από τον Jarvis ή τον tool runner.

## 2. Προτεινόμενη τοποθεσία και ownership

Προτεινόμενο root (design only, δεν δημιουργήθηκε):

```text
C:\ProgramData\AION\control\
├─ registry\
│  ├─ tool-registry.json
│  ├─ tool-registry.sha256
│  └─ versions\
├─ policy\
│  ├─ tool-policy.json
│  └─ policy.sha256
├─ approvals\
│  ├─ pending\
│  └─ decisions\
├─ audit\
│  ├─ segments\
│  ├─ head.json
│  └─ anchors\
├─ admin\
│  ├─ update-log.jsonl
│  └─ backup\
└─ runtime\
   └─ service-state.json
```

### Ownership / ACL model

| Principal | registry/policy | approvals | audit | admin/update |
|---|---|---|---|---|
| `NT AUTHORITY\SYSTEM` | Full | Full | Full | Full |
| `BUILTIN\Administrators` | Full | Full | Full (or read + admin break-glass) | Full |
| Protected service account | Read (service) | Read/append via service | Append via service | No |
| `AIONToolRunner` (runner identity) | No access (or read-only minimal policy if required) | No access | No access | No access |
| Agent/Jarvis user | **No access / deny** | **No access / deny** | **No access / deny** | **No access** |
| Interactive admin | Full via UAC/admin tooling | Full via UAC | Read/verify | Full via UAC |

Απαιτήσεις:
- Inheritance disabled στο control root.
- Ρητά deny entries για τον agent και τον runner identity όπου χρειάζεται.
- Το root ανήκει σε Administrators/SYSTEM.
- Καμία write/delete/change-permissions πρόσβαση για non-admin principals.
- Ο έλεγχος γίνεται με effective ACL verification (π.χ. `icacls`/PowerShell ACL audit) και negative tests, όχι μόνο με ανάγνωση config.

## 3. Components

### 3.1 Registry & Policy service

- Κρατά το explicit registry (4 approved IDs) και policy (`allowedPermissions`, `allowedRisk`, timeouts, approval rules).
- Εκδίδει **signed/hashed manifest** ή hash anchor που δεν μπορεί να αλλάξει ο agent.
- Κάθε αλλαγή γίνεται από admin-only update tool:
  1. validate schema + tests,
  2. write staging,
  3. atomic replace,
  4. update hash/anchor/version,
  5. audit admin change,
  6. rollback point.
- Ο dispatcher/adapter δεν διαβάζει απευθείας agent-writable αρχείο· λαμβάνει verified policy snapshot από το control plane (IPC) ή από admin-owned read-only path.

### 3.2 Approval service

- Approval record περιλαμβάνει τουλάχιστον:
  - `approvalId` (nonce),
  - `toolId`,
  - `inputDigest` (canonical JSON/hash),
  - `caller`/`session` binding,
  - `requestedAt`, `expiresAt`,
  - `decision` (`approved`/`denied`), `decidedBy`, `reason`.
- Οι εγκρίσεις δημιουργούνται/αποφασίζονται από human/admin διαδρομή, όχι από τον agent.
- Replay protection: nonce μίας χρήσης, expiry, binding σε input digest.
- Για τα 4 initial read-only tools το `requiresApproval` είναι false· το approval service είναι απαραίτητο για μελλοντικά write/deploy tools και για οποιαδήποτε αλλαγή policy.

### 3.3 Protected audit sink

- Ο service είναι ο μόνος writer στο audit store.
- Κάθε execution στέλνει append request με:
  - caller/session id (όχι secrets),
  - toolId,
  - redacted input digest + approvalId (αν υπάρχει),
  - process/runner identity,
  - parent/process-tree termination facts,
  - stdout/stderr digest, exit code, duration,
  - timestamp, sequence, prevHash.
- Service επαληθεύει schema/sequence/chain, γράφει transactionally και επιστρέφει record hash.
- **External anchor:** το head hash/chain checkpoint δημοσιεύεται/αποθηκεύεται έξω από το agent write scope (admin-owned anchor store ή remote append-only/WORM sink), ώστε rewrite ολόκληρου του local history να ανιχνεύεται.
- Locking/atomicity γίνεται εντός του service (transaction/queue), όχι με agent-writable lock files.
- Fail closed αν ο service δεν είναι διαθέσιμος.

### 3.4 Protected broker / IPC

- Τοπικό IPC (named pipe ή loopback με στενό scope) από τον adapter/dispatcher προς το control plane.
- Απαιτείται caller verification: identity/SID, pipe ACL, session token, nonce.
- Το IPC API εκθέτει μόνο έτοιμες λειτουργίες (`getPolicySnapshot`, `requestApproval`, `appendAudit`, `executeApprovedTool`), όχι arbitrary command/path.
- Καμία shell interpolation· structured messages με schema validation και request size limits.

## 4. Update / change management

- Admin-only CLI/script (`AION-Control-Admin`), εκτελείται με UAC/αποκλειστικά από admin.
- Βήματα:
  1. validate proposed registry/policy/test evidence,
  2. create backup/rollback point,
  3. write versioned file/staging,
  4. verify hashes,
  5. atomic replace/switch anchor,
  6. append admin update audit,
  7. verify effective ACLs.
- Ο agent δεν μπορεί να καλέσει το admin CLI/update path.
- Τα tests που απαιτούνται πριν από update περιλαμβάνουν schema, negative tests, tamper detection, ACL verification.
- Αλλαγές σε policy/approval rules απαιτούν ανθρώπινη έγκριση και καταγράφονται στο admin audit.

## 5. Threat model / abuse cases

| Threat | Mitigation |
|---|---|
| Agent αλλάζει registry + hash | admin-owned path/ACL· agent δεν έχει write· signed/anchor manifest |
| Agent διαγράφει/ξαναγράφει audit + head | protected audit service + external anchor + ACL denial |
| Agent καλεί απευθείας service/update | IPC caller verification; admin-only update path; pipe ACL |
| Replay approval | nonce/expiry/input digest/session binding |
| Compromised tool output επηρεάζει policy | service validates schema; policy immutable per version; human approval for changes |
| Service/helper αντικατάσταση | ACL/ownership/signature/integrity verification πριν εκτελεστεί |
| Denial of service / service down | fail closed; explicit alert; no fallback to agent-writable path |
| Race σε lock/audit | transactional service queue/locking; όχι client-side file locks |
| Backup/rotation leak | protected backup ACL; retention/secure deletion policy |

## 6. Failure modes

- **Control plane unavailable:** dispatcher refuses execution (exit 8 / structured error) και πολιτική alert.
- **Audit unavailable:** fail closed πριν από spawn.
- **Hash/anchor mismatch:** fail closed, incident/alert, κανένα automatic downgrade.
- **IPC timeout/validation error:** reject request, no partial execution.
- **Disk full/rotation failure:** fail closed; operator action required.
- **ACL drift:** startup verification + periodic check (design detail), alert/fail closed.

## 7. Acceptance tests (προς υλοποίηση σε Stage C1/C2)

1. Non-admin/agent write, append, delete, rename, change-permissions στο registry/policy/audit αποτυγχάνει.
2. Agent αλλάζει και registry και hash → rejected λόγω admin anchor/ACL.
3. Agent αντικαθιστά ολόκληρο audit JSONL + head → external anchor/anchor verification εντοπίζει.
4. Ταυτόχρονες append/execution αιτήσεις → σωστό sequencing, καμία απώλεια.
5. Approval replay/expired/mismatched digest → rejected.
6. Service down → fail closed, μηδενικό spawn.
7. Admin update δουλεύει μόνο με UAC/admin identity, καταγράφεται, έχει rollback.
8. Effective ACL audit επιβεβαιώνει άρνηση write/delete/change-permissions για agent/runner.
9. Control-plane files αόρατα/μη προσβάσιμα από runner identity.
10. Καμία αλλαγή σε live OpenClaw/Windows tasks/Gateway/production χωρίς ξεχωριστή έγκριση.

## 8. Παραδοχές / ανοιχτές αποφάσεις

- Αν θα είναι ένα ενιαίο protected service ή δύο (control plane + audit) — η ενιαία αρχική υλοποίηση μειώνει complexity αλλά αυξάνει blast radius· εναλλακτικά split με σαφή IPC.
- Αν ο service θα είναι Windows service (SYSTEM) ή scheduled broker υπό dedicated service account.
- Πώς αποθηκεύεται/προστατεύεται το external anchor (τοπικό admin path vs remote/WORM).
- Αν ο runner χρειάζεται καθόλου read access στο registry/policy· ιδανικά όχι (ο broker το φορτώνει και του δίνει μόνο τα επιτρεπτά argv).
- Πώς γίνεται secure update/rollback του helper/service.

**Δεν έγινε καμία υλοποίηση ή αλλαγή συστήματος σε αυτό το στάδιο.**
