import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig, claudeEnv, parseEnvFile, ConfigError } from '../../server/config.js';

const emptyRoot = () => mkdtempSync(join(tmpdir(), 'studio-cfg-'));

test('parseEnvFile reads KEY=VALUE, skips comments and strips quotes', () => {
  assert.deepEqual(parseEnvFile('# c\nA=1\n\nB = "two"\nC=\'3\'\nbad\n'), { A: '1', B: 'two', C: '3' });
});

test('defaults with no .env and an empty shell', () => {
  const root = emptyRoot();
  try {
    const c = loadConfig({ env: {}, root });
    assert.equal(c.port, 5173);
    assert.equal(c.openBrowser, true);
    assert.equal(c.apiKey, undefined);
    assert.equal(c.taskTimeoutMs, 300_000);
    assert.equal(c.dataDir, join(root, 'data'));
    assert.equal(c.outputDir, join(root, 'output'));
  } finally { rmSync(root, { recursive: true }); }
});

test('invalid PORT is a ConfigError naming PORT', () => {
  const root = emptyRoot();
  try {
    for (const PORT of ['abc', '0', '70000', '5173.5']) {
      assert.throws(() => loadConfig({ env: { PORT }, root }), (e) => e instanceof ConfigError && /PORT/.test(e.message));
    }
  } finally { rmSync(root, { recursive: true }); }
});

test('OPEN_BROWSER=0 in .env turns the browser off', () => {
  const root = emptyRoot();
  try {
    writeFileSync(join(root, '.env'), 'OPEN_BROWSER=0\n');
    assert.equal(loadConfig({ env: {}, root }).openBrowser, false);
  } finally { rmSync(root, { recursive: true }); }
});

test('the integration environment carries only the app key, system basics and privacy switches', () => {
  const shell = {
    PATH: '/bin', HOME: '/home/u',
    ANTHROPIC_API_KEY: 'sk-shell-other', ANTHROPIC_AUTH_TOKEN: 'tok', CLAUDE_CODE_OAUTH_TOKEN: 'oauth',
    ANTHROPIC_BASE_URL: 'https://elsewhere.test', CLAUDE_CODE_USE_BEDROCK: '1', CLAUDE_CODE_USE_VERTEX: '1',
    HTTPS_PROXY: 'http://proxy.test', SECRET_THING: 'x',
  };
  const env = claudeEnv({ apiKey: 'sk-app', claudeConfigDir: '/data/claude-config' }, shell);
  assert.equal(env.ANTHROPIC_API_KEY, 'sk-app');
  assert.equal(env.CLAUDE_CONFIG_DIR, '/data/claude-config');
  for (const k of ['DISABLE_TELEMETRY', 'DISABLE_ERROR_REPORTING', 'CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC', 'CLAUDE_CODE_DISABLE_BUNDLED_SKILLS']) assert.equal(env[k], '1', k);
  for (const k of ['ANTHROPIC_AUTH_TOKEN', 'CLAUDE_CODE_OAUTH_TOKEN', 'ANTHROPIC_BASE_URL', 'CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX', 'HTTPS_PROXY', 'SECRET_THING']) {
    assert.equal(env[k], undefined, k);
  }
  assert.equal(env.PATH, '/bin');
});
