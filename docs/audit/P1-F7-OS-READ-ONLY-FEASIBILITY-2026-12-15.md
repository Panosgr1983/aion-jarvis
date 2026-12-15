# P1 — F7 OS-level Read-only Feasibility Assessment

**Ημερομηνία:** 2026-12-15  
**Status:** Assessment only — no OS, ACL, account, service, or runtime changes were made.  
**Finding:** F7 remains **OPEN / HIGH**.

## 1. Problem statement

The four approved tools are declared with:

```json
{ "risk": "READ", "permissions": ["workspace.read"] }
```

These values are policy metadata enforced by `ops/run.mjs`. They do not constrain the Windows identity under which the underlying scripts execute. Currently those scripts run in the same user context as Jarvis, so they could access any file, network resource, or process available to that user if the script or its inputs are compromised.

A policy label is not an OS-level security boundary. The dispatcher must be complemented by an execution identity/sandbox that enforces read-only access at the operating-system level.

## 2. Options considered

### Option A — Dedicated low-privilege local Windows account (recommended for evaluation)

Create a dedicated local account (for example `AIONToolRunner`) with:

- Read & Execute only on the required tool scripts and read-only data roots.
- No Write/Delete/ChangePermissions on the workspace or control plane.
- A separate writable scratch directory only if a tool genuinely requires temporary output.
- No membership in Administrators, Backup Operators, or other privileged groups.
- Logon restrictions (deny interactive logon, batch/service logon only as required).
- Network egress controls where possible (Windows Firewall rules scoped to the account or host).

Execution models:

1. A small privileged broker/service runs the dispatcher under the restricted identity using `CreateProcessAsUser` / a scheduled task or service helper.
2. Node's dispatcher spawns a helper executable/service that creates the restricted process token. Native Node `child_process` does not natively support `CreateProcessWithTokenW`/`CreateProcessAsUser` without a helper or native module.
3. A Windows Scheduled Task running as the restricted account, triggered by the dispatcher with constrained arguments, would add latency and a separate operational surface; it must not allow arbitrary task/argument injection.

**Feasibility:** Medium-high. Requires administrator setup and a signed/controlled helper or service. The runtime dispatcher must be changed to invoke that boundary, and `run.mjs` must be able to pass stdin/collect stdout securely.

**Risks/blockers:** credential/secret handling for the service, profile/permission drift, helper must itself be protected from agent modification, and tool output/exit propagation must remain auditable.

### Option B — Restricted token / AppContainer / Windows Sandbox

Use a restricted token, AppContainer, or Windows Sandbox to constrain filesystem and network capabilities.

- AppContainer/restricted token requires native Windows APIs or a helper; Node has no built-in API for creating an AppContainer token.
- Windows Sandbox is useful for interactive tests but is not a lightweight, always-on service boundary for Jarvis tool calls.
- A job object can limit resources/processes but does not by itself enforce read-only filesystem access.

**Feasibility:** Medium for a native helper; low as a pure Node-only change.

### Option C — Separate VM or containerized runner

Run approved read-only tools in a dedicated VM/container with only read-only mounts of required data and no write mounts except an audited output channel.

**Feasibility:** Medium-long term. Strong isolation, but adds orchestration, data freshness, and operational complexity. Likely overkill for four local read-only tools unless later tools need stronger isolation.

### Option D — Policy-only controls (not sufficient for F7)

Keep the same user context and rely on `READ` metadata, code review, and tests. This is useful defense in depth but **does not satisfy F7** because a compromised script can still write or read anything the user can access.

## 3. Comparison

| Option | OS-enforced read-only | Network restriction | Implementation cost | Operational risk | F7 suitability |
|---|---|---|---|---|---|
| Current policy-only | No | No | None | High for certification | Not acceptable |
| Dedicated low-privilege account + broker/helper | Yes, via ACLs | Partial (firewall) | Medium-high | Medium | **Recommended evaluation path** |
| Restricted token / AppContainer | Strong | Strong | High (native helper) | Medium | Viable long-term |
| Separate VM/container | Strongest | Strongest | High | Medium-high | Future/strong isolation |
| Policy-only | No | No | None | High | Fails F7 |

## 4. Prerequisites before implementation

1. F1 admin-owned control plane and effective ACL verification must exist; otherwise the execution identity and control files are not trustworthy.
2. Define the exact read-only data roots each of the four tools needs (currently `aion/`, workspace docs, `ops/state`? clarify).
3. Decide how audit writes happen if the tool runner is read-only: the audit sink must be written by the protected dispatcher/service, not by the read-only tool identity.
4. Define a separate output channel so stdout/stderr and result digests remain captured by the dispatcher.
5. Build negative tests:
   - tool cannot write to workspace/control dirs,
   - tool cannot modify registry/audit,
   - tool cannot read an unauthorized canary path,
   - tool cannot open outbound network where prohibited,
   - dispatcher correctly reports tool output/exit codes/timeouts.
6. Protect the helper/service and its configuration from agent writes (same F1 boundary).

## 5. Recommendation

Treat **Option A (dedicated low-privilege local account with a protected helper/service)** as the primary candidate for a future isolated proof-of-concept, with AppContainer/restricted-token evaluation as a fallback if a native helper is acceptable.

Do **not** claim F7 closure from policy metadata or from the current 2,631-file snapshot. F7 remains **OPEN** until an OS-enforced execution identity/sandbox is implemented and negative-tested.

No OS-level changes were made in Stage 1B R3.
