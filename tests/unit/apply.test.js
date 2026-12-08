import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyDone, applyError } from '../../public/js/lib/apply.js';
import { emptyProject } from '../../public/js/lib/project.js';

const base = () => ({
  ...emptyProject(),
  stage: 'preview',
  messages: [{ role: 'user', text: 'slower start' }],
  brief: { title: 'Sunset Sail' },
  prompt: 'P1',
  spec: { layers: [{ type: 'circle' }] },
  variants: { veo: 'v', kling: 'k', runway: 'r' },
  version: 2,
});
const apply = (p, patch) => ({ ...p, ...patch });

test('AC-12: after any failed task the brief, prompt, spec, version and stage are unchanged', () => {
  for (const stage of ['brief', 'prompt', 'preview']) {
    const before = { ...base(), stage };
    const after = apply(before, applyError(before, 'Claude answered in an unexpected format. Please try again.'));
    for (const k of ['brief', 'prompt', 'spec', 'version', 'stage', 'variants']) assert.deepEqual(after[k], before[k], k);
    assert.deepEqual(after.messages, [...before.messages, { role: 'system', text: 'Claude answered in an unexpected format. Please try again.' }]);
    assert.equal(after.messages[0].text, 'slower start', 'the user\'s message stays');
  }
});

test('done results per task (§3.3)', () => {
  const p = base();
  const brief = apply(p, applyDone(p, 'brief', { reply: 'Two questions?', brief: { title: 'New' }, ready: true }));
  assert.deepEqual(brief.brief, { title: 'New' });
  assert.deepEqual(brief.messages.at(-1), { role: 'claude', text: 'Two questions?' });

  const written = apply({ ...p, stage: 'brief' }, applyDone(p, 'write-prompt', { prompt: 'P2' }));
  assert.equal(written.stage, 'prompt');
  assert.equal(written.prompt, 'P2');
  assert.equal(written.variants, null, 'a new prompt text clears variants');

  const same = apply(p, applyDone(p, 'edit-prompt', { reply: 'No change needed.', prompt: 'P1' }));
  assert.deepEqual(same.variants, p.variants, 'the same text keeps variants');

  const rendered = apply({ ...p, stage: 'prompt' }, applyDone(p, 'spec', { spec: { layers: [] } }));
  assert.equal(rendered.stage, 'preview');
  assert.equal(rendered.version, 3);

  const revised = apply(p, applyDone(p, 'revise', { reply: 'Sun is orange.', prompt: 'P1 orange', spec: { layers: [{ type: 'rect' }] } }));
  assert.equal(revised.version, 3);
  assert.equal(revised.prompt, 'P1 orange');
  assert.deepEqual(revised.spec, { layers: [{ type: 'rect' }] });
  assert.equal(revised.variants, null);
  assert.equal(revised.stage, 'preview');

  const v = apply(p, applyDone(p, 'variants', { veo: 'A', kling: 'B', runway: 'C', extra: 1 }));
  assert.deepEqual(v.variants, { veo: 'A', kling: 'B', runway: 'C' });
  assert.equal(v.prompt, p.prompt);
  assert.equal(v.version, p.version);
  assert.deepEqual(v.spec, p.spec);
});
