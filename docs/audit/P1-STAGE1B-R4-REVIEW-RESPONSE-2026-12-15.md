# P1 — Stage 1B R4: Atomicity & Runtime Boundary Proof Response

**Ημερομηνία:** 2026-12-15  
**Reviewed public commit:** `4427b1da7426d0b427370a498ebd821752947754`  
**Scope:** isolated worktree only. Καμία activation, merge, live runtime/config αλλαγή ή integration εργασία.

## 1. R4 scope

Το R4 περιορίστηκε σε atomicity, stalled-input behavior, process-descendant verification, symlink/filesystem tests και audit-protection assessment.

| Finding | Πριν (R3) | Μετά (R4) |
|---|---|---|
| F1 — Protected control path | OPEN | **OPEN** — καμία αλλαγή σε control directory/ACL |
| F2 — Runtime enforcement | OPEN | **OPEN** — καμία αλλαγή σε runtime policy |
| F3 — stdin transport | Accepted | **Accepted** + stalled-input timeout |
| F4 — Process termination | PARTIAL | **PARTIAL** — 3-level descendant test (parent→child→grandchild) |
| F5 — Audit integrity | PARTIAL | **PARTIAL** — control-lock serialization + multi-process tests· independent/WORM sink pending |
| F6 — Path/output safety | PARTIAL | **PARTIAL** — stalled stdin timeout + junction tests· OS-level filesystem race/TOCTOU pending |
| F7 — OS-level read-only | OPEN | **OPEN** — assessment μόνο |

**Integration readiness:** `NOT READY`  
**Activation:** `NOT APPROVED / NOT DONE`

## 2. Atomicity — lock acquisition, stale recovery, release

### Τι άλλαξε
- Προστέθηκε ξεχωριστό **control lock** (`tool-audit.lock.ctl`) που serializes όλες τις μεταβολές του κύριου audit lock:
  - stale recovery,
  - ownership-verified release.
- Το κύριο lock εξακολουθεί να αποκτάται με ατομικό `open(..., 'wx')`.
- Το `releaseAuditLock()` αποκτά πρώτα το control lock, επανελέγχει `pid` + `token`, διαγράφει μόνο αν ταιριάζουν και μετά απελευθερώνει το control lock.
- Η stale recovery αποκτά control lock, επανελέγχει dead owner/token ή malformed age και διαγράφει μόνο μέσα στο κρίσιμο τμήμα.
- Όλα τα lock αρχεία περιέχουν `{pid, ts, token}`.

### Γιατί βελτιώνει το race
Όσο ένας contender κρατά το control lock:
- ένας νέος acquirer δεν μπορεί να αντικαταστήσει το κύριο lock όσο αυτό υπάρχει,
- ένας δεύτερος stale-recoverer ή releaser δεν μπορεί να μεταβάλει το κύριο lock ταυτόχρονα,
- η διαγραφή νέου lock από παλιό contender αποφεύγεται για compliant processes.

### Residual (δεν κρύβεται)
- Το control lock χρησιμοποιεί επίσης revalidated delete για τη δική του σπάνια stale recovery· δεν υπάρχει πλήρως ατομικό «conditional unlink» στο Node filesystem API για Windows.
- Ένας εξωτερικός actor με δικαίωμα εγγραφής στο state directory μπορεί να παρακάμψει οποιοδήποτε lock (F1).
- Για πλήρη atomicity απαιτείται OS-level locking primitive ή protected audit/control service έξω από το agent-writable workspace (F1/F5).

## 3. Adversarial concurrency tests

Προστέθηκαν public tests:
- **4 ταυτόχρονες διεργασίες** → όλες exit 0, audit entries 1..4 με έγκυρη αλυσίδα, head count=4, κανένα stale lock/ctl.
- **3 ταυτόχρονες διεργασίες με stale dead-owner lock** → όλες exit 0, μία έγκυρη audit αλυσίδα 3 entries, καμία απώλεια/διπλή αρίθμηση.

## 4. Stalled stdin timeout

- Το `parseCli()` έγινε async και το `readStdinLimited()` διαβάζει πλέον μέσω stream events με συνολικό timeout `STDIN_TIMEOUT_MS = 5000`.
- Το όριο 64 KiB παραμένει: μόλις ξεπεραστεί, η ανάγνωση σταματά αμέσως (`tooLarge`).
- Αν ο producer στείλει μικρό (<64 KiB) input και δεν κλείσει ποτέ το stdin, το dispatcher επιστρέφει `INVALID_ARGS` μετά το timeout, χωρίς spawn.
- Public tests:
  - oversized input χωρίς EOF → άμεση απόρριψη,
  - μικρό `{}` χωρίς EOF → timeout ~5s → `INVALID_ARGS`, χωρίς spawn.

## 5. Process descendants μετά από timeout

- Το marker fixture δημιουργεί τρία επίπεδα: parent → child → grandchild, καταγράφοντας και τα τρία PID.
- Το timeout test επιβεβαιώνει `terminationVerified: true` και ότι **parent, child και grandchild δεν είναι πλέον ζωντανά**.
- Το taskkill failure-injection test επιβεβαιώνει `terminationVerified: false` και καθαρίζει best-effort και τα τρία PID.
- **Residual:** η απόδειξη είναι από tests του dispatcher, όχι ανεξάρτητο OS-level process-table/ETW audit· F4 παραμένει PARTIAL.

## 6. Symlink/reparse και filesystem race

- Υπάρχουν ήδη tests για directory junctions σε `ops/registry` (`REGISTRY_INVALID`) και `ops/state` (`AUDIT_UNAVAILABLE`).
- Προστέθηκε έλεγχος control lock symlink και component checks πριν από registry/hash/audit χρήση.
- **Residual:** file symlinks δεν δημιουργούνται σε αυτό το περιβάλλον (EPERM)· τα junction tests καλύπτουν directory reparse points. Filesystem TOCTOU μεταξύ ελέγχου και χρήσης παραμένει μέχρι το F1 control plane.

## 7. Audit protection assessment

Δημιουργήθηκε ξεχωριστό assessment: [`P1-AUDIT-PROTECTION-ASSESSMENT-2026-12-15.md`](P1-AUDIT-PROTECTION-ASSESSMENT-2026-12-15.md).

Σύνοψη: απαιτείται admin-owned/protected audit service ή WORM sink με εξωτερικό trust anchor· το τοπικό JSONL + hash chain + lock παραμένει tamper-evident, όχι tamper-proof. Δεν έγινε υλοποίηση.

## 8. Test results

```text
Private/workspace suite:  SUMMARY total=31 passed=31 failed=0
Public self-contained:    SUMMARY total=28 passed=28 failed=0
```

Πραγματική εκτέλεση των 4 εγκεκριμένων εργαλείων μέσω του ενημερωμένου dispatcher: **4/4 exit 0**.

## 9. Παραμένουν ανοιχτά

- **F1 OPEN:** admin-owned control directory, effective ACLs, admin-only update, filesystem TOCTOU.
- **F2 OPEN:** runtime enforcement/ bypass prevention.
- **F4 PARTIAL:** independent OS-level descendant/orphan proof.
- **F5 PARTIAL:** independent/WORM audit sink, external trust anchor.
- **F6 PARTIAL:** file-symlink/reparse fixtures όπου εφικτό, πλήρης filesystem race αντιμετώπιση.
- **F7 OPEN:** OS-level read-only execution identity/sandbox.

**Final status:** `STAGE 1B R4: NOT READY` · F1 OPEN · F2 OPEN · F4/F5/F6 PARTIAL · F7 OPEN · Activation NOT APPROVED.
