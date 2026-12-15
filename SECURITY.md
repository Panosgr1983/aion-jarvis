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
- Registry integrity verified with a SHA-256 anchor before every execution.
- JSON Schema validation before spawn; unknown input fields rejected.
- `READ` risk and `workspace.read` permission only.
- Fixed executable mapping, fixed cwd, `shell: false`, argv arrays, sanitized environment.
- Audit preflight and hash-chained audit records; corrupted or missing audit state causes fail-closed rejection.
- Timeout process-tree termination with post-kill grace handling.
- Output cap with explicit `OUTPUT_TOO_LARGE` failure.
- Redaction of sensitive audit input keys and token-like strings.

## Known limitations

These limitations are documented in detail in [`docs/STATUS.md`](docs/STATUS.md) and the Stage 1B gap report.

- **F1 — PARTIAL:** registry, integrity anchor, and audit files are still in an agent-writable worktree path. Hash chains detect tampering but do not prevent it. An admin-owned control directory with restrictive ACLs is required for integration.
- **F2 — OPEN:** the live runtime does not yet enforce that all calls go through the dispatcher. Generic exec, direct script paths, and auto-index discovery can bypass it until a runtime execution policy is configured and tested.
- The audit chain is not yet a WORM/signed sink; head-file compromise remains a residual risk.
- The published test suite records host-specific results and requires private workspace scripts and fixtures not included in this repository.

## Secrets and public repository policy

No credentials, tokens, private keys, session data, or client records should ever be committed here. Local paths in audit reports have been replaced with placeholders. Do not add live configuration, `.env` files, secret stores, or internal workspace snapshots to this repository.
