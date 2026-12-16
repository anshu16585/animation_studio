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

/** Work whose result the test hands over later, like a Claude task or a save still running. */
function pending() {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  const seen = {};
  const work = ({ signal, isCurrent }) => { seen.signal = signal; seen.isCurrent = isCurrent; return promise; };
  return { work, resolve, seen };
}

test('AC-20: a result arriving after Start over leaves the new, empty project unchanged', async () => {
  const store = createStore({ fetchFn: fakeFetch(() => ({ body: { revision: 1 } })), timers: fakeTimers() });
  const lock = createLock();
  store.update({ stage: 'prompt', prompt: 'old prompt' });
  const job = pending();
  let cancelled = false;
  let finished = false;
  const running = lock.run('task', job.work, {
    onCancel: () => { cancelled = true; },
    finish: (r) => { finished = true; store.update({ prompt: r.prompt, stage: 'preview' }); },
  });
  assert.equal(lock.state, 'task');
  // Start over
  lock.cancel();
  store.reset();
  assert.equal(cancelled, true);
  assert.equal(job.seen.signal.aborted, true, 'the running work is told to stop');
  assert.equal(job.seen.isCurrent(), false, 'progress from the cancelled work is ignored');
  assert.equal(lock.state, 'idle');
  // The late result for the cancelled task
  job.resolve({ prompt: 'late prompt' });
  const outcome = await running;
  assert.equal(outcome.current, false);
  assert.equal(finished, false);
  assert.equal(store.project.prompt, '');
  assert.equal(store.project.stage, 'brief');
  assert.equal(lock.state, 'idle');
});

test('a second job cannot start while one runs, so Start over still stops the first', async () => {
  const lock = createLock();
  const first = pending();
  const running = lock.run('task', first.work);
  let secondCalled = false;
  const second = await lock.run('recording', () => { secondCalled = true; });
  assert.deepEqual(second, { started: false, current: false });
  assert.equal(secondCalled, false);
  assert.equal(lock.state, 'task');
  lock.cancel();
  assert.equal(first.seen.signal.aborted, true);
  first.resolve('late');
  assert.equal((await running).current, false);
});

test('a finished job is applied while still locked, then unlocks (or stays saved)', async () => {
  const lock = createLock();
  const states = [];
  const task = await lock.run('task', async () => 'answer', { finish: (r) => { states.push([r, lock.state]); } });
  assert.deepEqual(task, { started: true, current: true, result: 'answer' });
  assert.deepEqual(states, [['answer', 'task']]);
  assert.equal(lock.state, 'idle');
  await lock.run('recording', async () => ({ ok: true }), { finish: () => 'saved' });
  assert.equal(lock.state, 'saved');
  lock.keepEditing();
  await lock.run('recording', async () => ({ ok: false }), { finish: () => 'idle' });
  assert.equal(lock.state, 'idle');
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
