# Test Results

Recorded on **2026-12-15** from the isolated development worktree. These results describe the dispatcher when invoked directly in that environment; they do **not** prove that the live Jarvis runtime is forced to use it (see F2 in [`STATUS.md`](STATUS.md)).

## Regression and security suite

Command:

```powershell
node ops/tests/p1-tool-registry/test-dispatcher.mjs
```

Recorded output:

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

### What the suite covers

- Positive execution for all four approved IDs.
- Strict-gate failure propagation (`TOOL_EXIT_NONZERO`, exit 6 / tool exit 1) without dispatcher crash.
- Audit records for successful and failed calls.
- Rejection before spawn for unknown IDs, malformed JSON, extra CLI arguments, forbidden fields, missing required fields, permission violations, audit failures, missing/malformed registry, missing schema, registry/hash mismatch, extra registry IDs, and tampered audit state.
- Shell metacharacter and path traversal attempts.
- Timeout kill with marker confirming the child started, then audit of `TIMEOUT`.
- Output cap with explicit `OUTPUT_TOO_LARGE`.
- Inability of an auto-index entry to add a tool.
- Stdin JSON transport.

## Real dispatcher executions

Executed the real candidate scripts through the isolated dispatcher using stdin JSON (no shell quoting):

| Tool | Dispatcher exit | `ok` | `toolExitCode` |
|---|---:|---|---:|
| `aion.aion-search` | 0 | true | 0 |
| `aion.verify` | 0 | true | 0 |
| `aion.tool-registry.find` | 0 | true | 0 |
| `aion.tools-index.check` | 0 | true | 0 |

Read-only snapshot around execution: **2,631 files → 0 changed**.

## Test suite prerequisites and limitations

- The suite is published as used in the private workspace. It builds fixtures by copying `ops/aion-search.ps1`, `ops/verify.mjs`, `ops/tool-registry.mjs`, `ops/tools-index.mjs`, and `ops/lib` from the surrounding workspace. Those private underlying scripts are not included here.
- The dispatcher is Windows-oriented (PowerShell executable mapping and `taskkill` process-tree termination).
- No full OS-level filesystem/network trace was performed; the 2,631-file snapshot covers selected read-only roots.
- F1/F2 enforcement tests were **not added**, because the admin-owned control path and runtime policy are not implemented. Full details are in [`audit/P1-STAGE1B-CONTROL-PLANE-GAP-REPORT-2026-12-15.md`](audit/P1-STAGE1B-CONTROL-PLANE-GAP-REPORT-2026-12-15.md).
