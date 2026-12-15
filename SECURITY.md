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
- Registry integrity verified with a SHA-256 anchor before every execution; symlink/junction component checks on registry, hash file, and audit state/head.
- JSON Schema validation before spawn; unknown input fields rejected; bounded streaming stdin capped at 64 KiB.
- `READ` risk and `workspace.read` permission as policy checks only.
- Fixed executable mapping, fixed cwd, `shell: false`, argv arrays, sanitized environment.
- Owner-token audit locking with safer stale-lock recovery and foreign-lock protection; corrupted or missing audit state causes fail-closed rejection.
- Timeout process-tree termination with `taskkill` status/error checks, PID liveness verification, and post-kill grace handling; fault-injection tests confirm failures are not reported as verified.
- Bounded output buffering with a single termination attempt and explicit `OUTPUT_TOO_LARGE` failure.
- Redaction of sensitive audit input keys and token-like strings.

## Known limitations

These limitations are documented in detail in [`docs/STATUS.md`](docs/STATUS.md) and the Stage 1B R3 response.

- **F1 — OPEN:** registry, integrity anchor, and audit files are still in an agent-writable worktree path. Hash chains detect tampering but do not prevent it, and filesystem TOCTOU remains. An admin-owned control directory with restrictive ACLs is required for integration.
- **F2 — OPEN:** the live runtime does not yet enforce that all calls go through the dispatcher. Generic exec, direct script paths, and auto-index discovery can bypass it until a runtime execution policy is configured and tested.
- **F7 — OPEN:** the four tools run under the same Windows user context as Jarvis. `READ` / `workspace.read` does not enforce OS-level read-only access to filesystem, network, or other user-accessible resources. See the [F7 feasibility assessment](docs/audit/P1-F7-OS-READ-ONLY-FEASIBILITY-2026-12-15.md).
- **F4 — PARTIAL:** normal-path termination and `taskkill` failure injection are tested, but independent proof for all descendants/orphans remains pending.
- **F5 — PARTIAL:** ownership-aware locking prevents concurrent chain corruption and unsafe stale-lock removal, but the audit chain is not tamper-proof or independent/WORM; head-file compromise remains a residual risk.
- **F6 — PARTIAL:** bounded streaming stdin and directory-junction tests were added, but filesystem race/TOCTOU and exhaustive reparse-point coverage remain pending.
- The public self-contained test suite records 26/26 PASS; the private integration suite records 31/31 PASS but requires private workspace scripts not included in this repository.

## Secrets and public repository policy

No credentials, tokens, private keys, session data, or client records should ever be committed here. Local paths in audit reports have been replaced with placeholders. Do not add live configuration, `.env` files, secret stores, or internal workspace snapshots to this repository.
