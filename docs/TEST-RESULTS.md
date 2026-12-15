# Test Results

Recorded on **2026-12-15** from the isolated development worktree after Stage 1B R4. These results describe the dispatcher when invoked directly in that environment; they do **not** prove that the live Jarvis runtime is forced to use it (F2) or that tools are OS-level read-only (F7).

## Public self-contained security suite

Command (requires only files in this repository):

```powershell
node ops/tests/p1-tool-registry/test-dispatcher-public.mjs
```

Recorded result:

```text
PASS stdin marker tool executes successfully
PASS unknown tool ID rejected before spawn
PASS malformed JSON rejected
PASS unknown CLI argument rejected
PASS unknown input field rejected
PASS permission denial rejects before spawn
PASS timeout kills process descendants and verifies termination
PASS audit failure rejects before spawn
PASS missing registry rejected
PASS malformed registry rejected even with updated hash
PASS missing schema rejected
PASS auto-index entry cannot bypass explicit registry
PASS extra registry ID rejected
PASS registry tamper without hash update rejected
PASS missing registry hash rejected
PASS output limit triggers OUTPUT_TOO_LARGE and verifies termination
PASS oversized stdin rejected
PASS audit tamper detected before spawn
PASS four concurrent calls serialize and keep a valid audit chain
PASS concurrent stale-lock recovery keeps one valid audit chain
PASS bounded stdin streaming rejects before EOF without reading whole input
PASS stalled small stdin times out instead of waiting for EOF
PASS stale lock with dead owner is recovered
PASS lock with live owner is not reclaimed based on age alone
PASS lock replaced by a foreign owner is not removed on release
PASS taskkill failure leaves termination unverified (fault injection)
PASS registry directory junction is rejected
PASS audit state directory junction is rejected

SUMMARY total=28 passed=28 failed=0
```

## Private/workspace integration suite

Command (requires private host scripts and `ops/lib`):

```powershell
node ops/tests/p1-tool-registry/test-dispatcher.mjs
```

Recorded result:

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
PASS timeout kills tool process descendants and audits TIMEOUT
PASS audit log failure rejects before spawn
PASS missing registry rejected
PASS malformed registry rejected
PASS missing schema rejected
PASS auto-index entry cannot bypass explicit registry
PASS extra registry ID rejected
PASS registry tamper without hash update rejected
PASS missing registry hash rejected
PASS JSON is accepted via stdin
PASS output size limit triggers OUTPUT_TOO_LARGE and verifies termination
PASS oversized stdin input is rejected
PASS audit tamper is detected before spawn
PASS stale lock with dead owner is recovered
PASS lock replaced by a foreign owner is not removed on release
PASS taskkill failure leaves termination unverified (fault injection)
PASS registry directory junction is rejected
PASS audit state directory junction is rejected

SUMMARY total=31 passed=31 failed=0
```

## Real dispatcher executions

Executed the real candidate scripts through the updated isolated dispatcher using stdin JSON (no shell quoting):

| Tool | Dispatcher exit | `ok` | `toolExitCode` |
|---|---:|---|---:|
| `aion.aion-search` | 0 | true | 0 |
| `aion.verify` | 0 | true | 0 |
| `aion.tool-registry.find` | 0 | true | 0 |
| `aion.tools-index.check` | 0 | true | 0 |

Prior Stage 1 read-only snapshot around execution: **2,631 files → 0 changed**.

## Limitations and pending evidence

- The private suite requires `ops/aion-search.ps1`, `ops/verify.mjs`, `ops/tool-registry.mjs`, `ops/tools-index.mjs`, and `ops/lib`, which are not included in this repository; use the public self-contained suite for independent reproduction.
- The dispatcher is Windows-oriented (PowerShell executable mapping and `taskkill` process-tree termination).
- **F4 remains PARTIAL:** parent/child/grandchild normal-path termination and taskkill failure injection are covered; independent OS-level descendant/orphan proof remains pending.
- **F5 remains PARTIAL:** control-lock serialization and multi-process tests are covered; the audit sink is not tamper-proof/independent, and the control lock's own rare stale recovery uses revalidated delete.
- **F6 remains PARTIAL:** bounded streaming, stalled-input timeout, and directory junction checks are covered; filesystem TOCTOU and file-symlink/exhaustive reparse coverage remain pending.
- **F1/F2/F7:** no admin-owned control path, runtime bypass prevention, or OS-level read-only enforcement is claimed. See [`audit/P1-STAGE1B-R4-REVIEW-RESPONSE-2026-12-15.md`](audit/P1-STAGE1B-R4-REVIEW-RESPONSE-2026-12-15.md), [`audit/P1-AUDIT-PROTECTION-ASSESSMENT-2026-12-15.md`](audit/P1-AUDIT-PROTECTION-ASSESSMENT-2026-12-15.md), and [`audit/P1-F7-OS-READ-ONLY-FEASIBILITY-2026-12-15.md`](audit/P1-F7-OS-READ-ONLY-FEASIBILITY-2026-12-15.md).
