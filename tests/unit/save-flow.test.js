import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../../public/js/lib/store.js';
import { fakeTimers, fakeFetch, flush } from '../helpers/fake-timers.js';

test('AC-20: the save before recording replaces the pending save, and no other save is sent before the upload answers', async () => {
  const timers = fakeTimers();
  let revision = 4;
  const fetchFn = fakeFetch(() => ({ body: { ok: true, revision: ++revision } }));
  const store = createStore({ fetchFn, timers });
  store.addMessage('user', 'make the sun orange'); // a delayed save is waiting
  timers.advance(100);
  store.update({ stage: 'export' }); // step 1
  const rev = await store.saveNow(); // step 2
  assert.equal(fetchFn.calls.length, 1, 'one save, not the delayed one plus another');
  assert.equal(fetchFn.calls[0].body.stage, 'export');
  assert.equal(fetchFn.calls[0].body.messages.length, 1);
  assert.equal(rev, 5);
  // Anything that changes the project while recording and uploading isn't saved yet,
  // so the server's revision still equals `rev` when the upload arrives.
  store.addMessage('system', 'something during the upload');
  timers.advance(10_000);
  await flush();
  assert.equal(fetchFn.calls.length, 1);
  // The upload answered: saving resumes.
  store.release();
  timers.advance(300);
  await flush();
  assert.equal(fetchFn.calls.length, 2);
});

test('a failed immediate save releases the hold, so later changes are saved again', async () => {
  const timers = fakeTimers();
  let fail = true;
  const fetchFn = fakeFetch(() => (fail ? { throws: true } : { body: { revision: 1 } }));
  const store = createStore({ fetchFn, timers });
  store.update({ stage: 'export' });
  await assert.rejects(store.saveNow());
  fail = false;
  store.update({ stage: 'preview' });
  timers.advance(300);
  await flush();
  assert.equal(fetchFn.calls.length, 2);
  assert.equal(fetchFn.calls[1].body.stage, 'preview');
});
