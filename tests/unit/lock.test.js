import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLock, isEnabled } from '../../public/js/lib/lock.js';
import { createStore } from '../../public/js/lib/store.js';
import { fakeTimers, fakeFetch } from '../helpers/fake-timers.js';

test('§3.4.1: while a task runs only copy, player, toggles and Start over are enabled', () => {
  for (const c of ['chat', 'promptText', 'stage', 'keepEditing']) assert.equal(isEnabled(c, 'task'), false, c);
  for (const c of ['copy', 'player', 'toggle', 'startOver']) assert.equal(isEnabled(c, 'task'), true, c);
  assert.equal(isEnabled('player', 'recording'), false);
  assert.equal(isEnabled('openFolder', 'recording'), false);
  for (const c of ['keepEditing', 'openFolder', 'copy', 'startOver']) assert.equal(isEnabled(c, 'saved'), true, c);
  for (const c of ['chat', 'promptText', 'stage']) assert.equal(isEnabled(c, 'saved'), false, c);
});

test('AC-20: a result arriving after Start over leaves the new, empty project unchanged', () => {
  const store = createStore({ fetchFn: fakeFetch(() => ({ body: { revision: 1 } })), timers: fakeTimers() });
  const lock = createLock();
  store.update({ stage: 'prompt', prompt: 'old prompt' });
  let aborted = false;
  const token = lock.begin('task', () => { aborted = true; });
  // Start over
  lock.cancel();
  store.reset();
  assert.equal(aborted, true);
  assert.equal(lock.state, 'idle');
  // The late result for the cancelled task
  if (lock.isCurrent(token)) store.update({ prompt: 'late prompt', stage: 'preview' });
  lock.end(token);
  assert.equal(store.project.prompt, '');
  assert.equal(store.project.stage, 'brief');
});

test('a finished save stays locked until Keep editing; a cancelled save cannot reach the saved state', () => {
  const lock = createLock();
  const t = lock.begin('recording');
  lock.saved(t);
  assert.equal(lock.state, 'saved');
  lock.keepEditing();
  assert.equal(lock.state, 'idle');
  const t2 = lock.begin('recording');
  lock.cancel();
  lock.saved(t2);
  assert.equal(lock.state, 'idle');
});
