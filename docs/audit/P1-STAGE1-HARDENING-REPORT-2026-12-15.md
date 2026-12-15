# P1 — Stage 1 Hardening Report

**Ημερομηνία:** 2026-12-15  
**Branch:** `feature/p1-tool-registry-20261215`  
**Worktree:** `<worktree>`  
**Scope:** hardening only, isolated worktree. Καμία activation/merge/live runtime αλλαγή.

## 1. Status summary

| Finding | Status | Evidence |
|---|---|---|
| F1 — Registry protected location / write control | **PARTIAL** | SHA-256 registry integrity anchor + tamper test· **δεν** έγινε ακόμη admin-owned ACL/path |
| F2 — Runtime execution-surface policy / bypass | **OPEN** | Το `run.mjs` είναι allowlisted, αλλά ο Jarvis δεν έχει ακόμη runtime policy που να μπλοκάρει generic exec/auto-index |
| F3 — JSON via stdin | **CLOSED** | `--stdin` transport· test `JSON is accepted via stdin`· real executions πέρασαν |
| F4 — Confirmed process-tree termination | **CLOSED (local evidence)** | `taskkill /T /F` + post-kill grace timer· timeout test πέρασε· βλ. residual |
| F5 — Tamper-evident audit | **CLOSED (local evidence)** | seq + prevHash + recordHash + head file· audit-tamper test· 4-entry chain σε real run |
| F6 — Realpath/symlink + output cap | **CLOSED (local evidence)** | `realpath` containment για `ops/...`· `--stdin`· `OUTPUT_TOO_LARGE` test· realpath symlink test δεν έγινε |

**Integration readiness:** παραμένει **NOT READY** λόγω F1 (ACL) και F2 (runtime bypass). Δεν ενεργοποιείται τίποτα.

## 2. Changes made (isolated worktree only)

- `ops/run.mjs`
  - stdin-only JSON transport (`--stdin`); `--input` αφαιρέθηκε.
  - registry SHA-256 integrity check (`ops/registry/tool-registry.sha256`).
  - audit hash chain: `seq`, `prevHash`, `recordHash`, `tool-audit.head.json`.
  - audit integrity failure → reject πριν από spawn.
  - timeout: `taskkill /T /F` + 2s post-kill grace resolution.
  - output cap: `OUTPUT_TOO_LARGE` (exit 7) και kill.
  - `realpath` containment για script paths (`ops/...`) και registry symlink check.
- `ops/registry/tool-registry.sha256`
- `ops/tests/p1-tool-registry/test-dispatcher.mjs` — 5 νέα tests (total 25).
- `ops/tests/p1-tool-registry/fixtures/marker.mjs` — `large` output mode.

## 3. Test results — real output

```text
PASS positive aion.aion-search
PASS positive aion.verify
PASS positive aion.tool-registry.find
PASS positive aion.tools-index.check
PASS positive verify strict gate returns TOOL_EXIT_NONZERO
PASS audit log written for positive calls
PASS unknown tool ID rejected before spawn
PASS malformed JSON rejected
PASS unknown CLI argument rejected
PASS path traversal field rejected
PASS missing required input field rejected
PASS shell metacharacters are not executed
PASS permission denial rejects before spawn
PASS timeout kills tool and audits TIMEOUT
PASS audit log failure rejects before spawn
PASS missing registry rejected
PASS malformed registry rejected
PASS missing schema rejected
PASS auto-index entry cannot bypass explicit registry
PASS extra registry ID rejected
PASS registry tamper without hash update rejected
PASS missing registry hash rejected
PASS JSON is accepted via stdin
PASS output size limit triggers OUTPUT_TOO_LARGE
PASS audit tamper is detected before spawn

SUMMARY total=25 passed=25 failed=0
```

## 4. Real executions (production worktree registry)

Με `--stdin` (όχι shell quoting):

| Tool | Exit | ok | toolExitCode |
|---|---:|---|---:|
| `aion.aion-search` | 0 | true | 0 |
| `aion.verify` | 0 | true | 0 |
| `aion.tool-registry.find` | 0 | true | 0 |
| `aion.tools-index.check` | 0 | true | 0 |

- Live read-only snapshot: **2,631 files → 0 changed**.
- Worktree audit chain: 4 entries, `head.count=4`, `head.lastHash=...`.
- Καμία αλλαγή σε live roots.

## 5. Remaining findings / blockers

### F1 — PARTIAL
- Προστέθηκε SHA-256 anchor και detector για αλλαγή registry.
- Το registry + hash παραμένουν μέσα σε agent-writable worktree/workspace· δεν υπάρχει ακόμη admin-owned path/ACL.
- Χρειάζεται Stage 3: protected control directory, ACL (Users read-only), deployment script, ενεργοποίηση πραγματικού integrity anchor.

### F2 — OPEN
- Το `run.mjs` δεν διαβάζει auto-index, αλλά ο Jarvis μπορεί ακόμη να εκτελέσει απευθείας scripts μέσω generic exec/auto-index έξω από το dispatcher.
- Απαιτείται runtime policy/integration: περιορισμός exec surfaces και υποχρεωτική χρήση dispatcher για τα 4 tools.
- Δεν έγινε καμία αλλαγή σε OpenClaw config/exec permissions.

### Residual / notes
- F4: 2s post-kill grace· αν `taskkill` αποτύχει και το child δεν κλείσει, ο dispatcher συνεχίζει μετά το grace (δεν αποδεικνύεται OS-level kill σε κάθε περίπτωση).
- F5: hash chain/head ανιχνεύει αλλοίωση/διαγραφή log αν το head είναι ανέπαφο· δεν είναι ακόμη WORM/signed sink.
- F6: symlink realpath check υπάρχει για scripts· δεν έγινε dedicated symlink fixture test.
- Το `ops/state/tool-audit.jsonl` στο worktree είναι test artifact, όχι live audit.

## 6. Next stage proposal

**Stage 2/3 — Integration Readiness & F1/F2 closure:**
1. Protected registry/audit location με ACL + integrity anchor.
2. Runtime policy που κάνει το `run.mjs` υποχρεωτικό για τα 4 IDs και μπλοκάρει bypass από generic exec/auto-index.
3. Νέο Integration Readiness Review και tests μετά από αυτά.
4. Ξεχωριστή activation approval.

**Δεν έγινε activation/merge/live change.**
