import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { titleSlug, timestamp, createSaveFolder } from '../../server/slug.js';
import { tempDir } from '../helpers/server.js';

test('AC-10: slug rules', () => {
  assert.equal(titleSlug('Sunset Sail!'), 'sunset-sail');
  assert.equal(titleSlug('★★★'), 'animation');
  assert.equal(titleSlug(''), 'animation');
  assert.equal(titleSlug(undefined), 'animation');
  assert.equal(titleSlug('a'.repeat(100)), 'a'.repeat(60));
  assert.equal(titleSlug(`${'b'.repeat(59)} end`), 'b'.repeat(59));
  assert.equal(titleSlug('Café Noir'), 'caf-noir');
  assert.equal(titleSlug('  --Hello,   World--  '), 'hello-world');
});

test('timestamps use local time as YYYY-MM-DD_HHMMSS', () => {
  assert.equal(timestamp(new Date(2026, 11, 7, 14, 5, 9)), '2026-12-07_140509');
});

test('AC-8 (folders): two saves in the same second get two folders, the second with -2', async () => {
  const t = tempDir();
  try {
    const at = new Date(2026, 11, 7, 14, 5, 9);
    const [a, b, c] = await Promise.all([1, 2, 3].map(() => createSaveFolder(t.dir, 'Sunset Sail', at)));
    assert.deepEqual(readdirSync(t.dir).sort(), ['sunset-sail_2026-12-07_140509', 'sunset-sail_2026-12-07_140509-2', 'sunset-sail_2026-12-07_140509-3']);
    assert.equal(new Set([a, b, c]).size, 3);
  } finally { t.cleanup(); }
});
