import fs from 'node:fs';
import path from 'node:path';

const mode = process.argv[2] || 'write';
const marker = path.join('ops', 'tests', 'p1-tool-registry', 'fixtures', 'spawned.marker');
fs.writeFileSync(marker, mode, 'utf8');
if (mode === 'sleep') {
  await new Promise((resolve) => setTimeout(resolve, 10000));
}
if (mode === 'large') {
  console.log('x'.repeat(1100000));
}
console.log(`MARKER_${mode}`);
