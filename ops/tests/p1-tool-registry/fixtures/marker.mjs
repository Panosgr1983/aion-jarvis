import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const mode = process.argv[2] || 'write';
const fixtureDir = path.join('ops', 'tests', 'p1-tool-registry', 'fixtures');
const marker = path.join(fixtureDir, 'spawned.marker');
fs.writeFileSync(marker, mode, 'utf8');
fs.writeFileSync(path.join(fixtureDir, 'spawned.pid'), String(process.pid), 'utf8');
if (mode === 'sleep') {
  await new Promise((resolve) => setTimeout(resolve, 10000));
}
if (mode === 'tree') {
  const childScript = [
    "const { spawn } = require('node:child_process');",
    "const fs = require('node:fs');",
    "const path = require('node:path');",
    "const gc = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { windowsHide: true, stdio: 'ignore' });",
    "fs.writeFileSync(path.join('ops', 'tests', 'p1-tool-registry', 'fixtures', 'spawned.grandchild.pid'), String(gc.pid), 'utf8');",
    "setTimeout(() => {}, 60000);",
  ].join(' ');
  const child = spawn(process.execPath, ['-e', childScript], {
    windowsHide: true,
    stdio: 'ignore',
  });
  fs.writeFileSync(path.join(fixtureDir, 'spawned.child.pid'), String(child.pid), 'utf8');
  await new Promise((resolve) => setTimeout(resolve, 60000));
}
if (mode === 'steal') {
  fs.writeFileSync(
    path.join('ops', 'state', 'tool-audit.lock'),
    JSON.stringify({ pid: process.pid, ts: Date.now(), token: 'foreign-token' }),
    'utf8',
  );
}
if (mode === 'large') {
  console.log('x'.repeat(1100000));
}
console.log(`MARKER_${mode}`);
