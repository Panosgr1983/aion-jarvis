#!/usr/bin/env node
/**
 * AION allowlisted tool dispatcher (P1 implementation, isolated dev branch).
 *
 * Usage:
 *   node ops/run.mjs <tool-id> [--input '<json>']
 *
 * Security contract:
 * - only APPROVED_IDS and matching entries in ops/registry/tool-registry.json
 * - JSON Schema validation before any spawn
 * - fixed executable and fixed workspace cwd
 * - spawn with shell:false and argv arrays
 * - permission/approval/fail-closed checks
 * - audit logging; if audit cannot be written, no tool is spawned
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const OPS_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(OPS_DIR, '..');
const REGISTRY_PATH = path.join(OPS_DIR, 'registry', 'tool-registry.json');
const REGISTRY_HASH_PATH = path.join(OPS_DIR, 'registry', 'tool-registry.sha256');
const AUDIT_PATH = path.join(OPS_DIR, 'state', 'tool-audit.jsonl');
const AUDIT_HEAD_PATH = path.join(OPS_DIR, 'state', 'tool-audit.head.json');
const AUDIT_LOCK_PATH = path.join(OPS_DIR, 'state', 'tool-audit.lock');
const AUDIT_CTL_LOCK_PATH = path.join(OPS_DIR, 'state', 'tool-audit.lock.ctl');
const AUDIT_GENESIS = 'GENESIS';
const AUDIT_LOCK_TIMEOUT_MS = 10000;
const AUDIT_CTL_TIMEOUT_MS = 2000;
const AUDIT_LOCK_STALE_MS = 10 * 60 * 1000;
const STDIN_TIMEOUT_MS = 5000;

const APPROVED_IDS = new Set([
  'aion.aion-search',
  'aion.verify',
  'aion.tool-registry.find',
  'aion.tools-index.check',
]);

const EXECUTABLES = {
  node: process.execPath,
  'powershell.exe': path.join(
    process.env.SystemRoot || 'C:\\Windows',
    'System32',
    'WindowsPowerShell',
    'v1.0',
    'powershell.exe',
  ),
};

const EXIT = {
  OK: 0,
  INVALID_ARGS: 2,
  DENIED: 3,
  APPROVAL_REQUIRED: 4,
  TIMEOUT: 5,
  TOOL_FAILED: 6,
  VALIDATION_FAILED: 7,
  REGISTRY_AUDIT: 8,
};

const MAX_OUTPUT_BYTES = 1024 * 1024;
const MAX_INPUT_BYTES = 64 * 1024;
const SENSITIVE_KEY = /(token|secret|password|passwd|api[_-]?key|authorization|credential)/i;
const SECRET_PATTERNS = [
  /sk-[A-Za-z0-9_-]{8,}/g,
  /sbp_[A-Za-z0-9]{8,}/g,
  /ghp_[A-Za-z0-9]{8,}/g,
  /github_pat_[A-Za-z0-9_]{8,}/g,
  /key_[A-Za-z0-9]{8,}/g,
];

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function redactString(value) {
  let out = String(value);
  for (const re of SECRET_PATTERNS) out = out.replace(re, '[REDACTED]');
  return out.length > 500 ? `${out.slice(0, 500)}...[truncated]` : out;
}

function redactValue(value, key = '') {
  if (SENSITIVE_KEY.test(key)) return '[REDACTED]';
  if (Array.isArray(value)) return value.map((item) => redactValue(item));
  if (isPlainObject(value)) {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = redactValue(v, k);
    return out;
  }
  if (typeof value === 'string') return redactString(value);
  return value;
}

function digestResult(stdout, stderr, exitCode) {
  return `sha256:${crypto
    .createHash('sha256')
    .update(String(stdout) + '\n' + String(stderr) + '\n' + String(exitCode))
    .digest('hex')}`;
}

function sanitizedEnv() {
  const allow = [
    'PATH', 'Path', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'USERPROFILE',
    'APPDATA', 'LOCALAPPDATA', 'COMSPEC', 'PATHEXT',
  ];
  const env = {};
  for (const key of allow) {
    if (typeof process.env[key] === 'string') env[key] = process.env[key];
  }
  return env;
}

let auditChain = { count: 0, lastHash: AUDIT_GENESIS };
let lockHeld = false;
let lockToken = null;

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function processAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === 'EPERM';
  }
}

function firstSymlinkComponent(target) {
  const rel = path.relative(ROOT, target);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return false;
  let current = ROOT;
  for (const part of rel.split(path.sep)) {
    current = path.join(current, part);
    try {
      if (fs.lstatSync(current).isSymbolicLink()) return true;
    } catch (error) {
      if (error?.code === 'ENOENT') return false;
      return true;
    }
  }
  return false;
}

function readStdinLimited(maxBytes, timeoutMs) {
  return new Promise((resolve) => {
    let settled = false;
    let timer = null;
    let total = 0;
    const chunks = [];
    const finish = (result) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      try { process.stdin.destroy(); } catch {}
      resolve(result);
    };
    timer = setTimeout(() => {
      finish({ error: `Stdin read timed out after ${timeoutMs}ms.` });
    }, timeoutMs);
    process.stdin.on('data', (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        finish({ tooLarge: true });
        return;
      }
      chunks.push(chunk);
    });
    process.stdin.on('end', () => finish({ raw: Buffer.concat(chunks, total).toString('utf8') }));
    process.stdin.on('error', (error) => finish({ error: `Could not read stdin: ${error.message}` }));
    process.stdin.resume();
  });
}

function validStateDir() {
  const dir = path.dirname(AUDIT_PATH);
  if (firstSymlinkComponent(dir)) return false;
  try {
    const st = fs.lstatSync(dir);
    return st.isDirectory() && !st.isSymbolicLink();
  } catch {
    return false;
  }
}

function acquireControlLock() {
  const startedAt = Date.now();
  while (true) {
    const token = crypto.randomUUID();
    try {
      const fd = fs.openSync(AUDIT_CTL_LOCK_PATH, 'wx');
      try {
        fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, ts: Date.now(), token }), 'utf8');
      } finally {
        fs.closeSync(fd);
      }
      return { ok: true, token };
    } catch (error) {
      if (error?.code !== 'EEXIST') return { ok: false, error: 'AUDIT_LOCK_FAILED' };
      let reclaimed = false;
      try {
        const st = fs.lstatSync(AUDIT_CTL_LOCK_PATH);
        if (st.isSymbolicLink()) return { ok: false, error: 'AUDIT_LOCK_FAILED' };
        const info = JSON.parse(fs.readFileSync(AUDIT_CTL_LOCK_PATH, 'utf8'));
        if (
          info &&
          Number.isInteger(info.pid) &&
          info.pid > 0 &&
          typeof info.token === 'string' &&
          !processAlive(info.pid)
        ) {
          const current = JSON.parse(fs.readFileSync(AUDIT_CTL_LOCK_PATH, 'utf8'));
          if (current && current.pid === info.pid && current.token === info.token && !processAlive(current.pid)) {
            fs.rmSync(AUDIT_CTL_LOCK_PATH, { force: true });
            reclaimed = true;
          }
        }
      } catch {
        // Control lock is changing or unreadable; retry until timeout.
      }
      if (reclaimed) continue;
      if (Date.now() - startedAt >= AUDIT_CTL_TIMEOUT_MS) return { ok: false, error: 'AUDIT_LOCK_TIMEOUT' };
      sleepSync(25);
    }
  }
}

function releaseControlLock(token) {
  try {
    const current = JSON.parse(fs.readFileSync(AUDIT_CTL_LOCK_PATH, 'utf8'));
    if (current && current.pid === process.pid && current.token === token) {
      fs.rmSync(AUDIT_CTL_LOCK_PATH, { force: true });
    }
  } catch {
    // Never remove a control lock that cannot be proven to belong to this process.
  }
}

function acquireAuditLock() {
  const stateDir = path.dirname(AUDIT_PATH);
  if (firstSymlinkComponent(stateDir)) return { ok: false, error: 'AUDIT_UNAVAILABLE' };
  try {
    if (!fs.existsSync(stateDir)) {
      fs.mkdirSync(stateDir, { recursive: true });
    } else if (!validStateDir()) {
      return { ok: false, error: 'AUDIT_UNAVAILABLE' };
    }
  } catch {
    return { ok: false, error: 'AUDIT_UNAVAILABLE' };
  }
  const startedAt = Date.now();
  while (true) {
    const token = crypto.randomUUID();
    try {
      const fd = fs.openSync(AUDIT_LOCK_PATH, 'wx');
      try {
        fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, ts: Date.now(), token }), 'utf8');
      } finally {
        fs.closeSync(fd);
      }
      lockHeld = true;
      lockToken = token;
      return { ok: true };
    } catch (error) {
      if (error?.code !== 'EEXIST') return { ok: false, error: 'AUDIT_LOCK_FAILED' };
      try {
        if (fs.lstatSync(AUDIT_LOCK_PATH).isSymbolicLink()) return { ok: false, error: 'AUDIT_LOCK_FAILED' };
      } catch (statError) {
        if (statError?.code === 'ENOENT') continue;
        return { ok: false, error: 'AUDIT_LOCK_FAILED' };
      }
      let stale = false;
      let staleSnapshot = null;
      try {
        const raw = fs.readFileSync(AUDIT_LOCK_PATH, 'utf8');
        let info = null;
        try { info = JSON.parse(raw); } catch {}
        if (info && Number.isInteger(info.pid) && info.pid > 0 && typeof info.token === 'string') {
          if (!processAlive(info.pid)) {
            stale = true;
            staleSnapshot = { pid: info.pid, token: info.token };
          }
        } else {
          let stat = null;
          try { stat = fs.lstatSync(AUDIT_LOCK_PATH); } catch {}
          if (stat && Date.now() - stat.mtimeMs > AUDIT_LOCK_STALE_MS) stale = true;
        }
      } catch {
        // Lock vanished, is unreadable, or is changing; retry until timeout.
      }
      if (stale) {
        const ctl = acquireControlLock();
        if (!ctl.ok) {
          if (Date.now() - startedAt >= AUDIT_LOCK_TIMEOUT_MS) return { ok: false, error: ctl.error };
          sleepSync(25);
          continue;
        }
        try {
          let reclaim = false;
          if (staleSnapshot) {
            const current = JSON.parse(fs.readFileSync(AUDIT_LOCK_PATH, 'utf8'));
            if (
              current &&
              current.pid === staleSnapshot.pid &&
              current.token === staleSnapshot.token &&
              !processAlive(current.pid)
            ) {
              reclaim = true;
            }
          } else {
            const stat = fs.lstatSync(AUDIT_LOCK_PATH);
            const raw = fs.readFileSync(AUDIT_LOCK_PATH, 'utf8');
            let info = null;
            try { info = JSON.parse(raw); } catch {}
            if (!info && Date.now() - stat.mtimeMs > AUDIT_LOCK_STALE_MS) reclaim = true;
          }
          if (reclaim) fs.rmSync(AUDIT_LOCK_PATH, { force: true });
        } catch {
          // Another contender changed the lock; re-evaluate on the next iteration.
        } finally {
          releaseControlLock(ctl.token);
        }
        continue;
      }
      if (Date.now() - startedAt >= AUDIT_LOCK_TIMEOUT_MS) {
        return { ok: false, error: 'AUDIT_LOCK_TIMEOUT' };
      }
      sleepSync(50);
    }
  }
}

function releaseAuditLock() {
  if (!lockHeld) return;
  const token = lockToken;
  lockHeld = false;
  lockToken = null;
  const ctl = acquireControlLock();
  if (!ctl.ok) return;
  try {
    const current = JSON.parse(fs.readFileSync(AUDIT_LOCK_PATH, 'utf8'));
    if (current && current.pid === process.pid && current.token === token) {
      fs.rmSync(AUDIT_LOCK_PATH, { force: true });
    }
  } catch {
    // Never remove a lock that cannot be proven to belong to this process.
  } finally {
    releaseControlLock(ctl.token);
  }
}

function auditRecordHash(record) {
  const base = {
    seq: record.seq,
    ts: record.ts,
    prevHash: record.prevHash,
    toolId: record.toolId,
    argsRedacted: record.argsRedacted,
    durationMs: record.durationMs,
    exitCode: record.exitCode,
    error: record.error,
    toolExitCode: record.toolExitCode,
    resultDigest: record.resultDigest,
  };
  return crypto.createHash('sha256').update(JSON.stringify(base)).digest('hex');
}

function verifyAuditChain() {
  if (!validStateDir()) return { ok: false, error: 'AUDIT_UNAVAILABLE' };
  let lines = [];
  if (fs.existsSync(AUDIT_PATH)) {
    let st;
    try { st = fs.lstatSync(AUDIT_PATH); } catch { return { ok: false, error: 'AUDIT_UNAVAILABLE' }; }
    if (st.isSymbolicLink()) return { ok: false, error: 'AUDIT_INTEGRITY_FAILED' };
    if (!st.isFile()) return { ok: false, error: 'AUDIT_UNAVAILABLE' };
    lines = fs.readFileSync(AUDIT_PATH, 'utf8').split(/\r?\n/).filter(Boolean);
  }
  let prevHash = AUDIT_GENESIS;
  let seq = 0;
  for (const line of lines) {
    let record;
    try { record = JSON.parse(line); } catch { return { ok: false, error: 'AUDIT_INTEGRITY_FAILED' }; }
    if (record.seq !== seq + 1 || record.prevHash !== prevHash) return { ok: false, error: 'AUDIT_INTEGRITY_FAILED' };
    if (auditRecordHash(record) !== record.recordHash) return { ok: false, error: 'AUDIT_INTEGRITY_FAILED' };
    prevHash = record.recordHash;
    seq++;
  }
  let head = null;
  if (fs.existsSync(AUDIT_HEAD_PATH)) {
    let st;
    try { st = fs.lstatSync(AUDIT_HEAD_PATH); } catch { return { ok: false, error: 'AUDIT_INTEGRITY_FAILED' }; }
    if (st.isSymbolicLink() || !st.isFile()) return { ok: false, error: 'AUDIT_INTEGRITY_FAILED' };
    try { head = JSON.parse(fs.readFileSync(AUDIT_HEAD_PATH, 'utf8')); } catch { return { ok: false, error: 'AUDIT_INTEGRITY_FAILED' }; }
  }
  if (head) {
    if (!Number.isInteger(head.count) || typeof head.lastHash !== 'string') return { ok: false, error: 'AUDIT_INTEGRITY_FAILED' };
    if (head.count !== seq || head.lastHash !== prevHash) return { ok: false, error: 'AUDIT_INTEGRITY_FAILED' };
  } else if (seq > 0) {
    return { ok: false, error: 'AUDIT_INTEGRITY_FAILED' };
  }
  auditChain = { count: seq, lastHash: prevHash };
  return { ok: true };
}

function ensureAudit() {
  try {
    if (!validStateDir()) return { ok: false, error: 'AUDIT_UNAVAILABLE' };
    const checked = verifyAuditChain();
    if (!checked.ok) return checked;
    if (!fs.existsSync(AUDIT_PATH)) {
      const fd = fs.openSync(AUDIT_PATH, 'a');
      fs.closeSync(fd);
    }
    if (!fs.existsSync(AUDIT_HEAD_PATH)) {
      fs.writeFileSync(AUDIT_HEAD_PATH, JSON.stringify({ count: 0, lastHash: AUDIT_GENESIS }), 'utf8');
    }
    const fd = fs.openSync(AUDIT_PATH, 'a');
    fs.closeSync(fd);
    return { ok: true };
  } catch {
    return { ok: false, error: 'AUDIT_UNAVAILABLE' };
  }
}

function writeAudit(record) {
  try {
    const seq = auditChain.count + 1;
    const prevHash = auditChain.lastHash;
    const ts = record.ts || new Date().toISOString();
    const base = {
      seq,
      ts,
      prevHash,
      toolId: record.toolId ?? null,
      argsRedacted: record.argsRedacted ?? null,
      durationMs: record.durationMs ?? 0,
      exitCode: record.exitCode ?? null,
      error: record.error ?? null,
      toolExitCode: record.toolExitCode ?? null,
      resultDigest: record.resultDigest ?? null,
    };
    const chained = { ...base, recordHash: auditRecordHash(base) };
    fs.appendFileSync(AUDIT_PATH, `${JSON.stringify(chained)}\n`, 'utf8');
    fs.writeFileSync(AUDIT_HEAD_PATH, JSON.stringify({ count: seq, lastHash: chained.recordHash }), 'utf8');
    auditChain = { count: seq, lastHash: chained.recordHash };
    return true;
  } catch {
    return false;
  }
}

function finish(payload, exitCode) {
  releaseAuditLock();
  process.stdout.write(`${JSON.stringify(payload)}\n`);
  process.exit(exitCode);
}

function fail(toolId, input, startedAt, error, message, exitCode, extra = {}) {
  const record = {
    ts: new Date().toISOString(),
    toolId: toolId || null,
    argsRedacted: redactValue(input ?? null),
    durationMs: Date.now() - startedAt,
    exitCode,
    error,
    toolExitCode: extra.toolExitCode ?? null,
    resultDigest: extra.resultDigest ?? null,
  };
  if (!writeAudit(record)) {
    finish({ ok: false, error: 'AUDIT_UNAVAILABLE', message: 'Audit log could not be written; execution rejected.' }, EXIT.REGISTRY_AUDIT);
  }
  finish({ ok: false, toolId: toolId || null, error, message, ...extra }, exitCode);
}

async function parseCli(argv) {
  const toolId = argv.length > 0 && !argv[0].startsWith('--') ? argv[0] : null;
  const rest = argv.slice(toolId ? 1 : 0);
  if (!toolId) {
    return { toolId: null, input: {}, error: 'Usage: node ops/run.mjs <tool-id> --stdin' };
  }
  if (rest.length !== 1 || rest[0] !== '--stdin') {
    return { toolId, input: null, error: 'Input must be a JSON object on stdin via --stdin; arbitrary arguments are forbidden.' };
  }
  const inputRead = await readStdinLimited(MAX_INPUT_BYTES, STDIN_TIMEOUT_MS);
  if (inputRead.tooLarge) {
    return { toolId, input: null, error: `Input exceeds ${MAX_INPUT_BYTES} bytes.` };
  }
  if (inputRead.error) {
    return { toolId, input: null, error: inputRead.error };
  }
  const raw = inputRead.raw;
  try {
    const parsed = JSON.parse(raw);
    if (!isPlainObject(parsed)) return { toolId, input: null, error: 'Input must be a JSON object.' };
    return { toolId, input: parsed };
  } catch (error) {
    return { toolId, input: null, error: `Malformed JSON: ${error.message}` };
  }
}

function isInsideOps(rel) {
  try {
    const base = fs.realpathSync(path.join(ROOT, 'ops'));
    const real = fs.realpathSync(path.resolve(ROOT, rel));
    return real === base || real.startsWith(base + path.sep);
  } catch {
    return false;
  }
}

function validBaseArgv(executable, argv) {
  if (!Array.isArray(argv) || argv.length === 0) return false;
  if (!argv.every((arg) => typeof arg === 'string' && arg.length > 0 && arg.length < 500)) return false;
  if (argv.some((arg) => /[\0\r\n|&;<>`]/.test(arg))) return false;
  if (argv.some((arg) => /^[A-Za-z]:[\\/]/.test(arg) || arg.startsWith('/') || arg.startsWith('\\\\'))) return false;
  if (argv.some((arg) => arg.split(/[\\/]/).includes('..'))) return false;
  for (const arg of argv) {
    if (arg.startsWith('ops/') && !isInsideOps(arg)) return false;
  }
  if (executable === 'node') {
    if (!argv[0].startsWith('ops/')) return false;
  }
  if (executable === 'powershell.exe') {
    const fileIndex = argv.indexOf('-File');
    if (fileIndex < 0 || !argv[fileIndex + 1]?.startsWith('ops/')) return false;
    if (argv.some((arg) => /^-(command|encodedcommand|executionpolicy)$/i.test(arg))) return false;
    if (!argv.includes('-NoProfile')) return false;
  }
  return true;
}

function validInputArgs(inputArgs) {
  if (!Array.isArray(inputArgs)) return false;
  const names = new Set();
  let positionalCount = 0;
  for (const entry of inputArgs) {
    if (!isPlainObject(entry)) return false;
    if (typeof entry.name !== 'string' || !entry.name || names.has(entry.name)) return false;
    names.add(entry.name);
    if (!['string', 'integer', 'boolean'].includes(entry.type)) return false;
    if (entry.positional) {
      positionalCount++;
      if (entry.type === 'boolean' || positionalCount > 1) return false;
    } else {
      if (typeof entry.flag !== 'string' || !entry.flag.startsWith('-')) return false;
    }
  }
  return true;
}

function loadRegistry() {
  if (firstSymlinkComponent(REGISTRY_PATH)) return { error: 'REGISTRY_INVALID' };
  if (firstSymlinkComponent(REGISTRY_HASH_PATH)) return { error: 'REGISTRY_INTEGRITY_FAILED' };
  let raw;
  try {
    const st = fs.lstatSync(REGISTRY_PATH);
    if (st.isSymbolicLink() || !st.isFile()) return { error: 'REGISTRY_INVALID' };
    raw = fs.readFileSync(REGISTRY_PATH, 'utf8');
  } catch {
    return { error: 'REGISTRY_UNAVAILABLE' };
  }
  let expectedHash;
  try {
    const st = fs.lstatSync(REGISTRY_HASH_PATH);
    if (st.isSymbolicLink() || !st.isFile()) return { error: 'REGISTRY_INTEGRITY_FAILED' };
    expectedHash = fs.readFileSync(REGISTRY_HASH_PATH, 'utf8').trim().toLowerCase();
  } catch {
    return { error: 'REGISTRY_INTEGRITY_FAILED' };
  }
  const actualHash = crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
  if (!/^[a-f0-9]{64}$/.test(expectedHash) || actualHash !== expectedHash) {
    return { error: 'REGISTRY_INTEGRITY_FAILED' };
  }
  let registry;
  try {
    registry = JSON.parse(raw);
  } catch {
    return { error: 'REGISTRY_INVALID' };
  }
  if (!isPlainObject(registry) || !Array.isArray(registry.tools) || !isPlainObject(registry.policy)) {
    return { error: 'REGISTRY_INVALID' };
  }
  if (!Array.isArray(registry.policy.allowedPermissions) || !Array.isArray(registry.policy.allowedRisk)) {
    return { error: 'REGISTRY_INVALID' };
  }
  const ids = new Set();
  for (const tool of registry.tools) {
    if (!isPlainObject(tool) || typeof tool.id !== 'string' || !APPROVED_IDS.has(tool.id) || ids.has(tool.id)) {
      return { error: 'REGISTRY_INVALID' };
    }
    ids.add(tool.id);
    if (!['READ'].includes(tool.risk)) return { error: 'REGISTRY_INVALID' };
    if (!Array.isArray(tool.permissions) || !tool.permissions.every((p) => typeof p === 'string')) {
      return { error: 'REGISTRY_INVALID' };
    }
    if (typeof tool.requiresApproval !== 'boolean' || tool.audit !== true) return { error: 'REGISTRY_INVALID' };
    if (!Object.prototype.hasOwnProperty.call(EXECUTABLES, tool.executable) || tool.cwd !== 'workspace') {
      return { error: 'REGISTRY_INVALID' };
    }
    if (!validBaseArgv(tool.executable, tool.argv) || !validInputArgs(tool.inputArgs)) {
      return { error: 'REGISTRY_INVALID' };
    }
    if (!isPlainObject(tool.inputSchema) || !Number.isInteger(tool.timeoutMs) || tool.timeoutMs <= 0 || tool.timeoutMs > 120000) {
      return { error: 'REGISTRY_INVALID' };
    }
  }
  return { registry };
}

function validateSchema(schema, value, at = '$') {
  if (value === undefined) {
    if (schema && Object.prototype.hasOwnProperty.call(schema, 'default')) {
      return { ok: true, value: schema.default };
    }
    return { ok: true, value: undefined };
  }
  if (!isPlainObject(schema)) return { ok: false, error: `${at}: invalid schema` };
  const type = schema.type;
  if (type === 'object') {
    if (!isPlainObject(value)) return { ok: false, error: `${at}: must be an object` };
    const out = {};
    const props = isPlainObject(schema.properties) ? schema.properties : {};
    for (const key of schema.required || []) {
      if (!Object.prototype.hasOwnProperty.call(value, key)) return { ok: false, error: `${at}.${key}: required` };
    }
    for (const key of Object.keys(value)) {
      if (!Object.prototype.hasOwnProperty.call(props, key)) {
        if (schema.additionalProperties === false) return { ok: false, error: `${at}.${key}: unknown field` };
      }
    }
    for (const [key, sub] of Object.entries(props)) {
      const res = validateSchema(sub, value[key], `${at}.${key}`);
      if (!res.ok) return res;
      if (res.value !== undefined) out[key] = res.value;
    }
    return { ok: true, value: out };
  }
  if (type === 'string') {
    if (typeof value !== 'string') return { ok: false, error: `${at}: must be a string` };
    if (typeof schema.minLength === 'number' && value.length < schema.minLength) return { ok: false, error: `${at}: too short` };
    if (typeof schema.maxLength === 'number' && value.length > schema.maxLength) return { ok: false, error: `${at}: too long` };
    if (schema.pattern) {
      try {
        if (!new RegExp(schema.pattern).test(value)) return { ok: false, error: `${at}: pattern mismatch` };
      } catch {
        return { ok: false, error: `${at}: invalid pattern` };
      }
    }
    return { ok: true, value };
  }
  if (type === 'integer') {
    if (!Number.isInteger(value)) return { ok: false, error: `${at}: must be an integer` };
    if (typeof schema.minimum === 'number' && value < schema.minimum) return { ok: false, error: `${at}: below minimum` };
    if (typeof schema.maximum === 'number' && value > schema.maximum) return { ok: false, error: `${at}: above maximum` };
    return { ok: true, value };
  }
  if (type === 'boolean') {
    if (typeof value !== 'boolean') return { ok: false, error: `${at}: must be a boolean` };
    return { ok: true, value };
  }
  return { ok: false, error: `${at}: unsupported schema type` };
}

function buildArgv(tool, input) {
  const argv = [...tool.argv];
  for (const map of tool.inputArgs || []) {
    const value = input[map.name];
    if (value === undefined) continue;
    if (map.type === 'boolean') {
      if (value === true) argv.push(map.flag);
      continue;
    }
    if (map.positional) {
      argv.push(String(value));
      continue;
    }
    argv.push(map.flag, String(value));
  }
  return argv;
}

function terminateTree(pid) {
  if (!pid) return { attempted: false, ok: false, status: null, error: 'NO_PID' };
  let result;
  try {
    result = spawnSync('taskkill.exe', ['/PID', String(pid), '/T', '/F'], {
      windowsHide: true,
      stdio: 'ignore',
      timeout: 10000,
    });
  } catch (error) {
    return { attempted: true, ok: false, status: null, error: error?.message || String(error) };
  }
  if (result.error) {
    return { attempted: true, ok: false, status: result.status ?? null, error: result.error.message };
  }
  const status = typeof result.status === 'number' ? result.status : null;
  const ok = status === 0 || status === 128;
  return { attempted: true, ok, status, error: ok ? null : `taskkill exited ${status}` };
}

function runTool(tool, input) {
  return new Promise((resolve) => {
    const executable = EXECUTABLES[tool.executable];
    const argv = buildArgv(tool, input);
    let stdout = '';
    let stderr = '';
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let settled = false;
    let timedOut = false;
    let outputTooLarge = false;
    let termination = null;
    let killAttempted = false;
    let child;
    let timer = null;
    let graceTimer = null;
    const finishRun = (result) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (graceTimer) clearTimeout(graceTimer);
      resolve(result);
    };
    const verifyTermination = () => {
      if (!termination) return;
      termination.parentAlive = processAlive(child?.pid);
      termination.verified = Boolean(termination.ok && termination.parentAlive === false);
    };
    const requestTermination = () => {
      if (killAttempted) return;
      killAttempted = true;
      termination = terminateTree(child?.pid);
    };
    const startGrace = () => {
      if (graceTimer) return;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      graceTimer = setTimeout(() => {
        verifyTermination();
        finishRun({
          code: null,
          signal: outputTooLarge ? 'OUTPUT_TOO_LARGE' : 'TIMEOUT',
          stdout,
          stderr,
          timedOut,
          outputTooLarge,
          termination,
        });
      }, 2000);
    };
    const onData = (streamName, chunk) => {
      if (settled || outputTooLarge) return;
      const size = chunk.length;
      if (stdoutBytes + stderrBytes + size > MAX_OUTPUT_BYTES) {
        outputTooLarge = true;
        requestTermination();
        startGrace();
        return;
      }
      if (streamName === 'stdout') {
        stdout += chunk.toString('utf8');
        stdoutBytes += size;
      } else {
        stderr += chunk.toString('utf8');
        stderrBytes += size;
      }
    };

    try {
      child = spawn(executable, argv, {
        cwd: ROOT,
        shell: false,
        windowsHide: true,
        env: sanitizedEnv(),
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (error) {
      finishRun({ spawnError: error.message });
      return;
    }

    timer = setTimeout(() => {
      if (settled) return;
      timedOut = true;
      requestTermination();
      startGrace();
    }, tool.timeoutMs);

    child.stdout.on('data', (chunk) => onData('stdout', chunk));
    child.stderr.on('data', (chunk) => onData('stderr', chunk));
    child.on('error', (error) => {
      finishRun({ spawnError: error.message });
    });
    child.on('close', (code, signal) => {
      if (termination) verifyTermination();
      finishRun({ code, signal, stdout, stderr, timedOut, outputTooLarge, termination });
    });
  });
}

async function main() {
  const startedAt = Date.now();
  const parsed = await parseCli(process.argv.slice(2));
  const toolId = parsed.toolId;

  const lock = acquireAuditLock();
  if (!lock.ok) {
    finish({ ok: false, error: lock.error, message: 'Audit lock could not be acquired; execution rejected.' }, EXIT.REGISTRY_AUDIT);
  }

  const auditReady = ensureAudit();
  if (!auditReady.ok) {
    finish({ ok: false, error: auditReady.error, message: 'Audit log is unavailable or integrity check failed; execution rejected.' }, EXIT.REGISTRY_AUDIT);
  }

  if (parsed.error) {
    fail(toolId, parsed.input, startedAt, 'INVALID_ARGS', parsed.error, EXIT.INVALID_ARGS);
  }

  const loaded = loadRegistry();
  if (loaded.error) {
    fail(toolId, parsed.input, startedAt, loaded.error, 'Registry is missing or invalid; execution rejected.', EXIT.REGISTRY_AUDIT);
  }
  const registry = loaded.registry;
  const tool = registry.tools.find((candidate) => candidate.id === toolId);
  if (!tool) {
    fail(toolId, parsed.input, startedAt, 'TOOL_NOT_FOUND', 'Tool ID is not allowlisted.', EXIT.INVALID_ARGS);
  }

  if (tool.requiresApproval) {
    fail(toolId, parsed.input, startedAt, 'APPROVAL_REQUIRED', 'Tool requires explicit approval.', EXIT.APPROVAL_REQUIRED);
  }
  if (!registry.policy.allowedRisk.includes(tool.risk)) {
    fail(toolId, parsed.input, startedAt, 'PERMISSION_DENIED', 'Tool risk is not allowed by policy.', EXIT.DENIED);
  }
  const allowedPermissions = new Set(registry.policy.allowedPermissions);
  if (!tool.permissions.every((permission) => allowedPermissions.has(permission))) {
    fail(toolId, parsed.input, startedAt, 'PERMISSION_DENIED', 'Tool requests a permission not allowed by policy.', EXIT.DENIED);
  }

  const validated = validateSchema(tool.inputSchema, parsed.input);
  if (!validated.ok) {
    fail(toolId, parsed.input, startedAt, 'INVALID_ARGS', validated.error, EXIT.INVALID_ARGS);
  }

  const result = await runTool(tool, validated.value);
  const durationMs = Date.now() - startedAt;

  if (!result || result.spawnError) {
    fail(toolId, validated.value, startedAt, 'TOOL_FAILED', result?.spawnError || 'Spawn failed.', EXIT.TOOL_FAILED);
  }
  if (result.timedOut) {
    const record = {
      ts: new Date().toISOString(),
      toolId,
      argsRedacted: redactValue(validated.value),
      durationMs,
      exitCode: EXIT.TIMEOUT,
      error: 'TIMEOUT',
      toolExitCode: null,
      resultDigest: digestResult(result.stdout, result.stderr, null),
    };
    if (!writeAudit(record)) {
      finish({ ok: false, toolId, error: 'AUDIT_UNAVAILABLE', message: 'Audit log could not be written; execution rejected.' }, EXIT.REGISTRY_AUDIT);
    }
    finish({ ok: false, toolId, error: 'TIMEOUT', message: `Tool exceeded timeout (${tool.timeoutMs}ms).`, stdout: result.stdout, stderr: result.stderr, durationMs, terminationVerified: result.termination?.verified === true }, EXIT.TIMEOUT);
  }

  if (result.outputTooLarge) {
    const record = {
      ts: new Date().toISOString(),
      toolId,
      argsRedacted: redactValue(validated.value),
      durationMs,
      exitCode: EXIT.VALIDATION_FAILED,
      error: 'OUTPUT_TOO_LARGE',
      toolExitCode: null,
      resultDigest: digestResult(result.stdout, result.stderr, null),
    };
    if (!writeAudit(record)) {
      finish({ ok: false, toolId, error: 'AUDIT_UNAVAILABLE', message: 'Audit log could not be written; execution rejected.' }, EXIT.REGISTRY_AUDIT);
    }
    finish({ ok: false, toolId, error: 'OUTPUT_TOO_LARGE', message: `Tool output exceeded ${MAX_OUTPUT_BYTES} bytes.`, durationMs, terminationVerified: result.termination?.verified === true }, EXIT.VALIDATION_FAILED);
  }

  const toolExitCode = typeof result.code === 'number' ? result.code : null;
  const ok = toolExitCode === 0;
  const error = ok ? null : 'TOOL_EXIT_NONZERO';
  const exitCode = ok ? EXIT.OK : EXIT.TOOL_FAILED;
  const record = {
    ts: new Date().toISOString(),
    toolId,
    argsRedacted: redactValue(validated.value),
    durationMs,
    exitCode,
    error,
    toolExitCode,
    resultDigest: digestResult(result.stdout, result.stderr, toolExitCode),
  };
  if (!writeAudit(record)) {
    finish({ ok: false, toolId, error: 'AUDIT_UNAVAILABLE', message: 'Audit log could not be written; execution rejected.' }, EXIT.REGISTRY_AUDIT);
  }
  finish({
    ok,
    toolId,
    error,
    exitCode,
    toolExitCode,
    durationMs,
    stdout: result.stdout,
    stderr: result.stderr,
  }, exitCode);
}

main().catch((error) => {
  finish({ ok: false, error: 'TOOL_FAILED', message: error?.message || String(error) }, EXIT.TOOL_FAILED);
});
