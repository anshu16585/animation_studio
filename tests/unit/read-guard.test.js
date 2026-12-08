import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isReadAllowed } from '../../server/read-guard.js';
import { tempDir } from '../helpers/server.js';

test('AC-3b: reads are allowed inside the skill folder and refused everywhere else', () => {
  const t = tempDir();
  try {
    const app = t.dir;
    const skills = join(app, 'studio-skills');
    mkdirSync(join(skills, 'skills', 'animation-director', 'references'), { recursive: true });
    writeFileSync(join(skills, 'skills', 'animation-director', 'SKILL.md'), 'x');
    writeFileSync(join(app, '.env'), 'ANTHROPIC_API_KEY=secret');
    mkdirSync(join(app, 'data'));
    mkdirSync(join(app, 'output'));
    writeFileSync(join(app, 'data', 'state.json'), '{}');
    symlinkSync(join(app, '.env'), join(skills, 'skills', 'sneaky-link.md'));
    symlinkSync(join(app, 'data'), join(skills, 'skills', 'data-link'));

    assert.ok(isReadAllowed(join(skills, 'skills', 'animation-director', 'SKILL.md'), skills));
    assert.ok(isReadAllowed('skills/animation-director/SKILL.md', skills), 'relative to the skill folder');
    assert.ok(isReadAllowed(join(skills, 'skills', 'animation-director', 'references', 'not-yet.md'), skills), 'a missing file inside is fine');

    assert.ok(!isReadAllowed(join(app, '.env'), skills), '.env');
    assert.ok(!isReadAllowed(join(app, 'data', 'state.json'), skills), 'data/');
    assert.ok(!isReadAllowed(join(app, 'output'), skills), 'output/');
    assert.ok(!isReadAllowed(join(skills, '..', '.env'), skills), '.. escape');
    assert.ok(!isReadAllowed('../.env', skills), 'relative .. escape');
    assert.ok(!isReadAllowed(join(skills, 'skills', 'sneaky-link.md'), skills), 'link to a file outside');
    assert.ok(!isReadAllowed(join(skills, 'skills', 'data-link', 'state.json'), skills), 'link to a folder outside');
    assert.ok(!isReadAllowed(skills, skills), 'the folder itself is not a file inside it');
    assert.ok(!isReadAllowed(`${skills}-evil/x.md`, skills), 'a sibling folder sharing the prefix');
    assert.ok(!isReadAllowed('', skills));
    assert.ok(!isReadAllowed(undefined, skills));
    assert.ok(!isReadAllowed(`${skills}/a\0b`, skills));
  } finally { t.cleanup(); }
});
