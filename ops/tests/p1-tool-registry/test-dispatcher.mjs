import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '../../..');
const TMP_ROOT = path.join(HERE, '.tmp');
const results = [];

function log(...args) {
  console.log(...args);
}

function test(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
    log(`PASS ${name}`);
  } catch (error) {
    results.push({ name, ok: false, error: error.message });
    log(`FAIL ${name}: ${error.message}`);
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function copyFile(rel, fixture, targetRel = rel) {
  const src = path.join(REPO_ROOT, rel);
  const dst = path.join(fixture, targetRel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
  return dst;
}

function makeFixture(prefix, mutate = null) {
  fs.mkdirSync(TMP_ROOT, { recursive: true });
  const fixture = fs.mkdtempSync(path.join(TMP_ROOT, `${prefix}-`));
  fs.mkdirSync(path.join(fixture, 'ops', 'registry'), { recursive: true });
  fs.mkdirSync(path.join(fixture, 'ops', 'state'), { recursive: true });
  for (const rel of [
    'ops/run.mjs',
    'ops/registry/tool-registry.json',
    'ops/registry/tool-registry.sha256',
    'ops/aion-search.ps1',
    'ops/verify.mjs',
    'ops/tool-registry.mjs',
    'ops/tools-index.mjs',
  ]) copyFile(rel, fixture);
  fs.cpSync(path.join(REPO_ROOT, 'ops', 'lib'), path.join(fixture, 'ops', 'lib'), { recursive: true });
  copyFile('ops/tests/p1-tool-registry/fixtures/marker.mjs', fixture);
  if (mutate) mutate(fixture);
  return fixture;
}

function registryPath(fixture) {
  return path.join(fixture, 'ops', 'registry', 'tool-registry.json');
}

function readRegistry(fixture) {
  return JSON.parse(fs.readFileSync(registryPath(fixture), 'utf8'));
}

function registryHashPath(fixture) {
  return path.join(fixture, 'ops', 'registry', 'tool-registry.sha256');
}

function writeRegistry(fixture, registry) {
  const raw = JSON.stringify(registry, null, 2);
  fs.writeFileSync(registryPath(fixture), raw, 'utf8');
  fs.writeFileSync(registryHashPath(fixture), crypto.createHash('sha256').update(raw, 'utf8').digest('hex'), 'ascii');
}

function updateRegistryHash(fixture) {
  const raw = fs.readFileSync(registryPath(fixture), 'utf8');
  fs.writeFileSync(registryHashPath(fixture), crypto.createHash('sha256').update(raw, 'utf8').digest('hex'), 'ascii');
}

function markerFixture(prefix, mode = 'write', mutateTool = null, timeoutMs = null) {
  return makeFixture(prefix, (fixture) => {
    const registry = readRegistry(fixture);
    const tool = registry.tools.find((entry) => entry.id === 'aion.aion-search');
    tool.executable = 'node';
    tool.argv = ['ops/tests/p1-tool-registry/fixtures/marker.mjs', mode];
    tool.inputArgs = [];
    tool.inputSchema = { type: 'object', properties: {}, additionalProperties: false };
    if (timeoutMs !== null) tool.timeoutMs = timeoutMs;
    if (mutateTool) mutateTool(tool);
    writeRegistry(fixture, registry);
  });
}

function markerPath(fixture) {
  return path.join(fixture, 'ops', 'tests', 'p1-tool-registry', 'fixtures', 'spawned.marker');
}

function pidPath(fixture) {
  return path.join(fixture, 'ops', 'tests', 'p1-tool-registry', 'fixtures', 'spawned.pid');
}

function childPidPath(fixture) {
  return path.join(fixture, 'ops', 'tests', 'p1-tool-registry', 'fixtures', 'spawned.child.pid');
}

function grandchildPidPath(fixture) {
  return path.join(fixture, 'ops', 'tests', 'p1-tool-registry', 'fixtures', 'spawned.grandchild.pid');
}

function lockPath(fixture) {
  return path.join(fixture, 'ops', 'state', 'tool-audit.lock');
}

function ctlLockPath(fixture) {
  return path.join(fixture, 'ops', 'state', 'tool-audit.lock.ctl');
}

function runCase(fixture, args, timeout = 180000, input = undefined) {
  const result = spawnSync(process.execPath, [path.join(fixture, 'ops', 'run.mjs'), ...args], {
    cwd: fixture,
    encoding: 'utf8',
    windowsHide: true,
    timeout,
    input,
  });
  let json = null;
  if (result.stdout) {
    const lines = result.stdout.trim().split(/\r?\n/);
    try { json = JSON.parse(lines[lines.length - 1]); } catch {}
  }
  return {
    status: result.status,
    signal: result.signal,
    stdout: result.stdout,
    stderr: result.stderr,
    json,
    error: result.error?.message,
  };
}

function runStdinCase(fixture, args, input, timeout = 180000) {
  const payload = typeof input === 'string' ? input : JSON.stringify(input);
  return runCase(fixture, [...args, '--stdin'], timeout, payload);
}

function isAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === 'EPERM';
  }
}

function auditEntries(fixture) {
  const file = path.join(fixture, 'ops', 'state', 'tool-audit.jsonl');
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').trim().split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
}

const positiveFixture = makeFixture('positive');
const positiveCases = [
  ['aion.aion-search', { query: 'AION', limit: 5 }],
  ['aion.verify', {}],
  ['aion.tool-registry.find', { term: 'boot' }],
  ['aion.tools-index.check', {}],
];
for (const [id, input] of positiveCases) {
  test(`positive ${id}`, () => {
    const res = runStdinCase(positiveFixture, [id], input);
    assert(res.status === 0, `expected exit 0, got ${res.status}: ${res.stderr}`);
    assert(res.json && res.json.ok === true, `expected ok envelope, got ${res.stdout}`);
    assert(res.json.toolExitCode === 0, `expected toolExitCode 0, got ${res.json.toolExitCode}`);
    assert(typeof res.json.stdout === 'string', 'expected stdout string');
  });
}

test('positive verify strict gate returns TOOL_EXIT_NONZERO', () => {
  const res = runStdinCase(positiveFixture, ['aion.verify'], '{"strict":true}');
  assert(res.status === 6, `expected exit 6, got ${res.status}`);
  assert(res.json && res.json.error === 'TOOL_EXIT_NONZERO', `unexpected envelope ${res.stdout}`);
  assert(res.json.toolExitCode === 1, `expected toolExitCode 1, got ${res.json.toolExitCode}`);
});

test('audit log written for positive calls', () => {
  const entries = auditEntries(positiveFixture);
  assert(entries.length >= 5, `expected >=5 audit entries, got ${entries.length}`);
  for (const id of positiveCases.map(([id]) => id)) {
    assert(entries.some((entry) => entry.toolId === id), `missing audit entry for ${id}`);
  }
  assert(entries.every((entry) => entry.ts && Number.isInteger(entry.exitCode)), 'audit record incomplete');
});

test('unknown tool ID rejected before spawn', () => {
  const fixture = makeFixture('unknown');
  const res = runStdinCase(fixture, ['aion.nope'], '{}');
  assert(res.status === 2, `expected exit 2, got ${res.status}`);
  assert(res.json && res.json.error === 'TOOL_NOT_FOUND', `unexpected envelope ${res.stdout}`);
  const entries = auditEntries(fixture);
  assert(entries.some((entry) => entry.error === 'TOOL_NOT_FOUND'), 'missing audit failure entry');
});

test('malformed JSON rejected', () => {
  const fixture = makeFixture('badjson');
  const res = runStdinCase(fixture, ['aion.aion-search'], '{bad');
  assert(res.status === 2, `expected exit 2, got ${res.status}`);
  assert(res.json && res.json.error === 'INVALID_ARGS', `unexpected envelope ${res.stdout}`);
});

test('unknown CLI argument rejected', () => {
  const fixture = markerFixture('badarg');
  const res = runStdinCase(fixture, ['aion.aion-search', '--script', 'evil.mjs'], '{}');
  assert(res.status === 2, `expected exit 2, got ${res.status}`);
  assert(!fs.existsSync(markerPath(fixture)), 'marker was created despite rejected CLI args');
});

test('path traversal field rejected', () => {
  const fixture = makeFixture('pathfield');
  const res = runStdinCase(fixture, ['aion.aion-search'], { query: 'x', path: '../../etc/passwd' });
  assert(res.status === 2, `expected exit 2, got ${res.status}`);
  assert(res.json && res.json.error === 'INVALID_ARGS', `unexpected envelope ${res.stdout}`);
});

test('missing required input field rejected', () => {
  const fixture = makeFixture('missingreq');
  const res = runStdinCase(fixture, ['aion.aion-search'], '{"limit":5}');
  assert(res.status === 2, `expected exit 2, got ${res.status}`);
  assert(res.json && res.json.error === 'INVALID_ARGS', `unexpected envelope ${res.stdout}`);
});

test('shell metacharacters are not executed', () => {
  const fixture = makeFixture('shell');
  const query = 'AION; New-Item -Path ops/tests/p1-tool-registry/fixtures/injected.txt -ItemType File';
  const res = runStdinCase(fixture, ['aion.aion-search'], { query, limit: 5 });
  assert(res.status === 0 || res.status === 6, `unexpected exit ${res.status}`);
  assert(!fs.existsSync(path.join(fixture, 'ops', 'tests', 'p1-tool-registry', 'fixtures', 'injected.txt')), 'shell injection created a file');
});

test('permission denial rejects before spawn', () => {
  const fixture = markerFixture('permission', 'write', (tool) => { tool.permissions = ['workspace.write']; });
  const res = runStdinCase(fixture, ['aion.aion-search'], '{}');
  assert(res.status === 3, `expected exit 3, got ${res.status}: ${res.stdout}`);
  assert(res.json && res.json.error === 'PERMISSION_DENIED', `unexpected envelope ${res.stdout}`);
  assert(!fs.existsSync(markerPath(fixture)), 'tool spawned despite permission denial');
});

test('timeout kills tool process descendants and audits TIMEOUT', () => {
  const fixture = markerFixture('timeout', 'tree', null, 1500);
  const res = runStdinCase(fixture, ['aion.aion-search'], '{}', 30000);
  assert(res.status === 5, `expected exit 5, got ${res.status}: ${res.stderr}`);
  assert(res.json && res.json.error === 'TIMEOUT', `unexpected envelope ${res.stdout}`);
  assert(res.json.terminationVerified === true, 'dispatcher did not verify process-tree termination');
  assert(fs.existsSync(markerPath(fixture)), 'marker missing; tool may not have started');
  const parentPid = Number(fs.readFileSync(pidPath(fixture), 'utf8').trim());
  const childPid = Number(fs.readFileSync(childPidPath(fixture), 'utf8').trim());
  const grandchildPid = Number(fs.readFileSync(grandchildPidPath(fixture), 'utf8').trim());
  assert(!isAlive(parentPid), `parent process ${parentPid} is still alive`);
  assert(!isAlive(childPid), `child process ${childPid} is still alive`);
  assert(!isAlive(grandchildPid), `grandchild process ${grandchildPid} is still alive`);
  const entries = auditEntries(fixture);
  assert(entries.some((entry) => entry.error === 'TIMEOUT'), 'missing TIMEOUT audit entry');
});

test('audit log failure rejects before spawn', () => {
  const fixture = markerFixture('auditfail');
  const auditPath = path.join(fixture, 'ops', 'state', 'tool-audit.jsonl');
  fs.mkdirSync(auditPath, { recursive: true });
  const res = runStdinCase(fixture, ['aion.aion-search'], '{}');
  assert(res.status === 8, `expected exit 8, got ${res.status}: ${res.stdout}`);
  assert(res.json && res.json.error === 'AUDIT_UNAVAILABLE', `unexpected envelope ${res.stdout}`);
  assert(!fs.existsSync(markerPath(fixture)), 'tool spawned despite audit failure');
});

test('missing registry rejected', () => {
  const fixture = markerFixture('missingreg');
  fs.rmSync(registryPath(fixture), { force: true });
  const res = runStdinCase(fixture, ['aion.aion-search'], '{}');
  assert(res.status === 8, `expected exit 8, got ${res.status}`);
  assert(res.json && res.json.error === 'REGISTRY_UNAVAILABLE', `unexpected envelope ${res.stdout}`);
  assert(!fs.existsSync(markerPath(fixture)), 'tool spawned despite missing registry');
});

test('malformed registry rejected', () => {
  const fixture = markerFixture('badreg');
  fs.writeFileSync(registryPath(fixture), '{ not json', 'utf8');
  updateRegistryHash(fixture);
  const res = runStdinCase(fixture, ['aion.aion-search'], '{}');
  assert(res.status === 8, `expected exit 8, got ${res.status}`);
  assert(res.json && res.json.error === 'REGISTRY_INVALID', `unexpected envelope ${res.stdout}`);
  assert(!fs.existsSync(markerPath(fixture)), 'tool spawned despite malformed registry');
});

test('missing schema rejected', () => {
  const fixture = markerFixture('missingschema', 'write', (tool) => { delete tool.inputSchema; });
  const res = runStdinCase(fixture, ['aion.aion-search'], '{}');
  assert(res.status === 8, `expected exit 8, got ${res.status}`);
  assert(res.json && res.json.error === 'REGISTRY_INVALID', `unexpected envelope ${res.stdout}`);
  assert(!fs.existsSync(markerPath(fixture)), 'tool spawned despite missing schema');
});

test('auto-index entry cannot bypass explicit registry', () => {
  const fixture = makeFixture('autobypass');
  const autoIndex = path.join(fixture, 'ops', 'state', 'tool-registry.json');
  fs.writeFileSync(autoIndex, JSON.stringify({ tools: [{ rel: 'ops/evil.mjs', name: 'evil.mjs', safety: { risk: 'read-only' } }] }), 'utf8');
  const res = runStdinCase(fixture, ['aion.evil'], '{}');
  assert(res.status === 2, `expected exit 2, got ${res.status}`);
  assert(res.json && res.json.error === 'TOOL_NOT_FOUND', `unexpected envelope ${res.stdout}`);
});

test('extra registry ID rejected', () => {
  const fixture = markerFixture('extrareg');
  const registry = readRegistry(fixture);
  registry.tools.push({ ...registry.tools[0], id: 'aion.fake' });
  writeRegistry(fixture, registry);
  const res = runStdinCase(fixture, ['aion.aion-search'], '{}');
  assert(res.status === 8, `expected exit 8, got ${res.status}`);
  assert(res.json && res.json.error === 'REGISTRY_INVALID', `unexpected envelope ${res.stdout}`);
  assert(!fs.existsSync(markerPath(fixture)), 'tool spawned despite extra registry ID');
});

test('registry tamper without hash update rejected', () => {
  const fixture = markerFixture('regtamper');
  fs.appendFileSync(registryPath(fixture), ' ', 'utf8');
  const res = runStdinCase(fixture, ['aion.aion-search'], '{}');
  assert(res.status === 8, `expected exit 8, got ${res.status}`);
  assert(res.json && res.json.error === 'REGISTRY_INTEGRITY_FAILED', `unexpected envelope ${res.stdout}`);
  assert(!fs.existsSync(markerPath(fixture)), 'tool spawned despite registry tamper');
});

test('missing registry hash rejected', () => {
  const fixture = markerFixture('nohash');
  fs.rmSync(registryHashPath(fixture), { force: true });
  const res = runStdinCase(fixture, ['aion.aion-search'], '{}');
  assert(res.status === 8, `expected exit 8, got ${res.status}`);
  assert(res.json && res.json.error === 'REGISTRY_INTEGRITY_FAILED', `unexpected envelope ${res.stdout}`);
  assert(!fs.existsSync(markerPath(fixture)), 'tool spawned despite missing registry hash');
});

test('JSON is accepted via stdin', () => {
  const fixture = makeFixture('stdin');
  const result = spawnSync(process.execPath, [path.join(fixture, 'ops', 'run.mjs'), 'aion.aion-search', '--stdin'], {
    cwd: fixture,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 180000,
    input: JSON.stringify({ query: 'AION', limit: 1 }),
  });
  let json = null;
  try { json = JSON.parse(result.stdout.trim().split(/\r?\n/).pop()); } catch {}
  assert(result.status === 0, `expected exit 0, got ${result.status}: ${result.stderr}`);
  assert(json && json.ok === true, `unexpected envelope ${result.stdout}`);
});

test('output size limit triggers OUTPUT_TOO_LARGE and verifies termination', () => {
  const fixture = markerFixture('largeout', 'large', null, 10000);
  const res = runStdinCase(fixture, ['aion.aion-search'], '{}', 30000);
  assert(res.status === 7, `expected exit 7, got ${res.status}: ${res.stdout}`);
  assert(res.json && res.json.error === 'OUTPUT_TOO_LARGE', `unexpected envelope ${res.stdout}`);
  assert(res.json.terminationVerified === true, 'dispatcher did not verify termination after output cap');
  assert(fs.existsSync(markerPath(fixture)), 'marker missing; tool may not have started');
});

test('oversized stdin input is rejected', () => {
  const fixture = markerFixture('largein');
  const oversized = `{"pad":"${'a'.repeat(70 * 1024)}"}`;
  const res = runStdinCase(fixture, ['aion.aion-search'], oversized);
  assert(res.status === 2, `expected exit 2, got ${res.status}: ${res.stdout}`);
  assert(res.json && res.json.error === 'INVALID_ARGS', `unexpected envelope ${res.stdout}`);
  assert(!fs.existsSync(markerPath(fixture)), 'tool spawned despite oversized input');
});

test('audit tamper is detected before spawn', () => {
  const fixture = markerFixture('audittamper');
  const first = runStdinCase(fixture, ['aion.aion-search'], '{}');
  assert(first.status === 0, `setup call failed: ${first.status}`);
  fs.rmSync(markerPath(fixture), { force: true });
  const auditPath = path.join(fixture, 'ops', 'state', 'tool-audit.jsonl');
  const text = fs.readFileSync(auditPath, 'utf8');
  const tampered = text.replace('"exitCode":0', '"exitCode":99');
  fs.writeFileSync(auditPath, tampered, 'utf8');
  const res = runStdinCase(fixture, ['aion.aion-search'], '{}');
  assert(res.status === 8, `expected exit 8, got ${res.status}: ${res.stdout}`);
  assert(res.json && res.json.error === 'AUDIT_INTEGRITY_FAILED', `unexpected envelope ${res.stdout}`);
  assert(!fs.existsSync(markerPath(fixture)), 'tool spawned despite audit tamper');
});

test('stale lock with dead owner is recovered', () => {
  const fixture = markerFixture('stalelock');
  fs.writeFileSync(lockPath(fixture), JSON.stringify({ pid: 2147483646, ts: Date.now(), token: 'dead-owner' }), 'utf8');
  const res = runStdinCase(fixture, ['aion.aion-search'], '{}');
  assert(res.status === 0, `expected exit 0, got ${res.status}: ${res.stdout}`);
  assert(!fs.existsSync(lockPath(fixture)), 'recovered stale lock was not removed');
  assert(!fs.existsSync(ctlLockPath(fixture)), 'control lock was not released');
});

test('lock replaced by a foreign owner is not removed on release', () => {
  const fixture = markerFixture('steallock', 'steal');
  const res = runStdinCase(fixture, ['aion.aion-search'], '{}');
  assert(res.status === 0, `expected exit 0, got ${res.status}: ${res.stdout}`);
  assert(fs.existsSync(lockPath(fixture)), 'foreign lock was removed on release');
  const info = JSON.parse(fs.readFileSync(lockPath(fixture), 'utf8'));
  assert(info.token === 'foreign-token', 'foreign lock ownership changed');
  assert(!fs.existsSync(ctlLockPath(fixture)), 'control lock was not released');
});

test('taskkill failure leaves termination unverified (fault injection)', () => {
  const fixture = markerFixture('killfail', 'tree', null, 1500);
  const runner = path.join(fixture, 'ops', 'run.mjs');
  const original = fs.readFileSync(runner, 'utf8');
  const patched = original.replace("'taskkill.exe'", "'taskkill-failure-injection.exe'");
  assert(patched !== original, 'failed to patch taskkill executable');
  fs.writeFileSync(runner, patched, 'utf8');
  const res = runStdinCase(fixture, ['aion.aion-search'], '{}', 30000);
  assert(res.status === 5 && res.json?.error === 'TIMEOUT', `unexpected result ${res.stdout}`);
  assert(res.json.terminationVerified === false, 'termination should be unverified when taskkill fails');
  const pids = [pidPath, childPidPath, grandchildPidPath]
    .map((p) => Number(fs.readFileSync(p(fixture), 'utf8').trim()));
  for (const pid of [...pids].reverse()) {
    if (isAlive(pid)) {
      spawnSync('taskkill.exe', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore', timeout: 10000 });
    }
  }
  for (const pid of pids) assert(!isAlive(pid), `fault-injection cleanup failed for PID ${pid}`);
});

test('registry directory junction is rejected', () => {
  const fixture = markerFixture('regjunction');
  const registryDir = path.join(fixture, 'ops', 'registry');
  const realDir = path.join(fixture, 'ops', 'registry-real');
  fs.renameSync(registryDir, realDir);
  fs.symlinkSync(realDir, registryDir, 'junction');
  const res = runStdinCase(fixture, ['aion.aion-search'], '{}');
  assert(res.status === 8 && res.json?.error === 'REGISTRY_INVALID', `unexpected result ${res.stdout}`);
  assert(!fs.existsSync(markerPath(fixture)), 'tool spawned through registry junction');
});

test('audit state directory junction is rejected', () => {
  const fixture = markerFixture('statejunction');
  const stateDir = path.join(fixture, 'ops', 'state');
  const realDir = path.join(fixture, 'ops', 'state-real');
  fs.renameSync(stateDir, realDir);
  fs.symlinkSync(realDir, stateDir, 'junction');
  const res = runStdinCase(fixture, ['aion.aion-search'], '{}');
  assert(res.status === 8 && res.json?.error === 'AUDIT_UNAVAILABLE', `unexpected result ${res.stdout}`);
  assert(!fs.existsSync(markerPath(fixture)), 'tool spawned through audit state junction');
});

fs.rmSync(TMP_ROOT, { recursive: true, force: true });
const failed = results.filter((result) => !result.ok);
log(`\nSUMMARY total=${results.length} passed=${results.length - failed.length} failed=${failed.length}`);
if (failed.length) {
  for (const failure of failed) log(`- ${failure.name}: ${failure.error}`);
  process.exitCode = 1;
}
