# Changelog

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
- Published the 25-test dispatcher suite and fixture.
- Published sanitized implementation, readiness, hardening, and Stage 1B gap reports.
- Documented current status: F3–F6 closed (as initially reported); F1 partial; F2 open; integration **NOT READY**; no live activation.
