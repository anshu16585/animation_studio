import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadProject, emptyProject } from '../../public/js/lib/project.js';
import { createStore } from '../../public/js/lib/store.js';
import { MSG } from '../../public/js/lib/messages.js';
import { fakeTimers, fakeFetch, flush } from '../helpers/fake-timers.js';

const spec = { aspect: '16:9', duration: 4, layers: [] };

test('AC-8 (unit): a project saved at stage export reopens at preview', () => {
  assert.equal(loadProject({ stage: 'export', prompt: 'p', spec, version: 2 }).stage, 'preview');
});

test('AC-22: missing, wrong-typed and inconsistent fields get the §3.3 fallbacks', () => {
  assert.deepEqual(loadProject({}), emptyProject());
  assert.deepEqual(loadProject(null), emptyProject());
  const p = loadProject({ stage: 'nonsense', messages: 'x', brief: [1], prompt: 7, spec: 'no', variants: { veo: 'a' }, version: -1 });
  assert.deepEqual(p, emptyProject());
  assert.equal(loadProject({ stage: 'preview', prompt: 'a prompt' }).stage, 'prompt', 'preview with no spec → prompt');
  assert.equal(loadProject({ stage: 'preview' }).stage, 'brief', 'preview with no spec or prompt → brief');
  assert.equal(loadProject({ stage: 'prompt', prompt: '   ' }).stage, 'brief');
  const msgs = loadProject({ messages: [{ role: 'user', text: 'hi' }, { role: 'robot', text: 'x' }, { role: 'claude' }] }).messages;
  assert.deepEqual(msgs, [{ role: 'user', text: 'hi' }]);
});

test('changes are saved once, 300 ms after the last one', async () => {
  const timers = fakeTimers();
  const fetchFn = fakeFetch(() => ({ body: { ok: true, revision: 1 } }));
  const store = createStore({ fetchFn, timers });
  store.addMessage('user', 'one');
  timers.advance(200);
  store.addMessage('user', 'two');
  timers.advance(299);
  assert.equal(fetchFn.calls.length, 0);
  timers.advance(1);
  await flush();
  assert.equal(fetchFn.calls.length, 1);
  assert.deepEqual(fetchFn.calls[0].body.messages.map((m) => m.text), ['one', 'two']);
});

test('AC-21: notices are never saved, and a failing save shows its notice once', async () => {
  const timers = fakeTimers();
  let fail = true;
  const fetchFn = fakeFetch(() => (fail ? { throws: true } : { body: { ok: true, revision: 3 } }));
  const store = createStore({ fetchFn, timers });
  store.showNotice('setup-key', MSG.noKey);
  store.addMessage('user', 'hello');
  timers.advance(300);
  await flush();
  assert.deepEqual(store.notices.map((n) => n.key), ['setup-key', 'save-failed']);
  // The failure notice doesn't schedule another save: no save loop.
  timers.advance(5000);
  await flush();
  assert.equal(fetchFn.calls.length, 1);
  // A second failing change doesn't add a second notice.
  store.addMessage('user', 'again');
  timers.advance(300);
  await flush();
  assert.equal(store.notices.filter((n) => n.key === 'save-failed').length, 1);
  for (const call of fetchFn.calls) assert.ok(!JSON.stringify(call.body).includes(MSG.noKey) && !JSON.stringify(call.body).includes(MSG.saveFailed));
  // When saving works again the notice clears.
  fail = false;
  store.addMessage('user', 'third');
  timers.advance(300);
  await flush();
  assert.deepEqual(store.notices.map((n) => n.key), ['setup-key']);
});

test('saveNow replaces the waiting save, returns the revision and holds other saves until release', async () => {
  const timers = fakeTimers();
  let rev = 10;
  const fetchFn = fakeFetch(() => ({ body: { ok: true, revision: ++rev } }));
  const store = createStore({ fetchFn, timers });
  store.update({ stage: 'export' });
  const revision = await store.saveNow();
  assert.equal(revision, 11);
  assert.equal(fetchFn.calls.length, 1);
  assert.equal(fetchFn.calls[0].body.stage, 'export');
  store.addMessage('system', 'held');
  timers.advance(1000);
  await flush();
  assert.equal(fetchFn.calls.length, 1, 'no save while held');
  store.release();
  timers.advance(300);
  await flush();
  assert.equal(fetchFn.calls.length, 2);
});

test('load restores a saved project through the fallbacks', async () => {
  const fetchFn = fakeFetch(() => ({ body: { stage: 'export', prompt: 'p', spec, version: 2, messages: [] } }));
  const store = createStore({ fetchFn, timers: fakeTimers() });
  await store.load();
  assert.equal(store.project.stage, 'preview');
  assert.equal(store.project.version, 2);
});
