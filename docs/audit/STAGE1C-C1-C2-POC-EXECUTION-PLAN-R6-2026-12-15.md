# Stage 1C — C1/C2 PoC Execution Plan R6

**Τύπος εργασίας:** Documentation-only revision  
**Ημερομηνία:** 2026-12-15  
**Repository:** `Panosgr1983/aion-jarvis`  
**Βάση εργασίας:** commit `902a9623eaa76e0cc2d763d61c55d7cf1ce1a789` (R5)  
**Προηγούμενο σχέδιο:** [`STAGE1C-C1-C2-POC-EXECUTION-PLAN-R5-2026-12-15.md`](STAGE1C-C1-C2-POC-EXECUTION-PLAN-R5-2026-12-15.md)  
**Status:** PLAN ONLY — **C1 NOT APPROVED · C2 NOT APPROVED · C3 NOT APPROVED · Integration NOT APPROVED · Activation NOT APPROVED**

## 1. Σκοπός και διατήρηση R1/R2/R3/R4/R5

Το R6 κάνει μία τελευταία περιορισμένη διευκρίνιση στο **Finding A — Profile Unload**:

- Το `UnloadUserProfile(hToken, hProfile)` κλείνει το `hProfile` όταν ολοκληρωθεί επιτυχώς· **απαγορεύεται δεύτερο `CloseHandle`** στο `hProfile` μετά από επιτυχές unload.
- Αν το `UnloadUserProfile` επιστρέψει `FALSE`, καλείται **αμέσως** `GetLastError` και καταγράφεται ο κωδικός· δεν γίνεται αυθαίρετος χειρισμός του handle πέρα από όσα προβλέπει το API.
- Διακριτά states `PROFILE_UNLOAD_SUCCEEDED` και `PROFILE_UNLOAD_FAILED`· ενημερωμένα acceptance tests και Revision Report.

Το **Finding B — Hypervisor Snapshot Attestation** του R4 παραμένει ως έχει (PASS). Διατηρούνται χωρίς αποδυνάμωση όλες οι αποδεκτές διορθώσεις R1/R2/R3/R4/R5:
- **A — Baseline isolation:** baseline μόνο για την isolated VM· καμία πρόσβαση σε live OpenClaw/production.
- **B — `LOCALLY_PROTECTED_CHECKPOINT`:** χωρίς ισχυρισμό εξωτερικής/αμετάβλητης προστασίας.
- **C — Broker identity / IPC security:** dedicated non-admin broker, explicit SIDs, validation/limits, failure audit.
- **D — Evidence preservation:** evidence export/verification πριν από rollback.

## 2. Απόλυτα όρια εργασίας

### Επιτρέπονται (σε αυτό το documentation-only βήμα)
- Ανάγνωση/τεχνική αξιολόγηση των υπαρχόντων R3 εγγράφων.
- Αναθεώρηση του PoC Execution Plan και δημιουργία Revision Report.
- Ενημέρωση README, STATUS, CHANGELOG.
- Έλεγχοι συνέπειας εγγράφων και commit στο public repository.

### Απαγορεύονται ρητά
- Εκτέλεση C1 ή C2· δημιουργία Windows accounts· αλλαγές σε ACLs, firewall, services, scheduled tasks, registry.
- Δημιουργία VM ή αλλαγή VM snapshots· εκτέλεση provisioning/cleanup scripts.
- Δημιουργία named pipes ή broker processes.
- Αλλαγές σε OpenClaw, Gateway, Telegram, hooks, plugins ή ενεργό Jarvis.
- Αλλαγές σε `ops/run.mjs`, registry, dispatcher ή tests.
- Πρόσβαση σε live `.openclaw`, production sessions, memory, credentials ή client data.
- Χρήση πραγματικών credentials ή production endpoints.

**Δεν ζητείται να αποδειχθεί η λειτουργία μηχανισμών μέσω εκτέλεσης. Ορίζεται με ακρίβεια πώς θα αποδειχθεί όταν δοθεί ξεχωριστή έγκριση.** Ό,τι δεν μπορεί να αποδειχθεί χωρίς εκτέλεση χαρακτηρίζεται `REQUIRES_C1_VALIDATION`.

## 3. Target environment, paths και forbidden zones

### 3.1 Περιβάλλον
- **Isolated Windows 11 Pro VM** με snapshot πριν από οποιαδήποτε αλλαγή· προτεινόμενο και μοναδικό προς σχεδιασμό περιβάλλον για C1/C2.
- Καμία shared folder, host clipboard/drive access, RDP drive redirection ή δίκτυο προς production. Μόνο synthetic fixtures.
- **Μοναδική επιτρεπτή VM→host μεταφορά evidence:** offline dedicated evidence virtual disk (VHDX/VMDK) μέσω hypervisor admin (§4). Δεν επιτρέπεται shared folder, clipboard, network share ή δίκτυο ως εναλλακτική.

### 3.2 Forbidden zones
- Live OpenClaw configuration, Gateway, Telegram, production sessions/memory/workspace/client data.
- Live credentials, bot tokens, API keys, shared secrets, DPAPI stores πραγματικού συστήματος.
- `C:\ProgramData\AION\` (production-proposed path).
- `.openclaw` πραγματικού μηχανήματος και κάθε production endpoint.

**Baseline μόνο VM-local.** Δεν διαβάζεται/καταγράφεται/συγκρίνεται live `.openclaw` configuration.

### 3.3 Paths / namespaces

| Path / object | Χρήση |
|---|---|
| `C:\ProgramData\AION-PoC\` | Test PoC root (control, bin, runner, admin, broker, config, fake-workspace, evidence staging) |
| `C:\AION-PoC-Evidence\<runId>\` | VM-internal evidence staging· Administrators/SYSTEM only· agent/runner Deny |
| `C:\AION-PoC-Evidence-Transfer\` | Folder mount point τού dedicated evidence virtual disk μόνο κατά το export· Administrators/SYSTEM only· agent/runner Deny |
| `\\.\pipe\aion-poc-control` | Named pipe broker |
| `<HOST_EVIDENCE_ROOT>\AION-PoC-Evidence-<runId>.vhdx` | Host/admin-owned offline evidence disk image (VHDX/VMDK)· temporary attach only |
| `<HOST_EVIDENCE_ROOT>\AION-PoC-Evidence-<runId>\` | Host-side persistent evidence destination· admin-only· εκτός VM· agent/runner Deny |
| `C:\ProgramData\AION\` | **FORBIDDEN** |

Test local accounts: `AIONPoC-Broker`, `AIONPoC-Client`, `AIONPoC-Agent` (C1)· `AIONPoC-Runner` (C2 only).

## 4. EVIDENCE_TRANSFER_FROM_VM_TO_HOST (Correction A)

### 4.1 Αξιολόγηση επιλογών

| Option | Μηχανισμός | Πλεονεκτήματα | Μειονεκτήματα / κίνδυνοι | Απόφαση |
|---|---|---|---|---|
| 1 — Offline virtual disk export | Η VM γράφει evidence σε ξεχωριστό virtual disk (VHDX/VMDK)· hypervisor admin το αποσυνδέει· host admin το προσαρτά read-only· αντιγραφή/verify σε host destination | Καμία αμφίδρομη κοινή πρόσβαση· κανένα δίκτυο· hypervisor-level offline transfer· agent/runner δεν βλέπουν host filesystem | Απαιτεί hypervisor admin και υποστήριξη offline disk attach | **Προτεινόμενη default** |
| 2 — Hypervisor-controlled export | Εξαγωγή/export μέσω ειδικού hypervisor mechanism χωρίς bidirectional sharing | Admin-only· χωρίς agent/runner πρόσβαση στο host | Εξαρτάται από hypervisor· μπορεί να εξάγει ολόκληρο disk/snapshot και όχι μόνο evidence· χρειάζεται προσοχή σε credentials/OS disk | Εναλλακτική μόνο αν τεκμηριωθεί file-level ασφάλεια και εγκριθεί |
| 3 — Άλλος μηχανισμός | π.χ. network share, clipboard, RDP drive, USB passthrough | — | Παραβιάζει isolation boundaries (shared folders/clipboard/host drive/network) ή προσθέτει φυσικό μέσο εκτός hypervisor control | **Απορρίπτεται** για default |

### 4.2 Γιατί η επιλογή 1 δεν παραβιάζει τα boundaries
- Το dedicated virtual disk είναι προσωρινή hypervisor-managed block device, **όχι** shared folder, clipboard, host filesystem mount ή δίκτυο.
- Προσαρτάται μόνο από hypervisor admin, μόνο κατά το export· αποσυνδέεται μετά το flush/dismount.
- Το mount point `C:\AION-PoC-Evidence-Transfer\` έχει ACL Administrators/SYSTEM only· `AIONPoC-Agent`/`AIONPoC-Runner` Deny.
- Ο host admin κάνει offline read-only import· `AIONPoC-Agent`/`AIONPoC-Runner` δεν έχουν πρόσβαση στο host destination.
- Το δίκτυο προς production παραμένει απενεργοποιημένο/απομονωμένο· δεν χρησιμοποιείται network transfer.

### 4.3 Διάγραμμα ροής

```text
VM evidence freeze (stop producers/broker)
        │
        ▼
Hypervisor admin creates/attaches dedicated evidence virtual disk
        │
        ▼
VM admin mounts transfer path C:\AION-PoC-Evidence-Transfer\
(ACL: Administrators/SYSTEM only; Agent/Runner Deny)
        │
        ▼
VM admin copies evidence + computes/verifies SHA-256 on transfer disk
        │
        ▼
Flush + dismount in VM; hypervisor admin detaches disk from VM
        │
        ▼
Host admin attaches disk read-only offline; copies to
<HOST_EVIDENCE_ROOT>\AION-PoC-Evidence-<runId>\phase1\
        │
        ▼
Host admin verifies SHA-256 of every transferred file
        │
        ▼
Independent verification of phase1 evidence
        │
        ▼
ONLY AFTER preservation outside VM is verified:
VM snapshot restore / rollback (Phase 2 follows)
```

### 4.4 Βήματα και principals

| # | Βήμα | Principal που εκτελεί | Έλεγχος/απόδειξη |
|---:|---|---|---|
| 1 | Freeze evidence producers (stop broker/test writes) | Admin test harness | Δεν υπάρχουν νέες εγγραφές· timestamp/runId |
| 2 | Create/attach dedicated evidence disk στη VM | Hypervisor admin | Disk ID/path, attach timestamp |
| 3 | Mount transfer path & copy evidence από VM staging | VM admin | ACL transfer path· file count/size |
| 4 | SHA-256 verification on transfer disk (VM side) | VM admin | SHA256SUMS· fail → stop |
| 5 | Flush, dismount, detach disk από VM | VM admin + hypervisor admin | Dismount/detach evidence· VM δεν έχει πρόσβαση |
| 6 | Host read-only attach + copy σε host phase1 | Host admin | Host destination ACL· admin-only |
| 7 | Host SHA-256 verification | Host admin | Όλα τα transferred files· fail → stop |
| 8 | Independent verification phase1 | Independent reviewer (read-only) | Recomputed hashes/manifest/chain |
| 9 | Snapshot restore/rollback | Hypervisor admin | **Μόνο μετά** επιβεβαίωση βήματος 8 |

### 4.5 Fail-closed κανόνας
Αν οποιοδήποτε βήμα attach/copy/verify/independent verification αποτύχει:
- Δεν γίνεται snapshot restore ή cleanup που θα μπορούσε να καταστρέψει evidence.
- Το evidence χαρακτηρίζεται `INCOMPLETE`· διατηρείται κάθε προηγούμενο verified copy.
- Δεν δηλώνεται επιτυχές rollback· η διαδικασία σταματά μέχρι επίλυση/νέα έγκριση.
- Καταγράφεται το failure σε host-side evidence/report (αν είναι διαθέσιμο) και στο test run log.

## 5. CREDENTIAL_PROTECTION_AND_BROKER_LAUNCH_MODEL (Correction C)

### 5.1 DPAPI scope comparison

| Κριτήριο | `CurrentUser` | `LocalMachine` |
|---|---|---|
| Ποιος μπορεί να αποκρυπτογραφήσει | Ο ίδιος Windows user (ίδιο profile/master keys) που κρυπτογράφησε· απαιτεί πρόσβαση στο profile/token του | Οποιοσδήποτε local user/process μπορεί να καλέσει DPAPI LocalMachine αν έχει πρόσβαση στο blob· όχι από μόνο του principal restriction |
| Security context αποκρυπτογράφησης | Στο context του συγκεκριμένου user (broker/admin) | Στο context οποιουδήποτε local user |
| ACLs που προστατεύουν blob | Πρέπει να συνδυαστεί με ACL (admin-only / broker-only) | Πρέπει να συνδυαστεί με ACL + optional entropy· χωρίς αυτά ανεπαρκές |
| Αποφυγή plaintext | Decrypt μόνο in-memory SecureString· ποτέ file/argv/env/log | Ίδιο, αλλά μεγαλύτερος κύκλος decryptors |
| Account recreation / identity change | Νέος SID/profile → παλιά blob δεν decryptάρονται | Blob μπορεί να παραμείνει decryptable από άλλους local users |
| VM snapshot restore | Επαναφέρει παλιά profile/DPAPI keys και πιθανώς παλιά blobs· PoC credentials πρέπει να θεωρούνται revoked μετά restore | Παρόμοιο, αλλά μεγαλύτερη έκθεση |
| Secure destruction | Delete blob + reset/delete account/profile· destroy DPAPI master keys με profile removal | Delete blob/entropy + ACL· λιγότερο εγγυημένο |

**Απόφαση:** χρησιμοποιείται αποκλειστικά **DPAPI `CurrentUser`** + restricted ACLs. Το `LocalMachine` **δεν** χρησιμοποιείται και δεν θεωρείται από μόνο του restriction.

### 5.2 Credential files / principals

| Credential | Encryption | File / ACL | Decryptor | Χρήση |
|---|---|---|---|---|
| `admin-broker.cred` | DPAPI CurrentUser provisioning admin | `C:\ProgramData\AION-PoC\admin\cred\admin-broker.cred`· Administrators/SYSTEM Full· broker/client/agent/runner No access | Admin test harness | Batch-logon launch of broker |
| `admin-client.cred` | DPAPI CurrentUser provisioning admin | `...\admin\cred\admin-client.cred`· ίδιο ACL | Admin test harness | Launch `AIONPoC-Client` test process |
| `admin-agent.cred` | DPAPI CurrentUser provisioning admin | `...\admin\cred\admin-agent.cred`· ίδιο ACL | Admin test harness | Launch `AIONPoC-Agent` ACL test process |
| `broker-runner.cred` (C2) | DPAPI CurrentUser `AIONPoC-Broker` (created by one-time broker-context provisioning helper) | `C:\ProgramData\AION-PoC\broker\runner.cred`· Broker Read· Administrators/SYSTEM Full· client/agent/runner No access | Μόνο `AIONPoC-Broker` | Batch-logon launch of `AIONPoC-Runner` |

- Κανένα plaintext credential σε file, script, argv, environment, log ή evidence.
- Password generation τυχαία PoC-only· μεταδίδεται ως SecureString μέσω stdin/secure channel προς launcher.
- Admin **δεν** μπορεί να decryptάρει το `broker-runner.cred` (CurrentUser broker)· μπορεί να το διαγράψει/reset.

### 5.3 Broker launch model

| Ερώτημα | Απάντηση |
|---|---|
| Ποιος ξεκινά τον broker | Elevated admin test harness |
| Ποιος εκτελεί τον broker | `AIONPoC-Broker` dedicated local non-admin account |
| Πώς αποκτάται logon token | `aion-poc-process-launcher.ps1` καλεί `LogonUser(LOGON32_LOGON_BATCH)` με broker credential· `SeBatchLogonRight` στον broker· **interactive logon denied** |
| Πώς γίνεται credential handoff | Admin decrypts `admin-broker.cred` (CurrentUser admin) σε SecureString → stdin/secure channel → launcher· ποτέ argv/env/log |
| Πώς δημιουργείται process | `CreateProcessAsUser` με το batch token + Job Object· όχι `Start-Process -Credential`/`runas` |
| Πώς αποφεύγεται plaintext | SecureString/in-memory μόνο· launcher δεν κάνει log το password· process environment sanitized |
| Πώς διασφαλίζεται non-admin/SYSTEM | Ο broker τρέχει με token `AIONPoC-Broker` (όχι Administrators/SYSTEM)· startup verification πριν από κάθε IPC λειτουργία |
| Πώς επαληθεύεται SID/integrity | Ο broker ελέγχει `TokenUser` SID == expected broker SID, `TokenIntegrityLevel` == Medium (όχι High/System), όχι member Administrators/privileged groups· mismatch → fail-closed exit/audit startup error· test harness επιβεβαιώνει ανεξάρτητα |
| C2 runner launch | Broker decrypts `broker\runner.cred` (CurrentUser broker) → launcher με `LOGON32_LOGON_BATCH` + `CreateProcessAsUser` + Job Object· **ελάχιστα privileges:** αρχικά μόνο `SeIncreaseQuotaPrivilege` (συνήθως απαιτείται)· το `SeAssignPrimaryTokenPrivilege` χορηγείται μόνο αν η isolated δοκιμή αποδείξει ότι είναι αναγκαίο (π.χ. μη assignable token) και μετά από ρητή καταγραφή/έγκριση· κανένα admin group/SeDebug/SeImpersonate/SeTcb· όποιο right δεν χρειάζεται δεν χορηγείται και αφαιρείται στο cleanup |

**Windows profile loading (`LoadUserProfile` / `UnloadUserProfile`):**
- Το `CreateProcessAsUser` **δεν φορτώνει αυτόματα** το user profile του λογαριασμού που εκτελεί τη διεργασία. Χωρίς φορτωμένο profile, ο broker μπορεί να μη βλέπει σωστά το `HKEY_CURRENT_USER`/DPAPI CurrentUser keys του `AIONPoC-Broker`.
- Ο launcher, μετά το `LogonUser(LOGON32_LOGON_BATCH)` για τον broker και **πριν** από το `CreateProcessAsUser`, καλεί `LoadUserProfile` για το προφίλ του `AIONPoC-Broker` (με `PROFILEINFO`), δημιουργεί environment block από το profile (`CreateEnvironmentBlock`) και ξεκινά τον broker με αυτό το environment.
- Ο broker πριν από οποιαδήποτε αποκρυπτογράφηση `broker\runner.cred` ή έναρξη IPC server ελέγχει ότι το profile/HKCU είναι διαθέσιμο και ότι το DPAPI CurrentUser decrypt λειτουργεί· αν αποτύχει → **fail-closed**, σταματά χωρίς να ανοίξει pipe/εκτελέσει εργαλείο και καταγράφει startup failure.
- Ο launcher καλεί `UnloadUserProfile` για το profile του `AIONPoC-Broker` **μόνο αφού** τερματιστεί ο broker και όλα τα child processes/Job Objects και ακολουθηθεί η πλήρης σειρά του §5.4 `BROKER_PROFILE_UNLOAD_AND_RESOURCE_CLEANUP`.
- Απαιτείται isolated test με πραγματικό batch logon token και **χωρίς προϋπάρχον φορτωμένο profile**: επιβεβαιώνεται η απαίτηση profile loading, η επιτυχής DPAPI decrypt μετά `LoadUserProfile`, η αποτυχία/fail-closed χωρίς profile, και η ορθή `UnloadUserProfile`. Όλα `REQUIRES_C1_VALIDATION`.

**Συμβατότητα με `Start-Process -Credential` / `runas`:** **δεν χρησιμοποιούνται**· δεν θεωρούνται αυτομάτως συμβατά με interactive logon denied και πιθανώς απαιτούν interactive/desktop logon. Το batch-token launcher είναι ο επιλεγμένος μηχανισμός.

### 5.4 BROKER_PROFILE_UNLOAD_AND_RESOURCE_CLEANUP (Finding A)

Η απλή κλήση `UnloadUserProfile` **δεν** αποδεικνύει επιτυχημένο cleanup. Η παρακάτω σειρά είναι υποχρεωτική πριν από οποιοδήποτε cleanup/rollback ή δήλωση επιτυχίας:

1. **Σταμάτημα αποδοχής νέων IPC requests** από τον broker.
2. **Κλείσιμο του named pipe** και απόρριψη νέων αιτημάτων/συνδέσεων.
3. **Τερματισμός του broker** με ελεγχόμενο τρόπο.
4. **Τερματισμός όλων των child processes μέσω Job Object** (`TerminateJobObject`/κλείσιμο Job Object με `KILL_ON_JOB_CLOSE`).
5. **Ανεξάρτητη επιβεβαίωση** ότι δεν παραμένουν ενεργές σχετικές διεργασίες (broker, helper, runner, descendants)· όχι μόνο δήλωση του broker.
6. **Διαχείριση registry handles — ρητός διαχωρισμός `hProfile`:**
   - **`hProfile`:** το handle που επιστράφηκε από το `LoadUserProfile` **διατηρείται ανοιχτό και διαθέσιμο μέχρι την κλήση `UnloadUserProfile`**· **δεν κλείνει πρόωρα** και δεν συγχέεται με τα υπόλοιπα registry handles.
   - **Λοιπά registry handles προς `HKCU`/`HKEY_USERS`:** κλείνουν πριν από το unload όλα τα υπόλοιπα ανοιχτά handles που σχετίζονται με το profile/`HKEY_CURRENT_USER` και θα εμπόδιζαν το unload — **εκτός** από το `hProfile` που χρειάζεται για την αποφόρτωση.
7. **Απελευθέρωση DPAPI-related resources και in-memory credential objects** (SecureString dispose/zeroing όπου εφικτό· καμία διαρροή σε log/evidence).
8. **Κλήση `DestroyEnvironmentBlock`** για το environment block που δημιουργήθηκε με `CreateEnvironmentBlock`· έλεγχος αποτελέσματος.
9. **Κλείσιμο process/thread/token handles** που δεν χρειάζονται πλέον (συμπεριλαμβανομένων των Job/process handles μετά την επιβεβαίωση τερματισμού), χωρίς να κλείσει το `hProfile`.
10. **Κλήση `UnloadUserProfile(hToken, hProfile)`** με το σωστό user token και το **διατηρημένο `hProfile`** που επέστρεψε το `LoadUserProfile`.
11. **Έλεγχος του αποτελέσματος — ρητός κανόνας ιδιοκτησίας του `hProfile`:**
    - **Αν επιστρέψει `TRUE`:** καταγράφεται `PROFILE_UNLOAD_SUCCEEDED`· **το `UnloadUserProfile` έχει κλείσει το `hProfile`**· **δεν καλείται δεύτερο `CloseHandle`/οποιαδήποτε άλλη χειροκίνητη απελευθέρωση του `hProfile`**.
    - **Αν επιστρέψει `FALSE`:** καλείται **αμέσως** `GetLastError`, καταγράφεται ο κωδικός και το state `PROFILE_UNLOAD_FAILED`/`CLEANUP_INCOMPLETE`· **δεν** γίνεται αυθαίρετο κλείσιμο/χειρισμός του `hProfile` πέρα από όσα προβλέπει το API contract· δεν καταγράφεται επιτυχία.
12. **Τελικός έλεγχος** ότι δεν παραμένουν ενεργά resources ή διεργασίες που χρησιμοποιούν/εμποδίζουν το profile cleanup (π.χ. ανοιχτά handles/processes που κρατούν το profile) και ότι το πραγματικό αποτέλεσμα (`PROFILE_UNLOAD_SUCCEEDED` ή `PROFILE_UNLOAD_FAILED`) και —σε αποτυχία— το `LastError` έχουν καταγραφεί.

#### 5.4.0 Ρητή διάκριση handle semantics (R6)
| Handle/resource | Πότε κλείνει/απελευθερώνεται | Κανόνας |
|---|---|---|
| `hProfile` (από `LoadUserProfile`) | **Κατά την επιτυχή κλήση `UnloadUserProfile`** — το API κλείνει το handle | **Παραμένει ανοιχτό μέχρι το `UnloadUserProfile`**· ποτέ δεν κλείνει στο βήμα 6/πριν το unload· **μετά από επιτυχές unload δεν καλείται δεύτερο `CloseHandle`**· σε `FALSE`, άμεσο `GetLastError` και κανένας αυθαίρετος χειρισμός πέρα από το API |
| Λοιπά registry handles προς `HKCU`/`HKEY_USERS` | Πριν από το `UnloadUserProfile` (βήμα 6) | Κλείνουν όλα τα υπόλοιπα handles που εμποδίζουν το unload· εξαίρεση το `hProfile` |
| Environment block | Πριν το unload (βήμα 8) | `DestroyEnvironmentBlock` με έλεγχο αποτελέσματος |
| Process/thread/token/Job handles | Πριν/μετά το unload κατά περίπτωση (βήματα 4–9) | Κλείνουν μόνο αφού επιβεβαιωθεί τερματισμός· **ποτέ χειροκίνητο κλείσιμο του `hProfile`** |

#### 5.4.1 Διακριτές καταστάσεις (χωρίς γενικό `CLEANUP_SUCCESS`)
Κάθε στάδιο καταγράφεται ξεχωριστά με timestamp/result/error code/process identity όπου ισχύει:

- `PROFILE_LOADED`
- `BROKER_RUNNING`
- `CHILDREN_TERMINATED`
- `RESOURCE_HANDLES_RELEASED`
- `ENVIRONMENT_BLOCK_DESTROYED`
- `PROFILE_UNLOAD_SUCCEEDED`
- `PROFILE_UNLOAD_FAILED`
- `CLEANUP_INCOMPLETE`

Δεν χρησιμοποιείται γενικό `CLEANUP_SUCCESS`· η τελική επιτυχία απαιτεί όλα τα απαιτούμενα επιμέρους states με αποδείξεις.

#### 5.4.2 Fail-closed συμπεριφορά
Αν αποτύχει το `UnloadUserProfile` ή οποιοδήποτε βήμα cleanup (π.χ. `DestroyEnvironmentBlock`, απελευθέρωση handles, επιβεβαίωση τερματισμού):
- Το cleanup χαρακτηρίζεται `CLEANUP_INCOMPLETE`/`INCOMPLETE`.
- **Δεν** καταγράφεται επιτυχές profile unload.
- **Δεν** χαρακτηρίζεται επιτυχές το C1/C2 rollback.
- Διατηρούνται τα διαθέσιμα diagnostic στοιχεία.
- Καταγράφονται error code, operation, timestamp και process identity.
- **Δεν** επιχειρείται σιωπηλή επανάληψη που θα μπορούσε να αποκρύψει το αρχικό σφάλμα.
- Η διαδικασία σταματά και απαιτείται αξιολόγηση από administrator.

#### 5.4.3 Acceptance tests — `REQUIRES_C1_VALIDATION`
- Επιτυχημένο `LoadUserProfile` και `UnloadUserProfile`.
- Επιβεβαίωση ότι το `hProfile` παραμένει ανοιχτό μέχρι το `UnloadUserProfile`.
- Επιτυχές unload (`TRUE`): καταγράφεται `PROFILE_UNLOAD_SUCCEEDED`· επιβεβαιώνεται ότι **δεν επιχειρείται δεύτερο `CloseHandle`** στο `hProfile` μετά την επιτυχία (και δεν προκύπτει double-close/χειρισμός ήδη κλειστού handle).
- Αποτυχία unload (`FALSE`): καταγράφεται αμέσως `GetLastError` και `PROFILE_UNLOAD_FAILED`/`CLEANUP_INCOMPLETE`· επιβεβαιώνεται ότι δεν γίνεται αυθαίρετος χειρισμός του `hProfile` πέρα από το API.
- `UnloadUserProfile` με ανοιχτό **άλλο** registry handle προς `HKCU`/`HKEY_USERS` (αναμένεται αποτυχία/fail-closed και διάγνωση).
- Fault injection: πρόωρο κλείσιμο/αντικατάσταση του `hProfile` πριν το unload → αποτυχία/fail-closed και διάγνωση.
- `UnloadUserProfile` μετά από κανονικό broker shutdown.
- `UnloadUserProfile` μετά από child process termination μέσω Job Object.
- Αποτυχία `DestroyEnvironmentBlock`.
- Αποτυχία `UnloadUserProfile` (fault injection) με καταγραφή πραγματικού `BOOL`/`LastError` και χωρίς ψευδή επιτυχία.
- Broker crash και Job Object termination (kill-on-close) και έλεγχος residual processes/handles.
- Επαλήθευση ότι δεν παραμένει process που χρησιμοποιεί το profile.
- Fail-closed συμπεριφορά σε κάθε αποτυχία· καταγραφή states/error code/operation/timestamp/process identity.
Όλα περιγράφονται εδώ και **δεν εκτελούνται στο R6**.

### 5.5 Credential lifecycle

1. **Provisioning:** admin δημιουργεί accounts με τυχαία passwords in-memory· encrypt με DPAPI CurrentUser· γράφει μόνο encrypted blobs με restricted ACL.
2. **Encryption/Storage:** CurrentUser only· ACLs όπως §5.2· κανένα plaintext/backup/evidence.
3. **Profile load:** `LoadUserProfile` για τον broker από τον launcher πριν το `CreateProcessAsUser`/πριν ο broker κάνει DPAPI decrypt· `UnloadUserProfile` μετά τον τερματισμό broker+children.
4. **Decryption:** μόνο στο context του προβλεπόμενου principal (admin harness ή broker με φορτωμένο profile)· in-memory SecureString· fail-closed αν αποτύχει.
5. **Runtime use:** περνά μόνο στον launcher μέσω stdin/secure channel· cleared/disposed μετά το logon.
6. **Rotation (PoC):** αν χρειαστεί, admin δημιουργεί νέο password, ενημερώνει account, αντικαθιστά blob, διαγράφει παλιό· νέο `runId`/audit record.
7. **Revocation:** disable/delete PoC account· delete associated blobs· unload profile· kill processes/tasks.
8. **Secure cleanup:** delete credential files, reset/delete accounts, delete `admin\cred`/`broker` dirs, VM restore/cleanup· επιβεβαίωση απουσίας.
9. **Snapshot restore:** επειδή το snapshot είναι pre-PoC, τα νέα accounts/blobs/profile δεν υπάρχουν μετά restore· κάθε evidence με credentials απαγορεύεται· αν snapshot περιέχει credentials, θεωρούνται revoked και απαιτείται rotation/re-provisioning.

### 5.6 Acceptance criteria / `REQUIRES_C1_VALIDATION`
- Καμία plaintext credential αποθήκευση/command line/log/evidence.
- Καμία χρήση production secret.
- Κανένα Administrator/SYSTEM token στον broker.
- SID/integrity verification πριν από IPC· mismatch → fail-closed.
- **DPAPI profile test:** πραγματικό batch logon token χωρίς προϋπάρχον profile → επιβεβαίωση ανάγκης `LoadUserProfile` → επιτυχής decrypt μετά load → fail-closed χωρίς profile → πλήρες `BROKER_PROFILE_UNLOAD_AND_RESOURCE_CLEANUP` με επιβεβαιωμένο `UnloadUserProfile`.
- **Profile unload/resource cleanup tests:** όλα τα tests του §5.4.3 (`REQUIRES_C1_VALIDATION`).
- **Ελάχιστα privileges:** default μόνο `SeIncreaseQuotaPrivilege` αν απαιτείται· `SeAssignPrimaryTokenPrivilege` μόνο αν αποδειχθεί αναγκαίο· κανένα περιττό right.
- Batch logon launcher, DPAPI CurrentUser decrypt boundaries, pipe DACL, ACLs, Job Object, network restriction: **`REQUIRES_C1_VALIDATION`** (δεν παρουσιάζονται ως VERIFIED πριν από εκτέλεση σε isolated VM).

## 6. Two-phase evidence finalization & manifests (Correction B)

### 6.1 Phase 1 — Pre-rollback evidence
1. Freeze όλων των PoC evidence producers.
2. Export C1/C2 artifacts σε `C:\AION-PoC-Evidence\<runId>\` (VM staging· χωρίς credentials/secrets).
3. Δημιουργία `pre-rollback-manifest.json` (phase1 payload).
4. Υπολογισμός SHA-256 κάθε αρχείου.
5. Επαλήθευση προσωρινού manifest εντός VM.
6. Offline transfer (§4) → host destination.
7. Επαλήθευση μεταφοράς/περιεχομένου στο host· independent verification phase1.

### 6.2 Phase 2 — Post-rollback evidence collection & second transfer cycle

Η Phase 2 **δεν βασίζεται σε δήλωση** ότι το VM καθάρισε επιτυχώς. Τα δεδομένα παράγονται/συλλέγονται μέσα στο restored/cleaned VM από ανεξάρτητο verifier, μεταφέρονται με **δεύτερο offline evidence virtual disk** και επαληθεύονται στο host.

```text
Rollback/restore σε clean baseline (hypervisor admin)
        │
        ├─────────────────────────────────────────────┐
        ▼                                             ▼
Hypervisor management interface/API        Boot restored VM + attach phase2 VHDX
→ hypervisor-snapshot-attestation.json     (admin/SYSTEM only· agent/runner Deny)
  (written to host phase2 destination)            │
                                                  ▼
                                    Independent guest verifier absence checks
                                    (guest OS only· ΔΕΝ πιστοποιεί hypervisor)
                                                  │
                                                  ▼
                                    guest-absence-verification.json στο phase2 VHD
                                                  │
                                                  ▼
                                    Flush/dismount· detach· host read-only import
                                                  │
                                                  ▼
                                    Host phase2: hypervisor attestation + guest
                                    verification + rollback-result.json
                                                  │
                                                  ▼
                                    Independent reviewer correlation
                                    → independent-rollback-verification.json
                                    (VERIFIED / FAILED / INCOMPLETE)
                                                  │
                                                  ▼
                                    final-evidence-manifest.json + SHA256SUMS
                                    (phase1 + όλα τα phase2 files)
                                                  │
                                                  ▼
                                    Independent verification final coverage/archive
```

#### 6.2.1 Evidence domain A — Guest OS Absence Verification
- **Independent guest verifier:** ξεχωριστός admin/verifier principal (ή ανθρώπινος reviewer) — **όχι** ο broker, **όχι** το test harness που έτρεξε το PoC. Εκτελεί `aion-poc-absence-verify.ps1` μέσα στο restored VM.
- Ελέγχει πραγματικά guest OS artifacts:
  - PoC accounts (`AIONPoC-Broker`, `AIONPoC-Client`, `AIONPoC-Agent`, `AIONPoC-Runner`) και σχετικά groups/SIDs,
  - PoC processes και child processes,
  - broker, runner και helper processes,
  - named pipes (`\\.\pipe\aion-poc-control`),
  - PoC directories/files (`C:\ProgramData\AION-PoC\`, VM evidence staging),
  - credential blobs,
  - scheduled tasks,
  - services,
  - firewall rules,
  - PoC-related registry artifacts (π.χ. services/run keys/rights/accounts που σχετίζονται με PoC),
  - τυχόν υπολειπόμενα Job Objects ή σχετικές διεργασίες,
  - αποκλίσεις από το αναμενόμενο baseline.
- Παράγει **`guest-absence-verification.json`** με: VM guest identity όπως παρατηρείται από το λειτουργικό, verifier identity, timestamp, αναλυτικά αποτελέσματα ανά έλεγχο, evidence references, SHA-256 των σχετικών artifacts, failures/exceptions.
- **Ο guest verifier δεν πιστοποιεί την ταυτότητα του hypervisor checkpoint ή την επιτυχία hypervisor restore operation.** Καταγράφει μόνο ό,τι παρατηρεί το guest OS.

#### 6.2.2 Evidence domain B — Hypervisor Snapshot Attestation
- Ο **hypervisor administrator ή εξουσιοδοτημένο hypervisor management process** παράγει **`hypervisor-snapshot-attestation.json`** από το αντίστοιχο hypervisor management interface/API ή επίσημο management output — **όχι** δήλωση από το guest OS.
- Περιλαμβάνει:
  - hypervisor type/version,
  - VM identifier,
  - VM configuration identifier όπου υποστηρίζεται,
  - baseline checkpoint/snapshot identifier,
  - checkpoint name,
  - restore operation identifier,
  - restore start/end timestamps,
  - operation result,
  - τυχόν warnings/errors,
  - κατάσταση VM μετά το restore,
  - ταυτότητα administrator/service principal που εκτέλεσε την operation.
- Αν κάποιο πεδίο δεν εκτίθεται από τον hypervisor, καταγράφεται **`NOT_AVAILABLE`** — όχι εκτίμηση/συμπλήρωση.

#### 6.2.3 Independent correlation
- Ο **independent reviewer** συγκρίνει:
  1. `guest-absence-verification.json`,
  2. `hypervisor-snapshot-attestation.json`,
  3. το αρχικό baseline record,
  4. `rollback-result.json`,
  5. τα αντίστοιχα SHA-256 και evidence manifests.
- Έλεγχοι συσχέτισης: ίδιο runId, αναμενόμενο VM ID, αναμενόμενο baseline snapshot ID, συμφωνία restore operation, συμφωνία χρονικής ακολουθίας, επιτυχή guest absence checks, απουσία ανεπίλυτων αποκλίσεων.
- Παράγει **`independent-rollback-verification.json`** με τελική κατάσταση **`VERIFIED` / `FAILED` / `INCOMPLETE`**. `VERIFIED` επιτρέπεται **μόνο** όταν και οι δύο πηγές αποδείξεων είναι διαθέσιμες και συμφωνούν.

#### 6.2.4 Fail-closed rules
| Condition | Result |
|---|---|
| Missing hypervisor attestation | `INCOMPLETE` |
| Missing guest verification | `INCOMPLETE` |
| Snapshot ID mismatch | `FAILED` |
| VM ID mismatch | `FAILED` |
| Restore operation failure | `FAILED` |
| Inconsistent timestamps ή runId | `INCOMPLETE` μέχρι διερεύνηση |
| Hash mismatch | `FAILED` |
| Unavailable hypervisor evidence | Δεν επιτρέπεται επιτυχής rollback claim |

**Καμία guest-side δήλωση δεν υποκαθιστά hypervisor-side evidence.**

#### 6.2.5 Βήματα Phase 2
1. Εκτέλεση εγκεκριμένου rollback (snapshot restore/cleanup) από hypervisor admin.
2. Hypervisor admin/management process καταγράφει **`phase2/hypervisor-snapshot-attestation.json`** από το management interface/API στο host phase2 destination (χωρίς να το πιστοποιεί το guest).
3. Hypervisor admin εκκινεί το restored VM και προσαρτά **δεύτερο dedicated phase-2 evidence virtual disk** `<HOST_EVIDENCE_ROOT>\AION-PoC-Evidence-<runId>-phase2.vhdx` (ή VMDK) με temporary drive/mount· ACL Administrators/SYSTEM only· agent/runner Deny· καμία shared folder/network.
4. Independent guest verifier εκτελεί τα absence checks της §6.2.1 στο restored VM και γράφει **`phase2/guest-absence-verification.json`** στο phase-2 VHD (μαζί με SHA-256 των artifact references).
5. Επαλήθευση SHA-256 στο phase-2 VHD· flush/dismount· hypervisor admin detach από VM.
6. Host admin κάνει read-only offline attach/copy του phase-2 VHD → `<HOST_EVIDENCE_ROOT>\AION-PoC-Evidence-<runId>\phase2\`· verify SHA-256.
7. Host admin/independent verifier δημιουργεί **`phase2/rollback-result.json`** που αναφέρει το hypervisor attestation και το guest absence verification (operation/snapshot/timestamps/cleanup result/αποκλίσεις) — δεν υποκαθιστά κανένα από τα δύο evidence domains.
8. Independent reviewer εκτελεί τη συσχέτιση της §6.2.3 και γράφει **`phase2/independent-rollback-verification.json`** με `VERIFIED`/`FAILED`/`INCOMPLETE`.
9. Host δημιουργεί/ενημερώνει **`final-evidence-manifest.json`** και **`SHA256SUMS`** που καλύπτουν **όλα** τα phase1+phase2 payload files (συμπεριλαμβανομένων και των τεσσάρων phase2 files: `guest-absence-verification.json`, `hypervisor-snapshot-attestation.json`, `rollback-result.json`, `independent-rollback-verification.json`)· επαναϋπολογισμός SHA-256 όλων.
10. Τελική επαλήθευση από ανεξάρτητο reviewer (hash/coverage/chain/checkpoint/final manifest/verdict)· host archive/copy verification· επιβεβαίωση ότι host-side evidence παραμένει διαθέσιμο/επαληθεύσιμο.
11. Αν η συλλογή/μεταφορά/attestation/συσχέτιση/επαλήθευση Phase 2 αποτύχει ή δεν καταλήξει `VERIFIED`: `INCOMPLETE`/`FAILED`, διατήρηση phase1 verified copy, κανένα επιτυχές rollback claim, stop.

### 6.3 Host evidence layout

```text
<HOST_EVIDENCE_ROOT>\
├─ AION-PoC-Evidence-<runId>.vhdx            # phase1 transfer disk
├─ AION-PoC-Evidence-<runId>-phase2.vhdx     # phase2 transfer disk
└─ AION-PoC-Evidence-<runId>\
   ├─ phase1\
   │  ├─ pre-rollback-manifest.json
   │  ├─ SHA256SUMS
   │  └─ ...phase1 payload files...
   └─ phase2\
      ├─ guest-absence-verification.json
      ├─ hypervisor-snapshot-attestation.json
      ├─ rollback-result.json
      ├─ independent-rollback-verification.json
      ├─ final-evidence-manifest.json
      └─ SHA256SUMS
```

### 6.4 Manifest requirements & rules
- Διαχωρισμός: `pre-rollback-manifest.json`, `final-evidence-manifest.json`, `SHA256SUMS`.
- Το `final-evidence-manifest.json` περιλαμβάνει τουλάχιστον: runId, project/repository, source commit SHA, VM identifier, VM snapshot identifier, OS version/build, evidence creation timestamps, artifact paths, artifact sizes, SHA-256 hashes, test run identifiers, pre-rollback status, rollback-result reference, final verification status· **και τα τέσσερα phase2 files** (`guest-absence-verification.json`, `hypervisor-snapshot-attestation.json`, `rollback-result.json`, `independent-rollback-verification.json`) με τα SHA-256 τους.
- **Κανένα evidence package δεν χαρακτηρίζεται FINAL ή VERIFIED πριν ολοκληρωθεί η Phase 2.**
- **Αν η Phase 2 αποτύχει:** το evidence χαρακτηρίζεται `INCOMPLETE`· δεν διαγράφεται προηγούμενο verified copy· δεν δηλώνεται επιτυχές rollback· η διαδικασία σταματά μέχρι επίλυση.
- **Προστασία τελικού manifest:** SHA-256 δεν είναι απόδειξη αμεταβλητότητας. Το host destination είναι admin-only/not writable από agent/runner· ο independent verifier επαναϋπολογίζει hashes/καλύψεις· διατηρείται read-only/offline copy για reviewer· μελλοντικό external/WORM anchoring εκτός C1/C2 scope· αν παραβιαστεί ο host admin, το lokal manifest μπορεί να ξαναγραφτεί (ρητός περιορισμός).

## 7. Independent C1/C2 lifecycle (Correction D)

### 7.1 C1 lifecycle
1. Νέα isolated VM.
2. Snapshot `C1-BASELINE`.
3. VM-only baseline.
4. C1 provisioning.
5. C1 tests.
6. C1 evidence export/transfer/phase1 verification.
7. C1 rollback (restore `C1-BASELINE`).
8. C1 Phase 2 second collection cycle: hypervisor snapshot attestation + guest absence verification σε restored VM → phase2 VHD transfer → host phase2 copy → independent correlation/verdict → final manifest/`SHA256SUMS` → independent verification.
9. Αποθήκευση C1 evidence εκτός VM (host destination/archive)· phase1+phase2 verified μόνο με `VERIFIED` από independent correlation.

### 7.2 C2 lifecycle
1. Νέα isolated VM **ή** επαναφορά σε καθαρό, επαληθευμένο pre-C1 snapshot.
2. Snapshot `C2-BASELINE`.
3. Νέο VM-only baseline.
4. Επανάληψη απαραίτητου C1 provisioning από versioned, reviewed artifacts (ίδιο commit).
5. Δημιουργία `AIONPoC-Runner`.
6. C2 provisioning και tests.
7. C2 evidence export/transfer/phase1 verification.
8. C2 rollback (restore `C2-BASELINE`).
9. C2 Phase 2 second collection cycle: hypervisor snapshot attestation + guest absence verification → phase2 VHD transfer → host phase2 copy → independent correlation/verdict → final manifest/`SHA256SUMS` → independent verification (VERIFIED only).

### 7.3 Rules / approval gates
- Το C2 δεν εξαρτάται από μη επαληθευμένη κατάσταση του C1· δεν χρησιμοποιεί credentials του C1· δεν μεταβάλλει/διαγράφει C1 evidence.
- Κάθε run έχει δικό του `runId`, δικό του VM baseline/snapshot ID, δικό του evidence package/manifest.
- Επαναχρησιμοποίηση scripts/config μόνο από συγκεκριμένο reviewed commit.
- Το C2 δεν ξεκινά αυτόματα επειδή ολοκληρώθηκε το C1.
- Ξεχωριστές εγκρίσεις: C1 approval → C1 execution/review → C2 approval → C2 execution/review → C3 approval (δεν εγκρίνεται ακόμη).

### 7.4 Lifecycle table (values assigned at execution approval time)

| Stage | VM ID | Snapshot ID | Run ID | Host evidence destination | Start condition |
|---|---|---|---|---|---|
| C1 | `<C1-VM-ID>` (new isolated VM) | `C1-BASELINE` | `C1-<YYYYMMDD>-<seq>` | `<HOST_EVIDENCE_ROOT>\AION-PoC-Evidence-C1-<YYYYMMDD>-<seq>\` | Ξεχωριστή C1 approval |
| C2 | `<C2-VM-ID>` (new VM ή clean pre-C1 snapshot) | `C2-BASELINE` | `C2-<YYYYMMDD>-<seq>` | `<HOST_EVIDENCE_ROOT>\AION-PoC-Evidence-C2-<YYYYMMDD>-<seq>\` | Ξεχωριστή C2 approval + C1 review |

## 8. C1/C2 PoC scope details (retained)

### 8.1 C1 files/accounts/ACLs
- Root `C:\ProgramData\AION-PoC\`· `control\` inheritance disabled· Administrators/SYSTEM Full· Broker scoped rights· Agent/Runner Deny.
- Files: `bin\aion-poc-broker.mjs`, `bin\aion-poc-process-launcher.ps1`, `bin\aion-poc-audit-verify.mjs`, `bin\aion-poc-export-evidence.ps1`, `bin\aion-poc-provision.ps1`, `bin\aion-poc-cleanup.ps1`, `config\poc-config.json`, `admin\cred\admin-*.cred`, `control\registry\*`, `control\policy\*`, `control\audit\{audit.jsonl,head.json,journal\open-requests.json,anchors\checkpoint.json}`, `control\approvals\{requests,decisions}\`, `control\admin\{update-log.jsonl,state.json}`, `fake-workspace\`, `evidence\c1\`.
- Accounts C1: `AIONPoC-Broker`, `AIONPoC-Client`, `AIONPoC-Agent` (non-admin, no privileged groups, interactive logon denied, `SeBatchLogonRight` only).
- Broker: identity/launch/pipe/IPC per §5 and §8.2.
- Baseline μόνο VM-local (VM OS/snapshot/accounts/tasks/services/firewall/PoC paths)· καμία live OpenClaw.

### 8.2 Pipe/IPC (retained R1 C)
- Pipe `\\.\pipe\aion-poc-control` DACL: SYSTEM (`S-1-5-18`) Full· Administrators (`S-1-5-32-544`) Full· `AIONPoC-Broker` resolved SID Full· `AIONPoC-Client` resolved SID Read/Write· `AIONPoC-Agent`/`AIONPoC-Runner` Deny· Everyone/Authenticated Users/Users no allow/deny.
- Γνώση pipe name ≠ πρόσβαση· authn (OS token/SID) ≠ authz (allowlist + operation permission)· μη εξουσιοδοτημένος client → reject + audit.
- Max request 16 KiB· strict envelope `{version, requestId, toolId, input, approvalId?}`· toolId exact allowlist· input depth ≤8/props ≤32/schema· read timeout 2s· 1 request/connection· processing ≤30s PoC· rate limit 10 req/min per client SID· audit κάθε received/failed/denied/interrupted request.

### 8.3 Audit / `LOCALLY_PROTECTED_CHECKPOINT`
- `control\audit\anchors\checkpoint.json` = `LOCALLY_PROTECTED_CHECKPOINT`· ACL Administrators/SYSTEM Full· Broker Read only· Client/Agent/Runner No access.
- Admin verifier checks chain/head/checkpoint/request coverage· admin updates checkpoint with update-log.
- Δεν είναι external/immutable· host/admin compromise μπορεί να ξαναγράψει audit+checkpoint.
- Ρητός διαχωρισμός: hash-chain integrity / local checkpoint protection / independent evidence verification / external/WORM (not implemented).
- Interrupted executions: `execution_started` + journal before spawn· restart → `execution_interrupted`· verifier requires initial+final event per requestId.

### 8.4 C2 scope/tests (retained, separate approval)
- `AIONPoC-Runner` non-admin· ACLs read/execute runner scripts, read-only allowed data· Deny control/bin/evidence/fake-workspace/denied/canaries.
- Helper/Job Object: `aion-poc-runner-helper.ps1`· parent→child→grandchild· `parentTerminationVerified` vs `processTreeTerminationVerified` distinct· broker crash kill-on-close + journal interruption audit.
- Filesystem negative/positive tests· audit isolation test· network isolation stop gate (if local-account cannot enforce reliable outbound block, no network isolation claim; AppContainer/VM alternative required before C3).
- Evidence export/transfer/phase1/rollback/phase2 per §4–§6 with C2 `runId`.

## 9. C3 prerequisites (not approved)
1. Truly isolated OpenClaw: νέο profile/state dir/workspace/loopback port/temp credentials· no Telegram/prod sessions/shared secrets.
2. `/tools/invoke`: prove only protected policy/adapter invocation· deny danger/unauthorized tools· evaluate disabling/restricting endpoint.
3. Control UI: `controlUi.allowInsecureAuth=false` in isolated profile + insecure access rejected.
4. Audit: C1/C2 evidence chain/`LOCALLY_PROTECTED_CHECKPOINT`/independent verification/failed/interrupted coverage before adapter.

## 10. Approval checklist / final status
- **C1:** ξεχωριστή έγκριση για isolated VM, `C:\ProgramData\AION-PoC\`, evidence paths/disk, 3 accounts, ACLs, DPAPI CurrentUser credentials, batch-logon launcher, broker/pipe/IPC tests, phase1/transfer/rollback/phase2 verification.
- **C2:** ξεχωριστή έγκριση μετά από C1 independent review· new VM/C2-BASELINE snapshot· repeat approved C1 provisioning· runner/helper· minimal broker rights (default μόνο `SeIncreaseQuotaPrivilege` αν χρειάζεται· `SeAssignPrimaryTokenPrivilege` μόνο αν αποδειχθεί αναγκαίο)· network stop gate· C2 evidence cycles.
- **C3/Integration/Activation:** NOT APPROVED.
- **Ρητά απαγορευμένα:** οποιαδήποτε εκτέλεση C1/C2, provisioning, VM/OS/account/ACL/firewall/service/task/registry αλλαγή, OpenClaw/Gateway/Telegram/hooks/plugins/dispatcher/test/live `.openclaw`/production αλλαγή.

**Τελική θέση:** `C1/C2 PLAN R6 — DOCUMENTATION ONLY` · **καμία ενέργεια δεν έχει εκτελεστεί** · C1 NOT APPROVED · C2 NOT APPROVED · C3 NOT APPROVED · Integration NOT APPROVED · Activation NOT APPROVED.
