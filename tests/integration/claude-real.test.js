import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { query } from '@anthropic-ai/claude-agent-sdk';
import { loadConfig } from '../../server/config.js';
import { buildOptions } from '../../server/claude.js';
import { tempDir } from '../helpers/server.js';

test('AC-3: the real integration starts with only the read and skill tools, no tool servers, and the app key', { timeout: 90_000 }, async () => {
  const t = tempDir();
  try {
    const config = loadConfig({ envFile: null, env: { ANTHROPIC_API_KEY: 'sk-ant-dummy-for-startup-report', STUDIO_DATA_DIR: join(t.dir, 'data') } });
    const abort = new AbortController();
    const options = buildOptions(config, abort);
    // Nothing may reach Anthropic during tests: send the first API call to a closed local port.
    options.env = { ...options.env, ANTHROPIC_BASE_URL: 'http://127.0.0.1:9' };
    let report = null;
    try {
      for await (const msg of query({ prompt: 'Task: brief', options })) {
        if (msg.type === 'system' && msg.subtype === 'init') { report = msg; abort.abort(); break; }
      }
    } catch (err) {
      if (!abort.signal.aborted) throw err;
    }
    assert.ok(report, 'the start-up report arrived');
    assert.deepEqual([...report.tools].sort(), ['Read', 'Skill']);
    assert.deepEqual(report.mcp_servers, []);
    assert.equal(report.apiKeySource, 'ANTHROPIC_API_KEY');
    const studioSkills = report.skills.filter((s) => s.startsWith('studio:'));
    assert.ok(studioSkills.includes('studio:animation-director'), report.skills.join(', '));
    const foreign = report.skills.filter((s) => !s.startsWith('studio:'));
    assert.deepEqual(foreign.filter((s) => /^build|social-media-skills:/.test(s)), [], 'no developer or personal skills');
    assert.ok(foreign.length <= 4, `bundled skills are switched off; left: ${foreign.join(', ')}`);
    console.log(`  start-up report: plugins=${report.plugins.map((p) => p.name).join(',')} skills=${report.skills.length} (non-studio: ${foreign.join(',') || 'none'})`);
  } finally { t.cleanup(); }
});
