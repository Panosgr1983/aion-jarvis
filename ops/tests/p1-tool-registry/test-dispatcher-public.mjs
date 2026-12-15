import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '../../..');
const TMP_ROOT = path.join(HERE, '.tmp-public');
const FIXTURE_DIR = 'ops/tests/p1-tool-registry/fixtures';
const results = [];
const tests = [];

function test(name, fn) {
  tests.push({ name, fn });
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function writeRegistry(fixture, registry) {
  const regPath = path.join(fixture, 'ops', 'registry', 'tool-registry.json');
  const hashPath = path.join(fixture, 'ops', 'registry', 'tool-registry.sha256');
  const raw = JSON.stringify(registry, null, 2);
  fs.writeFileSync(regPath, raw, 'utf8');
  fs.writeFileSync(hashPath, crypto.createHash('sha256').update(raw, 'utf8').digest('hex'), 'ascii');
}

function readRegistry(fixture) {
  return JSON.parse(fs.readFileSync(path.join(fixture, 'ops', 'registry', 'tool-registry.json'), 'utf8'));
}

function makeFixture(prefix, mode = 'write', timeoutMs = 10000, mutate = null) {
  fs.mkdirSync(TMP_ROOT, { recursive: true });
  const fixture = fs.mkdtempSync(path.join(TMP_ROOT, `${prefix}-`));
  fs.mkdirSync(path.join(fixture, 'ops', 'registry'), { recursive: true });
  fs.mkdirSync(path.join(fixture, 'ops', 'state'), { recursive: true });
  fs.mkdirSync(path.join(fixture, FIXTURE_DIR), { recursive: true });
  for (const rel of [
    'ops/run.mjs',
    'ops/registry/tool-registry.json',
    'ops/registry/tool-registry.sha256',
    `${FIXTURE_DIR}/marker.mjs`,
  ]) {
    fs.copyFileSync(path.join(REPO_ROOT, rel), path.join(fixture, rel));
  }
  const registry = readRegistry(fixture);
  const tool = registry.tools.find((entry) => entry.id === 'aion.aion-search');
  tool.executable = 'node';
  tool.argv = [`${FIXTURE_DIR}/marker.mjs`, mode];
  tool.inputArgs = [];
  tool.inputSchema = { type: 'object', properties: {}, additionalProperties: false };
  tool.timeoutMs = timeoutMs;
  registry.tools = [tool];
  writeRegistry(fixture, registry);
  if (mutate) mutate(fixture);
  return fixture;
}

function runRaw(fixture, args, timeout = 180000, input = undefined) {
  const result = spawnSync(process.execPath, [path.join(fixture, 'ops', 'run.mjs'), ...args], {
    cwd: fixture,
    encoding: 'utf8',
    windowsHide: true,
    timeout,
    input,
  });
  let json = null;
  try { json = JSON.parse(result.stdout.trim().split(/\r?\n/).pop()); } catch {}
  return { status: result.status, stdout: result.stdout, stderr: result.stderr, json };
}

function runStdin(fixture, args, input, timeout = 180000) {
  const payload = typeof input === 'string' ? input : JSON.stringify(input);
  return runRaw(fixture, [...args, '--stdin'], timeout, payload);
}

function runStdinAsync(fixture, args, input) {
  return new Promise((resolve) => {
    const payload = typeof input === 'string' ? input : JSON.stringify(input);
    const child = spawn(process.execPath, [path.join(fixture, 'ops', 'run.mjs'), ...args, '--stdin'], {
      cwd: fixture,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk.toString('utf8'); });
    child.stderr.on('data', (chunk) => { stderr += chunk.toString('utf8'); });
    child.on('close', (status) => {
      let json = null;
      try { json = JSON.parse(stdout.trim().split(/\r?\n/).pop()); } catch {}
      resolve({ status, stdout, stderr, json });
    });
    child.stdin.end(payload);
  });
}

function runStreamingStdin(fixture, args, payload, timeoutMs = 8000) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(fixture, 'ops', 'run.mjs'), ...args, '--stdin'], {
      cwd: fixture,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { child.stdin.destroy(); } catch {}
      resolve(result);
    };
    const timer = setTimeout(() => {
      try { child.kill(); } catch {}
      finish({ timedOut: true, status: null, stdout, stderr, json: null });
    }, timeoutMs);
    child.stdin.on('error', () => {});
    child.stdout.on('data', (chunk) => { stdout += chunk.toString('utf8'); });
    child.stderr.on('data', (chunk) => { stderr += chunk.toString('utf8'); });
    child.on('error', (error) => finish({ timedOut: false, status: null, stdout, stderr, json: null, error: error.message }));
    child.on('close', (status) => {
      let json = null;
      try { json = JSON.parse(stdout.trim().split(/\r?\n/).pop()); } catch {}
      finish({ timedOut: false, status, stdout, stderr, json });
    });
    child.stdin.write(payload);
  });
}

function fixturePath(fixture, name) {
  return path.join(fixture, FIXTURE_DIR, name);
}

function markerPath(fixture) { return fixturePath(fixture, 'spawned.marker'); }
function pidPath(fixture) { return fixturePath(fixture, 'spawned.pid'); }
function childPidPath(fixture) { return fixturePath(fixture, 'spawned.child.pid'); }
function grandchildPidPath(fixture) { return fixturePath(fixture, 'spawned.grandchild.pid'); }
function lockPath(fixture) { return path.join(fixture, 'ops', 'state', 'tool-audit.lock'); }
function ctlLockPath(fixture) { return path.join(fixture, 'ops', 'state', 'tool-audit.lock.ctl'); }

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

test('stdin marker tool executes successfully', () => {
  const fixture = makeFixture('public-ok');
  const res = runStdin(fixture, ['aion.aion-search'], {});
  assert(res.status === 0, `expected exit 0, got ${res.status}: ${res.stdout}`);
  assert(res.json?.ok === true && res.json.toolExitCode === 0, `unexpected envelope ${res.stdout}`);
  assert(fs.existsSync(markerPath(fixture)), 'tool did not execute');
});

test('unknown tool ID rejected before spawn', () => {
  const fixture = makeFixture('public-unknown');
  const res = runStdin(fixture, ['aion.nope'], {});
  assert(res.status === 2 && res.json?.error === 'TOOL_NOT_FOUND', `unexpected result ${res.stdout}`);
  assert(!fs.existsSync(markerPath(fixture)), 'tool spawned for unknown ID');
});

test('malformed JSON rejected', () => {
  const fixture = makeFixture('public-badjson');
  const res = runStdin(fixture, ['aion.aion-search'], '{bad');
  assert(res.status === 2 && res.json?.error === 'INVALID_ARGS', `unexpected result ${res.stdout}`);
});

test('unknown CLI argument rejected', () => {
  const fixture = makeFixture('public-badarg');
  const res = runStdin(fixture, ['aion.aion-search', '--script', 'evil.mjs'], {});
  assert(res.status === 2, `expected exit 2, got ${res.status}`);
  assert(!fs.existsSync(markerPath(fixture)), 'tool spawned despite extra CLI args');
});

test('unknown input field rejected', () => {
  const fixture = makeFixture('public-extrafield');
  const res = runStdin(fixture, ['aion.aion-search'], { path: '../../etc/passwd' });
  assert(res.status === 2 && res.json?.error === 'INVALID_ARGS', `unexpected result ${res.stdout}`);
});

test('permission denial rejects before spawn', () => {
  const fixture = makeFixture('public-permission', 'write', 10000, (dir) => {
    const registry = readRegistry(dir);
    const tool = registry.tools.find((entry) => entry.id === 'aion.aion-search');
    tool.permissions = ['workspace.write'];
    writeRegistry(dir, registry);
  });
  const res = runStdin(fixture, ['aion.aion-search'], {});
  assert(res.status === 3 && res.json?.error === 'PERMISSION_DENIED', `unexpected result ${res.stdout}`);
  assert(!fs.existsSync(markerPath(fixture)), 'tool spawned despite permission denial');
});

test('timeout kills process descendants and verifies termination', () => {
  const fixture = makeFixture('public-timeout', 'tree', 1500);
  const res = runStdin(fixture, ['aion.aion-search'], {}, 30000);
  assert(res.status === 5 && res.json?.error === 'TIMEOUT', `unexpected result ${res.stdout}`);
  assert(res.json?.terminationVerified === true, 'termination not verified');
  const parentPid = Number(fs.readFileSync(pidPath(fixture), 'utf8').trim());
  const childPid = Number(fs.readFileSync(childPidPath(fixture), 'utf8').trim());
  const grandchildPid = Number(fs.readFileSync(grandchildPidPath(fixture), 'utf8').trim());
  assert(!isAlive(parentPid), `parent ${parentPid} still alive`);
  assert(!isAlive(childPid), `child ${childPid} still alive`);
  assert(!isAlive(grandchildPid), `grandchild ${grandchildPid} still alive`);
});

test('audit failure rejects before spawn', () => {
  const fixture = makeFixture('public-auditfail');
  fs.mkdirSync(path.join(fixture, 'ops', 'state', 'tool-audit.jsonl'), { recursive: true });
  const res = runStdin(fixture, ['aion.aion-search'], {});
  assert(res.status === 8 && res.json?.error === 'AUDIT_UNAVAILABLE', `unexpected result ${res.stdout}`);
  assert(!fs.existsSync(markerPath(fixture)), 'tool spawned despite audit failure');
});

test('missing registry rejected', () => {
  const fixture = makeFixture('public-missingreg');
  fs.rmSync(path.join(fixture, 'ops', 'registry', 'tool-registry.json'), { force: true });
  const res = runStdin(fixture, ['aion.aion-search'], {});
  assert(res.status === 8 && res.json?.error === 'REGISTRY_UNAVAILABLE', `unexpected result ${res.stdout}`);
  assert(!fs.existsSync(markerPath(fixture)), 'tool spawned despite missing registry');
});

test('malformed registry rejected even with updated hash', () => {
  const fixture = makeFixture('public-badreg');
  const raw = '{ not json';
  fs.writeFileSync(path.join(fixture, 'ops', 'registry', 'tool-registry.json'), raw, 'utf8');
  fs.writeFileSync(path.join(fixture, 'ops', 'registry', 'tool-registry.sha256'), crypto.createHash('sha256').update(raw, 'utf8').digest('hex'), 'ascii');
  const res = runStdin(fixture, ['aion.aion-search'], {});
  assert(res.status === 8 && res.json?.error === 'REGISTRY_INVALID', `unexpected result ${res.stdout}`);
  assert(!fs.existsSync(markerPath(fixture)), 'tool spawned despite malformed registry');
});

test('missing schema rejected', () => {
  const fixture = makeFixture('public-missingschema', 'write', 10000, (dir) => {
    const registry = readRegistry(dir);
    delete registry.tools.find((entry) => entry.id === 'aion.aion-search').inputSchema;
    writeRegistry(dir, registry);
  });
  const res = runStdin(fixture, ['aion.aion-search'], {});
  assert(res.status === 8 && res.json?.error === 'REGISTRY_INVALID', `unexpected result ${res.stdout}`);
  assert(!fs.existsSync(markerPath(fixture)), 'tool spawned despite missing schema');
});

test('auto-index entry cannot bypass explicit registry', () => {
  const fixture = makeFixture('public-autoindex');
  fs.writeFileSync(path.join(fixture, 'ops', 'state', 'tool-registry.json'), JSON.stringify({ tools: [{ name: 'evil.mjs', rel: 'ops/evil.mjs' }] }), 'utf8');
  const res = runStdin(fixture, ['aion.evil'], {});
  assert(res.status === 2 && res.json?.error === 'TOOL_NOT_FOUND', `unexpected result ${res.stdout}`);
});

test('extra registry ID rejected', () => {
  const fixture = makeFixture('public-extrareg', 'write', 10000, (dir) => {
    const registry = readRegistry(dir);
    registry.tools.push({ ...registry.tools[0], id: 'aion.fake' });
    writeRegistry(dir, registry);
  });
  const res = runStdin(fixture, ['aion.aion-search'], {});
  assert(res.status === 8 && res.json?.error === 'REGISTRY_INVALID', `unexpected result ${res.stdout}`);
  assert(!fs.existsSync(markerPath(fixture)), 'tool spawned despite extra registry ID');
});

test('registry tamper without hash update rejected', () => {
  const fixture = makeFixture('public-regtamper');
  fs.appendFileSync(path.join(fixture, 'ops', 'registry', 'tool-registry.json'), ' ', 'utf8');
  const res = runStdin(fixture, ['aion.aion-search'], {});
  assert(res.status === 8 && res.json?.error === 'REGISTRY_INTEGRITY_FAILED', `unexpected result ${res.stdout}`);
  assert(!fs.existsSync(markerPath(fixture)), 'tool spawned despite registry tamper');
});

test('missing registry hash rejected', () => {
  const fixture = makeFixture('public-nohash');
  fs.rmSync(path.join(fixture, 'ops', 'registry', 'tool-registry.sha256'), { force: true });
  const res = runStdin(fixture, ['aion.aion-search'], {});
  assert(res.status === 8 && res.json?.error === 'REGISTRY_INTEGRITY_FAILED', `unexpected result ${res.stdout}`);
});

test('output limit triggers OUTPUT_TOO_LARGE and verifies termination', () => {
  const fixture = makeFixture('public-largeout', 'large', 10000);
  const res = runStdin(fixture, ['aion.aion-search'], {}, 30000);
  assert(res.status === 7 && res.json?.error === 'OUTPUT_TOO_LARGE', `unexpected result ${res.stdout}`);
  assert(res.json?.terminationVerified === true, 'termination not verified');
});

test('oversized stdin rejected', () => {
  const fixture = makeFixture('public-largein');
  const res = runStdin(fixture, ['aion.aion-search'], `{"pad":"${'a'.repeat(70 * 1024)}"}`);
  assert(res.status === 2 && res.json?.error === 'INVALID_ARGS', `unexpected result ${res.stdout}`);
  assert(!fs.existsSync(markerPath(fixture)), 'tool spawned despite oversized input');
});

test('audit tamper detected before spawn', () => {
  const fixture = makeFixture('public-audittamper');
  const first = runStdin(fixture, ['aion.aion-search'], {});
  assert(first.status === 0, 'setup call failed');
  fs.rmSync(markerPath(fixture), { force: true });
  const auditPath = path.join(fixture, 'ops', 'state', 'tool-audit.jsonl');
  fs.writeFileSync(auditPath, fs.readFileSync(auditPath, 'utf8').replace('"exitCode":0', '"exitCode":99'), 'utf8');
  const res = runStdin(fixture, ['aion.aion-search'], {});
  assert(res.status === 8 && res.json?.error === 'AUDIT_INTEGRITY_FAILED', `unexpected result ${res.stdout}`);
  assert(!fs.existsSync(markerPath(fixture)), 'tool spawned despite audit tamper');
});

test('four concurrent calls serialize and keep a valid audit chain', async () => {
  const fixture = makeFixture('public-concurrent');
  const runs = await Promise.all(Array.from({ length: 4 }, () => runStdinAsync(fixture, ['aion.aion-search'], {})));
  for (const res of runs) assert(res.status === 0, `expected call to pass: ${res.stdout}`);
  const entries = auditEntries(fixture);
  assert(entries.length === 4, `expected 4 audit entries, got ${entries.length}`);
  let prevHash = 'GENESIS';
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    assert(entry.seq === i + 1, `unexpected seq ${entry.seq}`);
    assert(entry.prevHash === prevHash, 'broken prevHash chain');
    assert(auditRecordHash(entry) === entry.recordHash, 'recordHash mismatch');
    prevHash = entry.recordHash;
  }
  const head = JSON.parse(fs.readFileSync(path.join(fixture, 'ops', 'state', 'tool-audit.head.json'), 'utf8'));
  assert(head.count === 4 && head.lastHash === prevHash, 'audit head mismatch');
  assert(!fs.existsSync(lockPath(fixture)), 'stale audit lock');
  assert(!fs.existsSync(ctlLockPath(fixture)), 'stale control lock');
});

test('concurrent stale-lock recovery keeps one valid audit chain', async () => {
  const fixture = makeFixture('public-stalerace');
  fs.writeFileSync(lockPath(fixture), JSON.stringify({ pid: 2147483646, ts: Date.now(), token: 'dead-owner' }), 'utf8');
  const runs = await Promise.all(Array.from({ length: 3 }, () => runStdinAsync(fixture, ['aion.aion-search'], {})));
  for (const res of runs) assert(res.status === 0, `expected call to pass: ${res.stdout}`);
  const entries = auditEntries(fixture);
  assert(entries.length === 3, `expected 3 audit entries, got ${entries.length}`);
  assert(entries.every((entry, i) => entry.seq === i + 1), 'non-contiguous audit sequence');
  assert(!fs.existsSync(lockPath(fixture)), 'stale audit lock');
  assert(!fs.existsSync(ctlLockPath(fixture)), 'stale control lock');
});

test('bounded stdin streaming rejects before EOF without reading whole input', async () => {
  const fixture = makeFixture('public-streaming');
  const payload = `{"pad":"${'a'.repeat(70 * 1024)}"}`;
  const res = await runStreamingStdin(fixture, ['aion.aion-search'], payload);
  assert(!res.timedOut, 'dispatcher waited for full stdin EOF instead of stopping at the limit');
  assert(res.status === 2 && res.json?.error === 'INVALID_ARGS', `unexpected result ${res.stdout}`);
  assert(!fs.existsSync(markerPath(fixture)), 'tool spawned despite oversized input');
});

test('stalled small stdin times out instead of waiting for EOF', async () => {
  const fixture = makeFixture('public-stalled');
  const res = await runStreamingStdin(fixture, ['aion.aion-search'], '{}', 10000);
  assert(!res.timedOut, 'dispatcher did not enforce stdin timeout');
  assert(res.status === 2 && res.json?.error === 'INVALID_ARGS', `unexpected result ${res.stdout}`);
  assert(!fs.existsSync(markerPath(fixture)), 'tool spawned despite stalled stdin timeout');
});

test('stale lock with dead owner is recovered', () => {
  const fixture = makeFixture('public-stalelock');
  fs.writeFileSync(lockPath(fixture), JSON.stringify({ pid: 2147483646, ts: Date.now(), token: 'dead-owner' }), 'utf8');
  const res = runStdin(fixture, ['aion.aion-search'], {});
  assert(res.status === 0, `expected exit 0, got ${res.status}: ${res.stdout}`);
  assert(!fs.existsSync(lockPath(fixture)), 'recovered stale lock was not removed');
  assert(!fs.existsSync(ctlLockPath(fixture)), 'control lock was not released');
});

test('lock with live owner is not reclaimed based on age alone', () => {
  const fixture = makeFixture('public-livelock');
  fs.writeFileSync(lockPath(fixture), JSON.stringify({
    pid: process.pid,
    ts: Date.now() - 24 * 60 * 60 * 1000,
    token: 'live-owner',
  }), 'utf8');
  const res = runStdin(fixture, ['aion.aion-search'], '{}', 30000);
  assert(res.status === 8 && res.json?.error === 'AUDIT_LOCK_TIMEOUT', `unexpected result ${res.stdout}`);
  assert(fs.existsSync(lockPath(fixture)), 'live-owner lock was deleted');
  const kept = JSON.parse(fs.readFileSync(lockPath(fixture), 'utf8'));
  assert(kept.token === 'live-owner' && kept.pid === process.pid, 'live-owner lock was modified');
  assert(!fs.existsSync(markerPath(fixture)), 'tool spawned while live lock was held');
});

test('lock replaced by a foreign owner is not removed on release', () => {
  const fixture = makeFixture('public-steallock', 'steal');
  const res = runStdin(fixture, ['aion.aion-search'], {});
  assert(res.status === 0, `expected exit 0, got ${res.status}: ${res.stdout}`);
  assert(fs.existsSync(lockPath(fixture)), 'foreign lock was removed on release');
  const info = JSON.parse(fs.readFileSync(lockPath(fixture), 'utf8'));
  assert(info.token === 'foreign-token', 'foreign lock ownership changed');
  assert(!fs.existsSync(ctlLockPath(fixture)), 'control lock was not released');
});

test('taskkill failure leaves termination unverified (fault injection)', () => {
  const fixture = makeFixture('public-killfail', 'tree', 1500);
  const runner = path.join(fixture, 'ops', 'run.mjs');
  const original = fs.readFileSync(runner, 'utf8');
  const patched = original.replace("'taskkill.exe'", "'taskkill-failure-injection.exe'");
  assert(patched !== original, 'failed to patch taskkill executable');
  fs.writeFileSync(runner, patched, 'utf8');
  const res = runStdin(fixture, ['aion.aion-search'], {}, 30000);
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
  const fixture = makeFixture('public-regjunction');
  const registryDir = path.join(fixture, 'ops', 'registry');
  const realDir = path.join(fixture, 'ops', 'registry-real');
  fs.renameSync(registryDir, realDir);
  fs.symlinkSync(realDir, registryDir, 'junction');
  const res = runStdin(fixture, ['aion.aion-search'], {});
  assert(res.status === 8 && res.json?.error === 'REGISTRY_INVALID', `unexpected result ${res.stdout}`);
  assert(!fs.existsSync(markerPath(fixture)), 'tool spawned through registry junction');
});

test('audit state directory junction is rejected', () => {
  const fixture = makeFixture('public-statejunction');
  const stateDir = path.join(fixture, 'ops', 'state');
  const realDir = path.join(fixture, 'ops', 'state-real');
  fs.renameSync(stateDir, realDir);
  fs.symlinkSync(realDir, stateDir, 'junction');
  const res = runStdin(fixture, ['aion.aion-search'], {});
  assert(res.status === 8 && res.json?.error === 'AUDIT_UNAVAILABLE', `unexpected result ${res.stdout}`);
  assert(!fs.existsSync(markerPath(fixture)), 'tool spawned through audit state junction');
});

for (const entry of tests) {
  try {
    await entry.fn();
    results.push({ name: entry.name, ok: true });
    console.log(`PASS ${entry.name}`);
  } catch (error) {
    results.push({ name: entry.name, ok: false, error: error.message });
    console.log(`FAIL ${entry.name}: ${error.message}`);
  }
}
fs.rmSync(TMP_ROOT, { recursive: true, force: true });
const failed = results.filter((result) => !result.ok);
console.log(`\nSUMMARY total=${results.length} passed=${results.length - failed.length} failed=${failed.length}`);
if (failed.length) process.exitCode = 1;
