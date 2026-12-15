# Stage 1C — C1 Isolated VM Provisioning Plan

**Ημερομηνία:** 2026-12-15  
**Status:** PLAN ONLY — **C1 execution NOT STARTED**· αναμονή δημιουργίας/παράδοσης/επαλήθευσης isolated VM.  
**Execution reference:** [`STAGE1C-C1-C2-POC-EXECUTION-PLAN-R6-2026-12-15.md`](STAGE1C-C1-C2-POC-EXECUTION-PLAN-R6-2026-12-15.md) (baseline commit `c30e5d56155449d358cbcdcb080423a0e3dfbb3a`)  
**Approval reference:** `AION-STAGE1C-C1-EXEC-001` — C1 authorized only in an isolated VM, conditional on VM creation and verification.  
**C2:** NOT APPROVED · **C3:** NOT APPROVED · **Integration:** NOT APPROVED · **Activation:** NOT APPROVED.

## 1. Όρια αυτού του βήματος

Αυτό το έγγραφο είναι αποκλειστικά **σχέδιο δημιουργίας/παράδοσης του isolated VM**. Δεν δημιουργεί VM, δεν δημιουργεί λογαριασμούς, δεν αλλάζει ACLs, δεν εκτελεί provisioning/broker/C1 tests και δεν αγγίζει το ενεργό μηχάνημα.

- **Απαγορεύεται οποιαδήποτε αλλαγή** σε ενεργό Windows host, OpenClaw, Gateway, Telegram, hooks, plugins, tasks/services, `C:\ProgramData\AION\`, live `.openclaw`, production data/credentials ή Jarvis.
- Το ίδιο το VM θα δημιουργηθεί/παραδοθεί από τον hypervisor administrator/ιδιοκτήτη του περιβάλλοντος· ο developer δεν κάνει αλλαγές στο host για να το φτιάξει.
- Η C1 εκτέλεση ξεκινά **μόνο** αφού ολοκληρωθούν η παράδοση και ο έλεγχος `VM_READINESS_GATE` (§5) και δοθεί επιβεβαίωση ότι το VM είναι έτοιμο.

## 2. Προτεινόμενη προδιαγραφή isolated VM

| Στοιχείο | Απαίτηση / πρόταση |
|---|---|
| Hypervisor | Εγκεκριμένος hypervisor του VM owner/admin (π.χ. Hyper-V σε Windows 11 Pro, VMware Workstation/ESXi, VirtualBox). Καταγράφεται type/version. Ο developer δεν εγκαθιστά/αλλάζει hypervisor στο host. |
| VM name / ID | Προτεινόμενο όνομα: `AION-PoC-C1-VM`· το πραγματικό hypervisor VM ID καταγράφεται κατά την παράδοση (αν διαφέρει). |
| Guest OS | Καθαρή εγκατάσταση **Windows 11 Pro** (ίδια ή συμβατή έκδοση/build με το εγκεκριμένο baseline). Τοπικός λογαριασμός provisioning admin· **όχι** domain join. |
| Πόροι (ελάχιστοι προτεινόμενοι) | 4 vCPU, 8 GB RAM, 80 GB virtual disk· επαρκές ελεύθερο disk για evidence staging/offline transfer. |
| Δίκτυο | Αποσυνδεδεμένο ή host-only/NAT χωρίς route προς production/LAN/endpoints· κανένα production endpoint. |
| Απομόνωση host/guest | **Καμία** shared folder, clipboard sharing, RDP drive redirection, host drive mount ή host credentials. Απενεργοποίηση integration services που εκθέτουν clipboard/drives όπως απαιτείται. |
| Δεδομένα | Μόνο synthetic test data και PoC-only credentials· κανένα live `.openclaw`, production session/memory/workspace/client data/secret. |
| Baseline snapshot | `C1-BASELINE` — καθαρό snapshot **πριν** από οποιοδήποτε C1 provisioning/account/ACL/software/test artifact. Καταγράφεται snapshot ID/name και timestamp. |
| Run ID | Πρόταση: `C1-<YYYYMMDD>-01` (αν η παράδοση γίνει 2026-12-15: `C1-20261215-01`). Το τελικό μοναδικό `runId` καταγράφεται κατά την παράδοση/έναρξη. |
| Evidence VHDX (phase 1) | `<HOST_EVIDENCE_ROOT>\AION-PoC-Evidence-C1-<runId>.vhdx` (ή VMDK) — admin-owned, εκτός VM, temporary attach μόνο για export. |
| Evidence VHDX (phase 2) | `<HOST_EVIDENCE_ROOT>\AION-PoC-Evidence-C1-<runId>-phase2.vhdx` (ή VMDK) — δεύτερος offline κύκλος μετά το rollback. |
| Host-side evidence destination | `<HOST_EVIDENCE_ROOT>\AION-PoC-Evidence-C1-<runId>\` — admin-only, εκτός PoC namespace/VM, μη εγγράψιμο από agent/runner. Προτεινόμενο παράδειγμα host root: `C:\AION-PoC-Host-Evidence\` (προς επιβεβαίωση/δημιουργία από τον host admin, όχι τώρα). |
| Host evidence root | `HOST_EVIDENCE_ROOT` πρέπει να οριστεί ρητά από τον VM/host owner πριν το export· δεν επιτρέπεται να είναι `C:\ProgramData\AION\` ή agent-writable path. |
| Offline transfer | Ο host admin πρέπει να επιβεβαιώσει ότι ο hypervisor υποστηρίζει temporary attach/detach VHDX/VMDK και read-only host import. Αν όχι → stop gate πριν την C1. |

## 3. Απαιτούμενα στοιχεία περιβάλλοντος — κατάσταση

| Στοιχείο | Προτεινόμενη τιμή / κανόνας | Κατάσταση |
|---|---|---|
| VM ID / name | `AION-PoC-C1-VM` (ή πραγματικό hypervisor ID) | **PENDING — VM not delivered** |
| Hypervisor | Τύπος + έκδοση από VM owner/admin | **PENDING** |
| Baseline snapshot | `C1-BASELINE` + πραγματικό snapshot ID | **PENDING** |
| Run ID | `C1-<YYYYMMDD>-01` (π.χ. `C1-20261215-01`) | **PENDING — assign at delivery** |
| Evidence VHDX | `<HOST_EVIDENCE_ROOT>\AION-PoC-Evidence-C1-<runId>.vhdx` και `...-phase2.vhdx` | **PENDING — host root/attach capability** |
| Host-side evidence destination | `<HOST_EVIDENCE_ROOT>\AION-PoC-Evidence-C1-<runId>\` | **PENDING — host path/ACL confirmation** |
| R6 execution reference | commit `c30e5d56155449d358cbcdcb080423a0e3dfbb3a` | **CONFIRMED** |
| Isolation confirmation | Καμία shared folder/clipboard/drive/network προς production· κανένα host credential/`.openclaw` | **PENDING_VERIFICATION μετά την παράδοση** |

Κανένα από τα PENDING στοιχεία δεν συμπληρώνεται με εκτίμηση· καταγράφεται μόνο ό,τι παραδοθεί/επιβεβαιωθεί από τον αρμόδιο.

## 4. Γραπτή δήλωση απομόνωσης / ορίων (developer)

Δηλώνω γραπτώς ότι:

- Δεν έχω εκτελέσει και δεν θα εκτελέσω καμία αλλαγή στο ενεργό μηχάνημα (accounts, ACLs, privileges, registry, firewall, services, tasks, OpenClaw, Gateway, Jarvis, production) πριν από την παράδοση/επαλήθευση του isolated VM και την έναρξη του εγκεκριμένου C1.
- Η C1 εκτέλεση θα γίνει **αποκλειστικά** μέσα στο απομονωμένο Windows 11 Pro VM, με βάση το R6 plan, και μόνο με synthetic fixtures/PoC credentials.
- Δεν θα χρησιμοποιηθούν production endpoints, production sessions/memory/client data, live `.openclaw` ή πραγματικά credentials.
- Η πραγματική απομόνωση του VM **δεν θεωρείται επιβεβαιωμένη πριν** ελεγχθούν και καταγραφούν τα στοιχεία του §5· μέχρι τότε η C1 execution παραμένει σε αναμονή.
- Οποιαδήποτε απόκλιση/αδυναμία επιβεβαίωσης σταματά τη διαδικασία και απαιτεί νέα έγκριση.

## 5. `VM_READINESS_GATE` — έλεγχος πριν την έναρξη C1

Ο παρακάτω έλεγχος εκτελείται **μετά την παράδοση του VM** και πριν από οποιαδήποτε C1 provisioning/account/ACL ενέργεια. Κάθε στοιχείο καταγράφεται με PASS/FAIL/UNKNOWN και evidence reference.

1. **Hypervisor/VM:** επιβεβαίωση hypervisor type/version, VM name/ID, guest Windows 11 Pro έκδοση/build.
2. **Snapshot:** επιβεβαίωση ύπαρξης `C1-BASELINE` snapshot ID/name/timestamp πριν από κάθε C1 αλλαγή.
3. **Isolation:** δεν υπάρχουν shared folders, clipboard sharing, RDP drive redirection, host drive mount, host credentials ή live `.openclaw` πρόσβαση.
4. **Network:** επιβεβαίωση καμίας route/πρόσβασης σε production/LAN endpoints· μόνο απομονωμένο δίκτυο ή disconnected adapter.
5. **Data:** μόνο synthetic test data/PoC fixtures· κανένα production secret/client data.
6. **Accounts/ACLs:** δεν έχουν δημιουργηθεί ακόμη C1 accounts/ACLs· το VM είναι clean baseline.
7. **Evidence path:** επιβεβαίωση `HOST_EVIDENCE_ROOT`, host-side evidence destination, VHDX paths, admin-only ACLs και offline attach/detach/read-only import capability.
8. **Run ID:** οριστικοποίηση μοναδικού `runId` και καταγραφή του.
9. **R6 reference:** επιβεβαίωση ότι χρησιμοποιείται το R6 plan commit `c30e5d5...` και δεν υπάρχει παλαιότερη έκδοση ως execution reference.
10. **Approval:** ρητή επιβεβαίωση ότι το C1 scope παραμένει όπως στο `AION-STAGE1C-C1-EXEC-001` και ότι C2/C3/integration/activation παραμένουν NOT APPROVED.

**Κανόνας:** αν οποιοδήποτε στοιχείο είναι FAIL ή UNKNOWN → **δεν ξεκινά C1**· ενημέρωση/αξιολόγηση και αναμονή νέας έγκρισης.

## 6. Ενέργειες που απαιτούνται από τον VM/host owner (όχι τώρα από τον developer)

1. Δημιουργία isolated Windows 11 Pro VM με τα χαρακτηριστικά του §2.
2. Επιβεβαίωση/απενεργοποίηση shared folders/clipboard/RDP drive/host integrations και δικτύου προς production.
3. Καθαρή εγκατάσταση/έλεγχος OS, χωρίς production credentials ή live `.openclaw`.
4. Δημιουργία snapshot `C1-BASELINE` πριν από κάθε C1 αλλαγή· καταγραφή snapshot ID.
5. Δημιουργία/διάθεση admin-owned host evidence root, host-side destination και offline evidence VHDX capability (ή επιβεβαίωση ότι θα γίνει κατά την έναρξη με έγκριση).
6. Παράδοση στον developer/verifier των: hypervisor type/version, VM ID/name, snapshot ID, host evidence root/paths, τρόπος πρόσβασης στο VM (χωρίς να κοινοποιούνται production credentials) και επιβεβαίωση των isolation settings.
7. Αναμονή για `VM_READINESS_GATE` PASS και ξεχωριστή επιβεβαίωση έναρξης C1.

## 7. Τι ακολουθεί μετά το PASS του gate

Μόνο τότε ενεργοποιείται η C1 εκτέλεση σύμφωνα με το R6 Plan (βοήθειες/αρχεία/accounts/ACLs μόνο μέσα στο VM), με evidence phase1/offline transfer/rollback/phase2/independent verification και τελική αναφορά. Δεν ακολουθεί αυτόματα C2/C3/integration/activation.

**Τελική κατάσταση:** `C1 VM PROVISIONING PLAN ONLY` · **καμία ενέργεια δεν έχει εκτελεστεί** · C1 execution NOT STARTED · C2 NOT APPROVED · C3 NOT APPROVED · Integration NOT APPROVED · Activation NOT APPROVED.
