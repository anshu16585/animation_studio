import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recordingTime, saveVideo, MESSAGES } from '../../public/js/recorder.js';

test('the recording clock never goes below 0 or past the duration', () => {
  // rAF's frame time can be a few ms before the moment recording started.
  assert.equal(recordingTime(996, 1000, 3), 0);
  assert.equal(recordingTime(2500, 1000, 3), 1.5);
  assert.equal(recordingTime(9000, 1000, 3), 3);
});

test('a tab already hidden when recording would start cancels the save with the hidden-tab message', async () => {
  const saved = { setTimeout: globalThis.setTimeout, document: globalThis.document, fetch: globalThis.fetch, MediaRecorder: globalThis.MediaRecorder };
  let uploaded = false;
  let formatAsked = false;
  globalThis.setTimeout = () => 0; // the 5 s font wait never needs to fire
  globalThis.document = { hidden: true, fonts: { load: async () => [] } };
  globalThis.fetch = async () => { uploaded = true; return new Response('{}'); };
  globalThis.MediaRecorder = { isTypeSupported: () => { formatAsked = true; return true; } };
  try {
    const store = { saveNow: async () => 4, project: { spec: { duration: 2, layers: [] } } };
    const outcome = await saveVideo({ store, player: {}, signal: new AbortController().signal, onPhase: () => {} });
    assert.deepEqual(outcome, { ok: false, message: MESSAGES.hidden });
    assert.equal(formatAsked, false, 'nothing was recorded');
    assert.equal(uploaded, false, 'nothing was uploaded');
  } finally {
    Object.assign(globalThis, saved);
  }
});
