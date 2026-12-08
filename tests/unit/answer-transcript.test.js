import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractAnswer } from '../../public/js/lib/answer.js';
import { buildTranscript } from '../../public/js/lib/transcript.js';
import { isValidAnswer, checkRequest, taskPrompt } from '../../server/tasks.js';

test('AC-4: text around one JSON object is ignored; no object or a bad field is a format error; long replies pass', () => {
  assert.deepEqual(extractAnswer('Sure! Here it is:\n```json\n{"prompt": "a {curly} prompt"}\n```\nEnjoy.'), { prompt: 'a {curly} prompt' });
  assert.equal(extractAnswer('No JSON here at all.'), null);
  assert.equal(extractAnswer('{"half": '), null);
  assert.equal(extractAnswer('} backwards {'), null);
  assert.equal(extractAnswer(undefined), null);

  const brief = { title: 't' };
  assert.equal(isValidAnswer('brief', extractAnswer('prose only')), false);
  assert.equal(isValidAnswer('brief', { brief }), false, 'missing reply');
  assert.equal(isValidAnswer('brief', { reply: '', brief }), false, 'empty reply');
  assert.equal(isValidAnswer('brief', { reply: 'hi', brief: 'not an object' }), false);
  assert.equal(isValidAnswer('write-prompt', { prompt: 42 }), false);
  assert.equal(isValidAnswer('edit-prompt', { reply: 'ok' }), false);
  assert.equal(isValidAnswer('spec', { spec: { layers: 'x' } }), false);
  assert.equal(isValidAnswer('revise', { reply: 'r', prompt: 'p' }), false);
  assert.equal(isValidAnswer('variants', { veo: 'a', kling: 'b', runway: '' }), false);

  const longReply = Array.from({ length: 120 }, (_, i) => `word${i}`).join(' ');
  assert.equal(isValidAnswer('brief', { reply: longReply, brief, ready: false }), true);
  assert.equal(isValidAnswer('spec', { spec: { layers: [] } }), true);
  assert.equal(isValidAnswer('revise', { reply: 'r', prompt: 'p', spec: { layers: [] } }), true);
  assert.equal(isValidAnswer('variants', { veo: 'a', kling: 'b', runway: 'c' }), true);
});

test('AC-13: the transcript holds the last 20 non-system messages as USER/CLAUDE lines', () => {
  const messages = [];
  for (let i = 1; i <= 15; i += 1) {
    messages.push({ role: 'user', text: `u${i}` });
    messages.push({ role: 'system', text: `notice ${i}` });
    messages.push({ role: 'claude', text: `c${i}` });
  }
  const lines = buildTranscript(messages).split('\n');
  assert.equal(lines.length, 20);
  assert.equal(lines[0], 'USER: u6');
  assert.equal(lines[1], 'CLAUDE: c6');
  assert.equal(lines.at(-1), 'CLAUDE: c15');
  assert.ok(lines.every((l) => /^(USER|CLAUDE): /.test(l)));
  assert.equal(buildTranscript([{ role: 'user', text: 'a boat at sunset, calm, for Instagram' }]), 'USER: a boat at sunset, calm, for Instagram');
  assert.equal(buildTranscript([]), '');
});

test('task requests and the message sent to Claude', () => {
  assert.equal(checkRequest({ task: 'brief', data: { brief: null, transcript: '' } }), null);
  assert.match(checkRequest({ task: 'nope', data: {} }), /Unknown task/);
  assert.match(checkRequest({ task: 'edit-prompt', data: { brief: null, prompt: 'p', request: '  ' } }), /request/);
  const msg = taskPrompt('edit-prompt', { brief: { title: 'T' }, prompt: 'The prompt', request: 'make it blue', extra: 'ignored' });
  assert.match(msg, /animation-director/);
  assert.match(msg, /^Task: edit-prompt$/m);
  assert.match(msg, /## prompt\nThe prompt/);
  assert.match(msg, /## request\nmake it blue/);
  assert.ok(!msg.includes('ignored'), 'only the task\'s own inputs are sent');
});
