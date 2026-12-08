import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const root = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

test('AC-13: manifest declares exactly the two runtime dependencies and no dev dependencies', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.deepEqual(Object.keys(pkg.dependencies).sort(), ['@anthropic-ai/claude-agent-sdk', 'ffmpeg-static']);
  assert.equal(pkg.devDependencies, undefined);
  assert.equal(pkg.optionalDependencies, undefined);
});

test('AC-15: ignore list covers .env, data/, output/ and installed dependencies', () => {
  const lines = read('.gitignore').split('\n').map((l) => l.trim());
  for (const entry of ['.env', 'data/', 'output/', 'node_modules/']) assert.ok(lines.includes(entry), entry);
});

test('.env.example lists every setting and carries no secret', () => {
  const env = read('.env.example');
  for (const key of ['ANTHROPIC_API_KEY', 'PORT', 'CLAUDE_MODEL', 'OPEN_BROWSER']) assert.match(env, new RegExp(`^${key}=`, 'm'));
  assert.match(env, /^ANTHROPIC_API_KEY=$/m);
});

test('bundled video converter is installed and can encode H.264', () => {
  const ffmpeg = createRequire(import.meta.url)('ffmpeg-static');
  assert.ok(ffmpeg && existsSync(ffmpeg), `bundled converter missing at ${ffmpeg}; run npm install`);
  const r = spawnSync(ffmpeg, ['-hide_banner', '-encoders'], { encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /libx264/);
});
