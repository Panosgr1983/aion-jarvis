# Stage 1C — Protected Execution Architecture

**Ημερομηνία:** 2026-12-15  
**Status:** Design & feasibility only. Καμία αλλαγή σε ενεργό OpenClaw, Gateway, Windows tasks/services/ACLs/accounts ή production. Καμία έγκριση integration/activation.  
**Reviewed baseline:** P1 commit `8517b705050dd0f15aeb4a613f7f4c0e7d10e7e6` (R4).

## 1. Σκοπός

Το Stage 1C δεν προσθέτει άλλο ένα patch στον υπάρχοντα dispatcher. Σχεδιάζει το execution boundary που θα κάνει τους ελέγχους **υποχρεωτικούς και μη παρακάμψιμους** από τον ίδιο τον agent:

1. **Protected Control Plane** — registry, policy, approvals, audit και anchors εκτός agent-writable workspace.
2. **Runtime Enforcement** — πλήρης χαρτογράφηση των διαδρομών εκτέλεσης του Jarvis και σχέδιο αποκλεισμού bypass.
3. **OS Isolation** — χαμηλών δικαιωμάτων ταυτότητα εκτέλεσης με πραγματικούς περιορισμούς σε filesystem, δίκτυο και διεργασίες.

## 2. Τρέχουσα κατάσταση (R4 baseline)

| Finding | Status | Τι σημαίνει πραγματικά |
|---|---|---|
| F1 — Protected control path | OPEN | registry/hash/audit είναι σε agent-writable worktree· hash chain = tamper evidence, όχι protection |
| F2 — Runtime enforcement | OPEN | ο Jarvis μπορεί να τρέξει generic exec/direct scripts/auto-index έξω από τον dispatcher |
| F3 — stdin transport | Accepted | bounded streaming + stalled-input timeout |
| F4 — Process termination | PARTIAL | parent/child/grandchild test και failure injection υπάρχουν, αλλά το `terminationVerified` του dispatcher ελέγχει μόνο parent PID |
| F5 — Audit integrity | PARTIAL | control-lock serialization + concurrency tests· το control lock stale recovery βασίζεται ακόμη σε revalidated delete· audit όχι tamper-proof |
| F6 — Path/output safety | PARTIAL | bounded input, junction tests· filesystem TOCTOU και file-symlink/exhaustive reparse coverage εκκρεμούν |
| F7 — OS-level read-only | OPEN | `READ` / `workspace.read` είναι metadata· εκτέλεση με το ίδιο Windows user context |

**Integration:** NOT APPROVED. **Activation:** NOT APPROVED.

### Συγκεκριμένες τεχνικές εκκρεμότητες από το R4 review

- **`terminationVerified` naming:** το πεδίο σήμερα σημαίνει «ο parent PID δεν είναι πλέον ζωντανός». Το target contract πρέπει να διαχωρίζει:
  - `parentTerminationVerified` — parent PID liveness check,
  - `processTreeTerminationVerified` — επιβεβαίωση από OS-level Job Object/process table/service ότι ολόκληρο το tree τερματίστηκε.
- **Control lock atomicity:** το control lock βελτιώνει τη σειριοποίηση, αλλά δεν παρέχει πλήρως ατομικό conditional delete. Απαιτείται OS-level primitive ή protected service.
- **Audit protection:** το JSONL + head μπορεί να ξαναγραφτεί από οποιονδήποτε έχει write access. Απαιτείται protected/independent audit service ή WORM/external anchor.

## 3. Target architecture

```text
Human / Admin (UAC, separate approval)
        │
        ▼
┌──────────────────────────────────────────────────────────────┐
│ Protected Control Plane (admin/SYSTEM-owned service)         │
│  - signed/hashed registry + policy                           │
│  - approval service + admin-only updates                     │
│  - protected audit sink + external head anchor               │
│  - broker/IPC to isolated runner                             │
└───────────────┬──────────────────────────────────────────────┘
                │ authenticated local IPC (not shell)
                ▼
┌──────────────────────────────────────────────────────────────┐
│ Policy Enforcement Point (dispatcher/adapter)                │
│  - only approved tool IDs (aion.aion-search, aion.verify,    │
│    aion.tool-registry.find, aion.tools-index.check)          │
│  - schema validation, approval token verification            │
│  - no arbitrary argv, no shell                              │
└───────────────┬──────────────────────────────────────────────┘
                │ Job Object + restricted token/IPC
                ▼
┌──────────────────────────────────────────────────────────────┐
│ OS-isolated Tool Runner (low-privilege identity)             │
│  - read-only ACLs on required data roots only                │
│  - no write to workspace/control/audit                       │
│  - no network (where tool does not need it)                  │
│  - stdout/stderr/digest returned to broker                   │
└──────────────────────────────────────────────────────────────┘

Jarvis / OpenClaw runtime (constrained agent)
  - generic exec/process/code_execution denied in protected profile
  - write/edit/apply_patch denied or routed through approval
  - only aion adapter tool exposed for approved operations
  - no access to control plane secrets/ACLs
```

### Trust boundaries

- **Agent boundary:** ο Jarvis και τα prompts/tool outputs είναι untrusted input. Δεν έχουν write access στο control plane, στο audit ή στα approval records.
- **Runtime boundary:** OpenClaw tool policy + adapter επιτρέπουν μόνο τις εγκεκριμένες κλήσεις· κανένα prompt δεν αποτελεί enforcement.
- **OS boundary:** ο tool runner δεν μπορεί να γράψει ή να διαβάσει ό,τι μπορεί ο χρήστης του Jarvis, ακόμη και αν ο dispatcher παρακαμφθεί μέσω script bug.
- **Admin boundary:** αλλαγές σε registry/policy/approvals/audit γίνονται μόνο από admin-owned διαδικασία με audit trail.

## 4. Design principles

1. **No prompt-only security:** οι οδηγίες σε `AGENTS.md`/prompts δεν είναι boundary.
2. **Fail closed:** αν control plane, audit, approval ή runner δεν είναι διαθέσιμα, δεν εκτελείται τίποτα.
3. **Least privilege:** ο runner έχει μόνο τα δικαιώματα που χρειάζονται τα 4 read-only εργαλεία.
4. **Separation of duties:** ο agent δεν εγκρίνει τον εαυτό του ούτε τροποποιεί policy/audit.
5. **Single mandatory path:** κάθε εγκεκριμένη λειτουργία περνά από το control plane + dispatcher + runner.
6. **Evidence over claims:** αρνητικά tests για bypass, ACLs, δίκτυο, process tree και audit tamper.
7. **Incremental authorization:** κάθε φάση απαιτεί ξεχωριστή ανθρώπινη έγκριση πριν από αλλαγές στο ενεργό σύστημα.

## 5. Παραδοτέα Stage 1C και κριτήρια αποδοχής

### Παραδοτέο 1 — Protected Control Plane
Έγγραφο: [`STAGE1C-PROTECTED-CONTROL-PLANE-DESIGN-2026-12-15.md`](STAGE1C-PROTECTED-CONTROL-PLANE-DESIGN-2026-12-15.md)

Κριτήρια:
- admin-owned root έξω από agent workspace,
- effective ACL verification (agent/runner deny write/delete/change-permissions),
- admin-only update procedure με validation + audit + rollback,
- protected transactional audit sink + external anchor,
- approval service με nonce/expiry/input digest,
- tests για non-admin write/delete/rename/takeover και audit rewrite.

### Παραδοτέο 2 — Runtime Enforcement
Έγγραφο: [`STAGE1C-RUNTIME-ENFORCEMENT-DESIGN-2026-12-15.md`](STAGE1C-RUNTIME-ENFORCEMENT-DESIGN-2026-12-15.md)

Κριτήρια:
- πλήρες inventory επιφανειών από read-only έλεγχο OpenClaw config/runtime (χωρίς αποκάλυψη secrets),
- αντιστοίχιση κάθε διαδρομής σε control/block/monitor,
- σχέδιο αποκλεισμού generic exec, direct scripts, auto-index, subagents, cron, hooks/plugins, HTTP tools invoke, control UI, elevated/Telegram,
- αρνητικά tests σε απομονωμένο OpenClaw profile που αποδεικνύουν ότι δεν υπάρχει bypass.

### Παραδοτέο 3 — OS Isolation
Έγγραφο: [`STAGE1C-OS-ISOLATION-DESIGN-2026-12-15.md`](STAGE1C-OS-ISOLATION-DESIGN-2026-12-15.md)

Κριτήρια:
- dedicated low-privilege runner identity (ή AppContainer/VM εναλλακτική),
- read-only ACLs μόνο στα απαιτούμενα data roots,
- μηδενική πρόσβαση σε `.openclaw` secrets/control plane/audit/άλλα projects,
- network restriction όπου δεν απαιτείται,
- Job Object/process-tree termination και OS-level απόδειξη,
- negative tests: write/read/network/process escape αποτυγχάνουν.

### Feasibility evidence
Έγγραφο: [`STAGE1C-FEASIBILITY-EVIDENCE-2026-12-15.md`](STAGE1C-FEASIBILITY-EVIDENCE-2026-12-15.md)

Περιλαμβάνει read-only probes και τα όρια του τι δεν έγινε (καμία αλλαγή λογαριασμού/ACL/service/task/config).

## 6. Σχέδιο υλοποίησης (κανένα βήμα δεν έχει εκτελεστεί)

| Φάση | Περιεχόμενο | Απαιτούμενη έγκριση |
|---|---|---|
| C0 | Design review & approval των τριών σχεδίων | Ανθρώπινη έγκριση σχεδίου |
| C1 | Isolated control-plane PoC (temp/admin-owned test root, χωρίς ενεργό OpenClaw) | Ξεχωριστή έγκριση για δημιουργία test root/ACL |
| C2 | Isolated runner PoC (test account/VM ή AppContainer) με negative tests | Ξεχωριστή έγκριση για OS/account/network αλλαγές |
| C3 | Isolated OpenClaw profile με adapter και bypass tests | Ξεχωριστή έγκριση για isolated profile |
| C4 | Independent review + Integration Readiness Review | Ανθρώπινη έγκριση |
| C5 | Integration/activation σε ενεργό Jarvis | Ξεχωριστή τελική έγκριση |

## 7. Non-goals / όρια του Stage 1C

- Δεν γίνεται τροποποίηση `openclaw.json`, ενεργού Gateway, Telegram, hooks, plugins, cron, Windows tasks/services ή ACLs.
- Δεν δημιουργείται νέος Windows λογαριασμός και δεν αλλάζουν δικαιώματα αρχείων.
- Δεν ενεργοποιείται ο dispatcher/registry στο live workspace.
- Δεν αλλάζουν μοντέλα/providers, credentials ή production data.
- Δεν θεωρείται ότι τα R4 tests αποτελούν ανεξάρτητη πιστοποίηση· είναι recorded development results.

## 8. Risks και ανοιχτά ερωτήματα

1. **Service compromise:** ποιος προστατεύει το protected service/helper από αντικατάσταση; Απαιτείται ACL/ownership/digital signature/update procedure.
2. **IPC authentication:** πώς αποδεικνύεται ότι ο caller είναι ο πραγματικός Jarvis adapter και όχι άλλος τοπικός χρήστης;
3. **Approval binding:** πώς δένεται η έγκριση με tool ID + input digest + session/caller + nonce/expiry;
4. **Data roots:** ποια ακριβώς δεδομένα χρειάζονται τα 4 εργαλεία και ποια πρέπει να είναι αόρατα;
5. **Availability:** τι γίνεται όταν το control plane/audit service είναι down; (απάντηση: fail closed)
6. **Rollback:** πώς επιστρέφουμε σε ασφαλή κατάσταση χωρίς να ανοίξουμε bypass;
7. **Helper complexity:** Node δεν παρέχει native `CreateProcessAsUser`/AppContainer· απαιτείται native helper ή service.
8. **External anchor:** πού αποθηκεύεται το trust anchor ώστε να μην μπορεί ο agent να το ξαναγράψει;
9. **Operational overhead:** ποιος διαχειρίζεται rotations, updates, alerts, backups;

## 9. Τελική θέση

Το Stage 1C είναι **σχεδιασμός και feasibility**, όχι υλοποίηση. Η συνολική πιστοποίηση παραμένει:

**NOT READY · Integration NOT APPROVED · Activation NOT APPROVED.**
