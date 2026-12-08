import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { APP_ROOT } from '../../server/config.js';

const SKILLS = join(APP_ROOT, 'studio-skills', 'skills');
const reference = readFileSync(join(SKILLS, 'animation-director', 'references', 'spec-format.md'), 'utf8');
const spec002 = readFileSync(join(APP_ROOT, 'Docs', 'specs', 'SPEC-002-animation-format-and-player.md'), 'utf8');
const section = (from, to) => spec002.slice(spec002.indexOf(from), spec002.indexOf(to));

/** Removes source notes ([DIRECTIONAL: …], `Docs/SPEC.md` §…, (SPEC-00x …)) that aren't part of the format. */
function formatText(text) {
  return text
    .replace(/\[DIRECTIONAL[^\]]*\]/g, '')
    .replace(/`Docs\/SPEC\.md`[^|.)\n]*/g, '')
    .replace(/\((?:SPEC-\d{3}|BR-[A-Z]+-\d)[^)]*\)/g, '')
    .replace(/Source for steps[^\n]*/g, '')
    .replace(/^#.*$/gm, ''); // headings carry section numbers, not format values
}

test('AC-17: every field, enum value, range and default of SPEC-002 §3.2–§3.5 appears in the format reference', () => {
  const formatSections = formatText(section('### 3.1 Frame size', '### 3.6 Player'));
  const codeTokens = new Set([...formatSections.matchAll(/`([^`]+)`/g)].map((m) => m[1]));
  const numbers = new Set([...formatSections.matchAll(/(?<![\w.#§-])\d+(?:\.\d+)?(?:–\d+(?:\.\d+)?)?(?![\w])/g)].map((m) => m[0]));
  assert.ok(codeTokens.size > 100, `found ${codeTokens.size} code tokens`);
  const missing = [...codeTokens].filter((t) => !reference.includes(t));
  assert.deepEqual(missing, [], 'code tokens missing from the reference');
  const missingNums = [...numbers].filter((n) => !reference.includes(n));
  assert.deepEqual(missingNums, [], 'numbers missing from the reference');
});

test('AC-17: each craft rule of SPEC-002 §3.7 appears in the format reference', () => {
  const craft = formatText(section('### 3.7 Craft guidance', '## 4. Rules'));
  const rules = craft.split('\n').filter((l) => l.startsWith('- ')).map((l) => l.trim());
  assert.equal(rules.length, 7);
  for (const rule of rules) assert.ok(reference.includes(rule), `missing craft rule: ${rule}`);
});

const BUNDLED = ['scripting-and-storyboarding', 'storytelling-and-narrative', 'idea-generation-and-ideation', 'short-form-video-script', 'ai-video', 'veo-3', 'kling', 'runway'];

test('AC-18: the eight bundled skills ship with SKILL.md, references and no evals, beside the MIT licence', () => {
  for (const name of BUNDLED) {
    const dir = join(SKILLS, name);
    assert.ok(existsSync(join(dir, 'SKILL.md')), `${name}/SKILL.md`);
    assert.match(readFileSync(join(dir, 'SKILL.md'), 'utf8'), new RegExp(`^---\\nname: ${name}\\n`), `${name} frontmatter`);
    assert.ok(statSync(join(dir, 'references')).isDirectory(), `${name}/references`);
    assert.ok(!existsSync(join(dir, 'evals')), `${name} has no evals/`);
  }
  const licence = readFileSync(join(APP_ROOT, 'studio-skills', 'THIRD-PARTY-LICENSES.md'), 'utf8');
  assert.match(licence, /MIT License/);
  assert.match(licence, /Frank Heijdenrijk/);
  assert.match(licence, /Permission is hereby granted, free of charge/);
});

test('the app\'s skills live in their own plugin folder, apart from developer skills (BR-FLOW-12)', () => {
  const manifest = JSON.parse(readFileSync(join(APP_ROOT, 'studio-skills', '.claude-plugin', 'plugin.json'), 'utf8'));
  assert.equal(manifest.name, 'studio');
  const devSkills = join(APP_ROOT, '.claude', 'skills');
  const dev = existsSync(devSkills) ? readdirSync(devSkills) : [];
  for (const name of ['animation-director', ...BUNDLED]) assert.ok(!dev.includes(name), `${name} not in .claude/skills`);
  assert.match(readFileSync(join(SKILLS, 'animation-director', 'SKILL.md'), 'utf8'), /^---\nname: animation-director\n/);
});
