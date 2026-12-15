# P1 — Audit Protection Assessment

**Ημερομηνία:** 2026-12-15  
**Status:** Assessment only — no audit service, ACL, OS configuration, or runtime changes were made.

## 1. Current state

- Audit log: `ops/state/tool-audit.jsonl` (JSONL records).
- Head: `ops/state/tool-audit.head.json` (`count`, `lastHash`).
- Lock: `ops/state/tool-audit.lock` plus control lock `tool-audit.lock.ctl`.
- Records are hash-chained (`seq`, `prevHash`, `recordHash`) and inputs are redacted.
- All files are inside the agent-writable workspace/worktree.

**What this provides:** tamper detection for simple edits when the head is intact, serialized compliant writers, and fail-closed behavior on detected corruption.

**What this does not provide:** protection from an agent or process that can rewrite both the JSONL chain and the head. It is not tamper-proof, not independent, and not an append-only/WORM sink.

## 2. Threat model for audit

Adversary:
- Jarvis/agent with write/delete access to the workspace.
- Compromised tool output attempting to suppress or alter its audit record.
- Accidental deletion/corruption of audit history.

Assets:
- Integrity and availability of the audit history.
- Ordering/sequence integrity.
- Trusted head/anchor outside the agent's write scope.
- Evidence linking an execution to caller/tool/input digest/result digest.

## 3. Options

### Option A — Protected local audit service (recommended first step)

Run a small audit service/helper under `SYSTEM` or an admin-owned service account. The dispatcher sends each append request over a local IPC channel (named pipe/localhost with caller verification). The service:

- validates schema, size, sequence, hashes;
- appends to an admin/SYSTEM-owned log directory with ACLs that deny write/delete to the agent identity;
- maintains the authoritative head/anchor;
- returns only an acknowledgment/record hash;
- writes its own operational log and rotation policy.

**Pros:** fits the existing local-only architecture; can also support a future restricted tool-runner broker; external trust anchor lives outside the agent-writable workspace.

**Cons:** new service to secure, deploy, monitor, and upgrade; IPC authentication must be designed carefully; still local to the host unless anchored externally.

**Feasibility:** Medium-high. Depends on F1 admin-owned control plane.

### Option B — Windows Event Log / ETW forwarding

Emit structured audit events through a protected service/channel to Windows Event Log or an ETW collector.

**Pros:** OS-managed log store; ACL separation from the agent.
**Cons:** structured payload size limits; querying/reading history for verification is less convenient; still requires a privileged writer/forwarder; external retention/anchoring still needed.

**Feasibility:** Medium; consider as a complementary sink, not the only one.

### Option C — Remote append-only / WORM sink

Send audit records (or signed digests) to a remote append-only endpoint or WORM/object-lock storage under separate credentials inaccessible to the agent.

**Pros:** strongest separation from local agent write access; supports external anchoring.
**Cons:** network availability, credential management, latency, data residency, and new failure modes; must fail closed if audit unavailable.

**Feasibility:** Medium-long term; likely necessary for strong certification.

### Option D — Local append-only file with external anchoring + ACLs

Keep local JSONL but place it in an admin-owned directory readable by the dispatcher/service and writable only by a protected writer; periodically publish/sign the head hash to an external append-only location (e.g., separate repo/transparency log).

**Pros:** simpler than a full service; external anchor detects whole-history rewrite if the anchor is out of reach.
**Cons:** without a protected writer, direct local writes still possible; rotation/retention complexity.

**Feasibility:** Medium; good interim control once F1 exists or via a service.

### Option E — Status quo (hash chain + lock in agent-writable path)

Not sufficient for F5 closure. Useful only as defense in depth and for detecting accidental/simple tampering.

## 4. Comparison

| Option | Agent cannot rewrite history | External anchor | Complexity | F5 suitability |
|---|---|---|---|---|
| Status quo | No | No | Low | Not sufficient |
| Protected local audit service | Mostly (service ACL) | Possible | Medium-high | **Recommended next** |
| Event Log/ETW | Yes for log store | Needs forwarding | Medium | Complementary |
| Remote/WORM sink | Yes | Yes | High | Strong long-term |
| Local + external anchor | Partial unless writer protected | Yes | Medium | Good interim if combined with protected writer |

## 5. Required design decisions

1. What identity writes audit? Recommended: protected service/admin-owned writer, not the tool execution identity.
2. What proves the chain head is authentic? Recommended: head maintained outside agent write scope and periodically anchored externally.
3. How are concurrent appends serialized? Service-level queue/transaction, not only a file lock.
4. What happens when audit is unavailable? Fail closed (existing dispatcher behavior), with explicit operator alert.
5. What is the retention/rotation policy and how are rotated segments protected/verified?
6. How are caller identity, tool ID, input digest, result digest, and approval context recorded?
7. How can an auditor verify the full chain independently without trusting the agent?

## 6. Recommendation

Do not treat the existing hash chain + lock as F5 closure. Plan a protected local audit service (Option A) under the F1 admin-owned control plane, with an external head/digest anchor and fail-closed availability semantics. Evaluate remote/WORM anchoring (Option C) for stronger certification later.

No audit-service implementation or OS/ACL change was made in R4.
