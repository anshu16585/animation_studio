import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, realpathSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { startServer, call } from '../helpers/server.js';

const open = (s, body) => call(s.port, { method: 'POST', path: '/api/open', headers: { 'content-type': 'application/json' }, body });

test('AC-9: /api/open refuses paths outside output/, 404s a missing folder, and opens output/ by default', async () => {
  const opened = [];
  const s = await startServer({ openPath: (d) => opened.push(d) });
  try {
    const out = s.config.outputDir;
    const r0 = await open(s, {});
    assert.equal(r0.status, 200);
    assert.ok(existsSync(out), 'output/ created');
    assert.deepEqual(opened, [realpathSync(out)]);

    const saved = join(out, 'sunset-sail_2026-12-07_140509');
    mkdirSync(saved);
    assert.equal((await open(s, { dir: saved })).status, 200);
    assert.equal(opened.at(-1), realpathSync(saved));

    for (const dir of [join(out, '..'), `${out}/../`, s.config.dataDir, '/', `${out}-other`]) {
      const r = await open(s, { dir });
      assert.equal(r.status, 403, dir);
      assert.ok(r.json.error);
    }
    symlinkSync(s.config.dataDir, join(out, 'link-out'));
    mkdirSync(s.config.dataDir, { recursive: true });
    assert.equal((await open(s, { dir: join(out, 'link-out') })).status, 403, 'a link leading outside');

    assert.equal((await open(s, { dir: join(out, 'missing') })).status, 404);
    assert.equal((await open(s, { dir: 'relative/path' })).status, 400);
    assert.equal(opened.length, 2, 'nothing else was opened');

    const foreign = await call(s.port, { method: 'POST', path: '/api/open', headers: { origin: 'https://example.com' }, body: {} });
    assert.equal(foreign.status, 403);
  } finally { await s.close(); }
});
