# Security Policy

## Scope

This repository contains the isolated P1 allowlisted tool dispatcher, its explicit registry, tests, and sanitized audit documentation for the AION/Jarvis control plane. It is **not** the live Jarvis runtime and is not activated in production.

## Reporting a vulnerability

Please report security issues privately through GitHub's **Security → Report a vulnerability** flow for this repository. Do not open a public issue for a suspected vulnerability or include secrets, tokens, credentials, or personal data in a report.

Include:

- affected file and version/commit,
- a reproduction or a clear description of the failure mode,
- impact assessment,
- any suggested mitigation.

## Security properties implemented

- Four hardcoded approved tool IDs, also required in the explicit registry.
- Registry integrity verified with a SHA-256 anchor before every execution; symlink/junction component checks on registry, hash file, audit state, and control lock.
- JSON Schema validation before spawn; unknown fields rejected; bounded streaming stdin capped at 64 KiB with a 5-second stalled-input timeout.
- `READ` risk and `workspace.read` permission as policy checks only.
- Fixed executable mapping, fixed cwd, `shell: false`, argv arrays, sanitized environment.
- Owner-token audit locking with a short-lived control lock serializing stale recovery and verified release; foreign-owner locks are not removed; corrupted/missing audit state fails closed.
- Timeout process-tree termination with `taskkill` status/error checks, PID liveness verification, and post-kill grace; normal path tests 3 process levels; failure-injection confirms unverified failures are not misreported.
- Bounded output buffering with a single termination attempt and explicit `OUTPUT_TOO_LARGE`.
- Redaction of sensitive audit input keys and token-like strings.

## Known limitations

- **F1 — OPEN:** registry, integrity anchor, and audit files remain in an agent-writable worktree path. Hash chains detect tampering but do not prevent it; filesystem TOCTOU and external bypass of locks remain until an admin-owned control plane exists.
- **F2 — OPEN:** the live runtime does not enforce dispatcher-only execution; generic exec, direct scripts, and auto-index discovery can bypass it.
- **F7 — OPEN:** `READ` / `workspace.read` is policy metadata only; tools execute under the same Windows user context as Jarvis.
- **F4 — PARTIAL:** parent→child→grandchild termination and taskkill failure injection are tested, but independent OS-level proof for all descendants/orphans is pending.
- **F5 — PARTIAL:** control-lock serialization improves atomicity and multi-process tests pass, but the control lock's rare stale recovery still uses revalidated delete, and the audit sink is not independent/WORM; a protected audit service is required.
- **F6 — PARTIAL:** stalled timeout and directory-junction tests were added, but filesystem TOCTOU and file-symlink/exhaustive reparse coverage remain pending.
- Public suite: 28/28 PASS; private integration suite: 31/31 PASS (requires private workspace scripts).

## Secrets and public repository policy

No credentials, tokens, private keys, session data, or client records should ever be committed here. Local paths in audit reports have been replaced with placeholders. Do not add live configuration, `.env` files, secret stores, or internal workspace snapshots to this repository.
