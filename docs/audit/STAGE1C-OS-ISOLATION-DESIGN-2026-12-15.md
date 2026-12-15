# Stage 1C — OS Isolation Design (F7 / F4)

**Ημερομηνία:** 2026-12-15  
**Status:** Design & feasibility only. Καμία δημιουργία χρήστη, αλλαγή ACL, firewall rule, service, scheduled task ή άλλη αλλαγή OS.  
**Σχετιζόμενα:** [`P1-F7-OS-READ-ONLY-FEASIBILITY-2026-12-15.md`](P1-F7-OS-READ-ONLY-FEASIBILITY-2026-12-15.md), [`STAGE1C-PROTECTED-EXECUTION-ARCHITECTURE-2026-12-15.md`](STAGE1C-PROTECTED-EXECUTION-ARCHITECTURE-2026-12-15.md)

## 1. Σκοπός

Να μην εκτελούνται τα εργαλεία με τα δικαιώματα του χρήστη του Jarvis. Ο runner πρέπει να είναι μια **χαμηλών δικαιωμάτων ταυτότητα** με πραγματικούς περιορισμούς:

- read-only πρόσβαση μόνο στα δεδομένα που χρειάζονται τα 4 εγκεκριμένα εργαλεία,
- καμία εγγραφή σε workspace/control/audit/scripts,
- καμία πρόσβαση σε `.openclaw` credentials, sessions, memory και άλλα projects,
- κανένα outbound network όπου δεν απαιτείται,
- πλήρης έλεγχος/τερματισμός του process tree από OS-level primitive,
- παραγωγή output/exit code που συλλέγεται από τον protected broker και γράφεται σε protected audit.

## 2. Προτεινόμενη αρχιτεκτονική

### 2.1 Runner identity

Προτεινόμενο όνομα (design only): `AIONToolRunner` — dedicated local Windows account.

Απαιτήσεις:
- Όχι μέλος σε Administrators, Backup Operators, Power Users ή άλλες privileged ομάδες.
- Deny interactive logon· μόνο η απαιτούμενη service/batch logon.
- Δεν έχει πρόσβαση στο profile του χρήστη του Jarvis ούτε σε `<openclaw-home>`.
- Δεν μπορεί να τροποποιήσει scripts/registry/audit/control plane.
- Δεν μπορεί να αλλάξει ACLs/ownership.

### 2.2 Filesystem / ACL model (προς επαλήθευση)

| Path | Runner access | Σημείωση |
|---|---|---|
| `C:\ProgramData\AION\control\` | **No access / Deny** | control plane/audit/approvals |
| `C:\ProgramData\AION\runner\scripts\` (ή αντίστοιχο admin-owned) | Read & Execute | μόνο τα 4 approved scripts + helpers |
| Approved data roots (π.χ. συγκεκριμένα `aion/` paths) | Read-only | ελάχιστο απαραίτητο· κανένα `.openclaw` secret |
| Workspace scripts/docs/state | Read-only ή No access | deny write/delete/change-permissions |
| `<openclaw-home>\` | **No access / Deny** | credentials, sessions, memory, hooks, plugins |
| `<local-user>\AppData\...` | No access | browser/profile/secrets |
| Temp/scratch | No write (προτιμότερο) ή dedicated isolated scratch με quota | μόνο αν αποδειχθεί ότι ένα εργαλείο το χρειάζεται |
| Network shares | No access | εκτός αν τεκμηριωθεί ανάγκη |

Απαιτείται:
- inheritance disabled/ρητά deny entries,
- effective ACL verification,
- negative tests ότι ο runner δεν μπορεί να γράψει/διαβάσει canary paths,
- τα 4 scripts να μην μπορούν να τροποποιηθούν από τον agent ούτε από τον runner.

### 2.3 Process creation / broker

Το Node `child_process` δεν προσφέρει native `CreateProcessAsUser` / περιορισμένο token / AppContainer. Απαιτείται **protected broker/helper** (service ή native helper) που:

1. τρέχει ως SYSTEM/dedicated service account (protected — βλ. control plane design),
2. δημιουργεί process με την ταυτότητα `AIONToolRunner` ή restricted token/AppContainer,
3. δημιουργεί **Windows Job Object** με:
   - `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`,
   - active process limit / memory/CPU limits όπου εφικτό,
   - ανάθεση του runner process στο job πριν την εκτέλεση (και των descendants),
4. δίνει stdin JSON και συλλέγει stdout/stderr/exit code/digest,
5. επιστρέφει αποτέλεσμα στον dispatcher/service,
6. γράφει audit μέσω protected sink.

Εναλλακτικές:
- **AppContainer / restricted token** με native helper: ισχυρότερο isolation, μεγαλύτερη πολυπλοκότητα.
- **Dedicated VM/container runner**: ισχυρό isolation αλλά βαρύτερο operationally.

### 2.4 Network isolation

- Για τα 4 read-only local εργαλεία, ο runner δεν πρέπει να έχει outbound network.
- Προτεινόμενα controls (προς έγκριση/υλοποίηση): Windows Firewall outbound block για το runner account ή network-isolated AppContainer/job· DNS/proxy credentials όχι προσβάσιμα.
- Αν μελλοντικά χρειαστεί web tool, να εκτελείται σε διαφορετικό isolated runner με ρητό allowlist, όχι στον read-only local runner.
- Αρνητικό test: απόπειρα TCP/DNS από runner αποτυγχάνει.

### 2.5 Process-tree termination contract (F4)

Το τρέχον `terminationVerified` του dispatcher ελέγχει μόνο αν ο **parent PID** είναι νεκρός. Το target contract πρέπει να διαχωρίζει ρητά:

- `parentTerminationVerified` — parent PID liveness check (parent-only evidence),
- `processTreeTerminationVerified` — OS-level απόδειξη ότι ο Job Object/process tree δεν έχει ενεργές διεργασίες,
- `terminationEvidence` — ποιος το επιβεβαίωσε (broker/Job Object/OS query) και πότε.

Ο broker/service κρατά το Job Object handle· σε timeout/ολοκλήρωση/error:
1. τερματίζει το job (`TerminateJobObject`),
2. περιμένει/επιβεβαιώνει via OS ότι δεν υπάρχουν processes στο job,
3. επιστρέφει `processTreeTerminationVerified` και audit record.
Το `taskkill /T /F` μπορεί να παραμείνει fallback αλλά δεν αποτελεί απόδειξη από μόνο του.

## 3. Feasibility probes (read-only, 2026-12-15)

| Probe | Αποτέλεσμα |
|---|---|
| OS | Windows 11 Pro, Build 26300 |
| Current process elevation | **Not elevated** (`IsAdmin=False`), παρότι ο λογαριασμός ανήκει στους Administrators (UAC filtered token) |
| `runas.exe` | available |
| `icacls.exe`, `takeown.exe` | available |
| `schtasks.exe`, `powershell.exe` | available |
| `New-LocalUser` cmdlet | available |
| OpenClaw Gateway | running (operator service) |
| Αλλαγές σε λογαριασμούς/ACLs/tasks/services/firewall | **καμία** |

Συμπέρασμα: το OS υποστηρίζει τα δομικά στοιχεία (local accounts, ACLs, scheduled tasks/services), αλλά η δημιουργία runner identity/ACLs/helper απαιτεί elevation και **δεν έγινε** σε αυτό το στάδιο. Απαιτείται ξεχωριστή έγκριση και isolated test περιβάλλον (VM/δοκιμαστικός λογαριασμός) πριν από οποιαδήποτε αλλαγή στο κύριο μηχάνημα.

## 4. Isolation options comparison

| Option | OS-enforced read-only | Network block | Process-tree jobs | Helper complexity | Recommendation |
|---|---|---|---|---|---|
| Current same-user execution | No | No | No (only taskkill) | None | Not acceptable for F7 |
| Low-privilege local account + protected broker/Job Object | Yes (ACLs) | Partial (firewall rules) | Yes (Job Object) | Medium-high | **Primary candidate** |
| AppContainer / restricted token | Strong | Strong | Yes | High (native helper) | Strong alternative |
| Dedicated VM/container | Strongest | Strongest | Yes (orchestrator) | High | Long-term/high assurance |

## 5. Acceptance / negative tests (future isolated PoC)

1. Runner process token/groups: non-admin, no unexpected privileges.
2. Write/delete/rename/change-permissions σε workspace, scripts, control plane, audit → denied.
3. Read canary έξω από approved data roots (π.χ. `.openclaw` secret canary, user profile canary) → denied.
4. Outbound TCP/DNS από runner → denied (όπου απαιτείται network isolation).
5. `parentTerminationVerified` vs `processTreeTerminationVerified`: timeout με parent→child→grandchild· Job Object kill· OS-level απόδειξη κανένα descendant ενεργό.
6. Broker crash/exit → Job Object kill-on-close τερματίζει το tree.
7. Runner δεν μπορεί να γράψει audit· broker/service γράφει audit.
8. Positive tests: και τα 4 approved read-only εργαλεία επιστρέφουν σωστό output/exit code μέσω broker.
9. Effective ACL audit + inheritance verification.
10. Καμία διαρροή credentials μέσω environment/stdio/filesystem.
11. Αν appcontainer/VM επιλεγεί, ίδια negative tests στο συγκεκριμένο backend.

## 6. Risks / open decisions

- Διαχείριση credentials/identity του runner (service account, password rotation, logon rights).
- Προστασία του broker/helper από αντικατάσταση (ACL/ownership/signature/update).
- Ποια data roots χρειάζονται πραγματικά τα 4 εργαλεία· ελαχιστοποίηση για να μειωθεί η επιφάνεια.
- Αν χρειάζεται read access στο workspace ή μόνο σε συγκεκριμένα data directories.
- Network restriction χωρίς να σπάσει κάποια απαραίτητη λειτουργία.
- Job Object/termination semantics και πώς εκτίθενται στο audit/response.
- Operational monitoring/alerting για ACL drift, broker down, denied attempts.
- Rollback/disable path που δεν ανοίγει bypass.

**Καμία OS-level αλλαγή δεν έγινε. Το F7 παραμένει OPEN.**
