import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startServer, call } from '../helpers/server.js';

const put = (s, body) => call(s.port, { method: 'PUT', path: '/api/state', headers: { 'content-type': 'application/json' }, body });

test('AC-4: PUT then GET returns the same document; with nothing saved GET returns {}', async () => {
  const s = await startServer();
  try {
    assert.deepEqual((await call(s.port, { path: '/api/state' })).json, {});
    const doc = { stage: 'prompt', messages: [{ role: 'user', text: 'a boat' }], prompt: 'p', brief: null, spec: null, variants: null, version: 0 };
    const r = await put(s, doc);
    assert.equal(r.status, 200);
    assert.equal(r.json.ok, true);
    assert.deepEqual((await call(s.port, { path: '/api/state' })).json, doc);
  } finally { await s.close(); }
});

test('AC-5: invalid JSON → 400, over 25 MB → 413, saved document unchanged', async () => {
  const s = await startServer();
  try {
    await put(s, { keep: 1 });
    assert.equal((await put(s, '{not json')).status, 400);
    assert.equal((await put(s, '[1,2]')).status, 400);
    const big = JSON.stringify({ x: 'a'.repeat(25 * 1024 * 1024 + 10) });
    const r = await put(s, big);
    assert.equal(r.status, 413);
    assert.ok(r.json.error);
    assert.deepEqual((await call(s.port, { path: '/api/state' })).json, { keep: 1 });
  } finally { await s.close(); }
});

test('AC-10: an unreadable state file gives {} and the next save overwrites it', async () => {
  const s = await startServer();
  try {
    mkdirSync(s.config.dataDir, { recursive: true });
    writeFileSync(join(s.config.dataDir, 'state.json'), '{"half": ');
    assert.deepEqual((await call(s.port, { path: '/api/state' })).json, {});
    await put(s, { fixed: true });
    assert.deepEqual((await call(s.port, { path: '/api/state' })).json, { fixed: true });
  } finally { await s.close(); }
});

test('AC-14: a failed write leaves the previous complete document', async () => {
  const s = await startServer();
  try {
    await put(s, { version: 1 });
    chmodSync(s.config.dataDir, 0o500); // no new files can be created, so the temp write fails
    const r = await put(s, { version: 2 });
    assert.equal(r.status, 500);
    assert.match(r.json.error, /Couldn't save the project/);
    chmodSync(s.config.dataDir, 0o700);
    assert.deepEqual((await call(s.port, { path: '/api/state' })).json, { version: 1 });
  } finally { chmodSync(s.config.dataDir, 0o700); await s.close(); }
});

test('AC-23: each successful PUT returns a revision one higher than the last', async () => {
  const s = await startServer();
  try {
    const a = (await put(s, { n: 1 })).json.revision;
    const b = (await put(s, { n: 1 })).json.revision;
    assert.equal(await put(s, 'bad').then((r) => r.status), 400);
    const c = (await put(s, { n: 2 })).json.revision;
    assert.equal(b, a + 1);
    assert.equal(c, b + 1);
  } finally { await s.close(); }
});

test('snapshot returns the current document with its revision', async () => {
  const s = await startServer();
  try {
    const rev = (await put(s, { n: 7 })).json.revision;
    assert.deepEqual(await s.app.ctx.state.snapshot(), { revision: rev, doc: { n: 7 } });
  } finally { await s.close(); }
});
