# Changelog

## 2026-12-15 — Stage 1B R3 reliability & resource hardening

- F6: replaced full stdin read with bounded streaming read (16 KiB chunks, stop immediately above 64 KiB); added no-EOF streaming test.
- F5: added per-process lock tokens, ownership-verified release, revalidated dead-owner stale recovery, and no age-only reclaim of live-owner locks.
- F4: added taskkill failure-injection test confirming `terminationVerified: false` on failure.
- F6: added registry and audit-state directory junction tests and symlink-component checks before registry/hash/audit use.
- Added F7 OS-level read-only feasibility assessment (no OS/ACL/account changes).
- Private/workspace suite 31/31 PASS; public self-contained suite 26/26 PASS; real approved tools 4/4 exit 0.
- Status remains **NOT READY**: F1/F2/F7 OPEN; F4/F5/F6 PARTIAL; no activation.

## 2026-12-15 — Independent review response (R2)

- Accepted independent review findings for commit `617e2f4`: F1 OPEN, F2 OPEN, F4/F5/F6 PARTIAL, F7 NEW OPEN.
- F4: added `taskkill` status/error checks, PID liveness verification, `terminationVerified`, single termination attempt, and parent/child process-tree test.
- F5: added exclusive audit lock with stale-lock recovery and a public concurrency test; audit remains non-WORM/PARTIAL.
- F6: bounded output buffering, stdin 64 KiB limit, earlier registry symlink check, hash-file and audit state/head symlink checks; dedicated symlink fixtures pending.
- Test harness now uses explicit `--stdin` calls; private/workspace suite 26/26 PASS.
- Added public self-contained security suite (`test-dispatcher-public.mjs`) with 19/19 PASS.
- Re-ran the four approved tools through the updated dispatcher: 4/4 exit 0.
- Documented F7 (no OS-level read-only enforcement) and updated status to **NOT READY**; no activation.

## 2026-12-15 — Initial public release

- Published the isolated P1 allowlisted tool dispatcher (`ops/run.mjs`).
- Published the explicit four-tool registry and SHA-256 integrity anchor.
- Published the dispatcher test suite and fixture.
- Published sanitized implementation, readiness, hardening, and Stage 1B gap reports.
- Documented status: integration **NOT READY**; no live activation.
