import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatVariantsFile, promptPatch } from '../../public/js/lib/variants.js';
import { applyDone, applyError } from '../../public/js/lib/apply.js';
import { isValidAnswer } from '../../server/tasks.js';
import { emptyProject } from '../../public/js/lib/project.js';
import { MSG } from '../../public/js/lib/messages.js';

const project = () => ({
  ...emptyProject(), stage: 'preview', brief: { title: 'T' }, prompt: 'P', spec: { layers: [] }, version: 2,
  variants: { veo: 'old veo', kling: 'old kling', runway: 'old runway' },
});
const apply = (p, patch) => ({ ...p, ...patch });

test('AC-2: a variants answer missing one prompt or with an empty one is a format error; existing variants stay', () => {
  for (const bad of [{ veo: 'a', kling: 'b' }, { veo: 'a', kling: '', runway: 'c' }, { veo: 'a', kling: 'b', runway: 7 }, { veo: ' ', kling: 'b', runway: 'c' }]) {
    assert.equal(isValidAnswer('variants', bad), false, JSON.stringify(bad));
  }
  const p = project();
  const after = apply(p, applyError(p, MSG.format));
  assert.deepEqual(after.variants, p.variants);
  assert.equal(after.messages.at(-1).text, MSG.format);
});

test('AC-3: revise, edit-prompt, write-prompt or a hand edit that changes the text clears variants; identical text keeps them', () => {
  const p = project();
  assert.equal(apply(p, applyDone(p, 'revise', { reply: 'r', prompt: 'P2', spec: { layers: [] } })).variants, null);
  assert.equal(apply(p, applyDone(p, 'edit-prompt', { reply: 'r', prompt: 'P2' })).variants, null);
  assert.equal(apply(p, applyDone(p, 'write-prompt', { prompt: 'P2' })).variants, null);
  assert.equal(apply(p, promptPatch(p, 'P + hand edit')).variants, null);
  assert.deepEqual(apply(p, applyDone(p, 'revise', { reply: 'r', prompt: 'P', spec: { layers: [1] } })).variants, p.variants);
  assert.deepEqual(apply(p, applyDone(p, 'edit-prompt', { reply: 'r', prompt: 'P' })).variants, p.variants);
  assert.deepEqual(apply(p, applyDone(p, 'write-prompt', { prompt: 'P' })).variants, p.variants);
  assert.deepEqual(apply(p, promptPatch(p, 'P')).variants, p.variants);
});

test('AC-4: generating variants leaves the prompt, spec and version unchanged', () => {
  const p = project();
  const after = apply(p, applyDone(p, 'variants', { veo: 'A', kling: 'B', runway: 'C' }));
  assert.equal(after.prompt, p.prompt);
  assert.deepEqual(after.spec, p.spec);
  assert.equal(after.version, p.version);
  assert.deepEqual(after.variants, { veo: 'A', kling: 'B', runway: 'C' });
});

test('AC-5: the saved file has Veo, Kling, Runway sections in order, each headed by the tool name', () => {
  assert.equal(formatVariantsFile({ runway: 'r prompt', veo: 'v prompt', kling: 'k prompt' }),
    'Veo\nv prompt\n\nKling\nk prompt\n\nRunway\nr prompt\n\n');
});
