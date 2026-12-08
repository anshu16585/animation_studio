// Fails if any JavaScript file in the project doesn't parse.
import { readdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOTS = ['server', 'public', 'scripts', 'tests', 'server.js'];
const SKIP = new Set(['node_modules', '.git', 'data', 'output']);

function collect(path, out) {
  let entries;
  try {
    entries = readdirSync(path, { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOTDIR') { if (['.js', '.mjs'].includes(extname(path))) out.push(path); return out; }
    if (err.code === 'ENOENT') return out;
    throw err;
  }
  for (const e of entries) {
    if (SKIP.has(e.name)) continue;
    collect(join(path, e.name), out);
  }
  return out;
}

const files = ROOTS.flatMap((r) => collect(r, []));
let failed = 0;
for (const f of files) {
  const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
  if (r.status !== 0) { failed++; process.stderr.write(`${f}\n${r.stderr}\n`); }
}
console.log(`syntax check: ${files.length} files, ${failed} failed`);
process.exit(failed ? 1 : 0);
