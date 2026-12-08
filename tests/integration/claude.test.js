import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { request } from 'node:http';
import { startServer, call, runTask, FAKE_CLAUDE, tempDir } from '../helpers/server.js';
import { control, init, skillUse, success, sleep } from '../fakes/fake-claude.mjs';
import { APP_ROOT } from '../../server/config.js';
import { MSG } from '../../public/js/lib/messages.js';

const fakeEnv = (extra = {}) => ({ ANTHROPIC_API_KEY: 'sk-test-key', STUDIO_FAKE_CLAUDE: FAKE_CLAUDE, ...extra });
const BRIEF_DATA = { brief: null, transcript: 'USER: a boat at sunset' };
const BRIEF_ANSWER = { reply: 'Which way should the boat sail?', brief: { title: 'Sunset Sail' }, ready: false };

beforeEach(() => { control.calls.length = 0; control.script = null; });

test('AC-2: a run enables exactly the app\'s skills, loads no user or project settings, and uses an app-owned config folder', async () => {
  const s = await startServer({ env: fakeEnv() });
  try {
    control.script = async function* ({ options }) { yield init(options); yield success(BRIEF_ANSWER); };
    const r = await runTask(s.port, 'brief', BRIEF_DATA);
    assert.equal(r.events.at(-1).type, 'done');
    const { options } = control.calls[0];
    const skillsDir = join(APP_ROOT, 'studio-skills');
    assert.deepEqual(options.settingSources, []);
    assert.deepEqual(options.plugins, [{ type: 'local', path: skillsDir }]);
    assert.deepEqual(options.skills, [
      'studio:ai-video', 'studio:animation-director', 'studio:idea-generation-and-ideation', 'studio:kling', 'studio:runway',
      'studio:scripting-and-storyboarding', 'studio:short-form-video-script', 'studio:storytelling-and-narrative', 'studio:veo-3',
    ]);
    assert.deepEqual(options.tools, ['Skill', 'Read']);
    assert.deepEqual(options.mcpServers, {});
    assert.equal(options.strictMcpConfig, true);
    assert.equal(options.cwd, skillsDir);
    assert.equal(options.persistSession, false);
    assert.equal(options.maxTurns, 16);
    assert.equal(options.env.CLAUDE_CONFIG_DIR, join(s.config.dataDir, 'claude-config'));
    assert.ok(options.env.CLAUDE_CONFIG_DIR.startsWith(s.config.dataDir + sep));
  } finally { await s.close(); }
});

test('the run\'s hooks refuse reads outside the skill folder, other tools, and skill shell commands', async () => {
  const s = await startServer({ env: fakeEnv() });
  try {
    control.script = async function* ({ options }) { yield success(BRIEF_ANSWER); };
    await runTask(s.port, 'brief', BRIEF_DATA);
    const { options } = control.calls[0];
    const pre = options.hooks.PreToolUse[0].hooks[0];
    const decision = async (tool_name, tool_input) => (await pre({ hook_event_name: 'PreToolUse', tool_name, tool_input }, 'id', {})).hookSpecificOutput?.permissionDecision ?? 'allow';
    assert.equal(await decision('Read', { file_path: join(APP_ROOT, 'studio-skills', 'skills', 'animation-director', 'SKILL.md') }), 'allow');
    assert.equal(await decision('Read', { file_path: join(APP_ROOT, '.env') }), 'deny');
    assert.equal(await decision('Read', { file_path: join(s.config.dataDir, 'state.json') }), 'deny');
    assert.equal(await decision('Skill', { skill: 'studio:animation-director' }), 'allow');
    for (const tool of ['Bash', 'Write', 'Edit', 'WebFetch', 'WebSearch', 'Glob']) assert.equal(await decision(tool, {}), 'deny', tool);
    const shell = await options.hooks.PreSkillShellCommand[0].hooks[0]({ hook_event_name: 'PreSkillShellCommand' }, undefined, {});
    assert.equal(shell.hookSpecificOutput.permissionDecision, 'deny');
  } finally { await s.close(); }
});

test('AC-5: status for each skill used (prefix removed), then exactly one done, then the stream ends', async () => {
  const s = await startServer({ env: fakeEnv() });
  try {
    control.script = async function* ({ options }) {
      yield init(options);
      yield skillUse('studio:animation-director');
      yield { type: 'assistant', message: { content: [{ type: 'text', text: 'thinking' }] } };
      yield skillUse('studio:storytelling-and-narrative');
      yield success(`Here you go:\n${JSON.stringify(BRIEF_ANSWER)}\nThanks`);
    };
    const r = await runTask(s.port, 'brief', BRIEF_DATA);
    assert.equal(r.status, 200);
    assert.match(r.headers['content-type'], /text\/event-stream/);
    assert.deepEqual(r.events, [
      { type: 'status', text: 'Using skill: animation-director' },
      { type: 'status', text: 'Using skill: storytelling-and-narrative' },
      { type: 'done', data: BRIEF_ANSWER },
    ]);
    assert.equal(s.app.ctx.claude.running, false);
  } finally { await s.close(); }
});

test('an answer that fails "Valid when" ends with the format error', async () => {
  const s = await startServer({ env: fakeEnv() });
  try {
    control.script = async function* () { yield success('I would love to help, but here is prose.'); };
    const r = await runTask(s.port, 'brief', BRIEF_DATA);
    assert.deepEqual(r.events, [{ type: 'error', message: MSG.format }]);
    control.script = async function* () { yield success({ reply: 'hi' }); };
    assert.deepEqual((await runTask(s.port, 'brief', BRIEF_DATA)).events, [{ type: 'error', message: MSG.format }]);
  } finally { await s.close(); }
});

test('AC-6: unknown task or missing input → 400; a second request while one runs → 409; a foreign origin → 403', async () => {
  const s = await startServer({ env: fakeEnv() });
  try {
    assert.equal((await runTask(s.port, 'dance', {})).status, 400);
    assert.equal((await runTask(s.port, 'brief', { brief: null })).status, 400, 'missing transcript');
    assert.equal((await runTask(s.port, 'revise', { prompt: 'p', request: 'r' })).status, 400, 'missing spec');
    assert.equal((await runTask(s.port, 'write-prompt', { brief: null, transcript: '' })).status, 400, 'write-prompt needs a brief');
    const noData = await call(s.port, { method: 'POST', path: '/api/claude', body: { task: 'brief' } });
    assert.equal(noData.status, 400);
    assert.equal(typeof noData.json.error, 'string');

    let release;
    const gate = new Promise((r) => { release = r; });
    control.script = async function* () { await gate; yield success(BRIEF_ANSWER); };
    const first = runTask(s.port, 'brief', BRIEF_DATA);
    while (!s.app.ctx.claude.running) await sleep(5);
    const second = await runTask(s.port, 'brief', BRIEF_DATA);
    assert.equal(second.status, 409);
    assert.equal(second.json.error, MSG.busy);
    release();
    assert.equal((await first).events.at(-1).type, 'done');

    const foreign = await call(s.port, { method: 'POST', path: '/api/claude', headers: { origin: 'https://example.com' }, body: { task: 'brief', data: BRIEF_DATA } });
    assert.equal(foreign.status, 403);
    assert.equal(control.calls.length, 1, 'refused requests never start a run');
  } finally { await s.close(); }
});

test('AC-7: missing integration and missing key → 503 before any run, even with a Claude login saved', async () => {
  const home = tempDir();
  try {
    mkdirSync(join(home.dir, '.claude'));
    writeFileSync(join(home.dir, '.claude', '.credentials.json'), '{"claudeAiOauth":{"accessToken":"saved-login"}}');
    const noSdk = await startServer({ env: { ANTHROPIC_API_KEY: 'sk-test', HOME: home.dir }, sdkInstalled: () => false });
    try {
      const r = await runTask(noSdk.port, 'brief', BRIEF_DATA);
      assert.equal(r.status, 503);
      assert.equal(r.json.error, MSG.install);
    } finally { await noSdk.close(); }
    const noKey = await startServer({ env: fakeEnv({ ANTHROPIC_API_KEY: '', HOME: home.dir, CLAUDE_CODE_OAUTH_TOKEN: 'oauth-token' }) });
    try {
      const r = await runTask(noKey.port, 'brief', BRIEF_DATA);
      assert.equal(r.status, 503);
      assert.equal(r.json.error, MSG.noKey);
      assert.equal(control.calls.length, 0);
    } finally { await noKey.close(); }
  } finally { home.cleanup(); }
});

test('AC-7: a rejected key, exhausted turns and the timeout each produce their §6 error', async () => {
  const s = await startServer({ env: fakeEnv({ STUDIO_TASK_TIMEOUT_S: '0.3' }) });
  try {
    control.script = async function* () {
      yield { type: 'assistant', error: 'authentication_failed', message: { content: [{ type: 'text', text: 'Invalid API key' }] } };
      yield { type: 'result', subtype: 'success', is_error: true, result: 'Invalid API key · Fix external API key', num_turns: 1 };
    };
    assert.deepEqual((await runTask(s.port, 'brief', BRIEF_DATA)).events, [{ type: 'error', message: MSG.rejectedKey('shell') }]);
    assert.match(MSG.rejectedKey('shell'), /your shell environment/);
    assert.match(MSG.rejectedKey('.env'), /the .env file/);

    control.script = async function* () { yield { type: 'result', subtype: 'error_max_turns', is_error: true, num_turns: 16, errors: [] }; };
    assert.deepEqual((await runTask(s.port, 'brief', BRIEF_DATA)).events, [{ type: 'error', message: MSG.turns }]);

    control.script = async function* ({ signal }) { await sleep(60_000, signal); yield success(BRIEF_ANSWER); };
    const started = Date.now();
    assert.deepEqual((await runTask(s.port, 'brief', BRIEF_DATA)).events, [{ type: 'error', message: MSG.timeout }]);
    assert.ok(Date.now() - started < 5000);
    assert.equal(control.calls.at(-1).aborted, true, 'the run was stopped');

    control.script = async function* () { throw Object.assign(new Error('getaddrinfo ENOTFOUND api.anthropic.com'), { code: 'ENOTFOUND' }); };
    assert.deepEqual((await runTask(s.port, 'brief', BRIEF_DATA)).events, [{ type: 'error', message: MSG.network }]);

    control.script = async function* () { throw new Error('x'.repeat(500)); };
    assert.deepEqual((await runTask(s.port, 'brief', BRIEF_DATA)).events, [{ type: 'error', message: 'x'.repeat(300) }]);
  } finally { await s.close(); }
});

test('AC-8: closing the page mid-task stops the run on the server', async () => {
  const s = await startServer({ env: fakeEnv() });
  try {
    control.script = async function* ({ signal }) { yield skillUse('studio:animation-director'); await sleep(60_000, signal); yield success(BRIEF_ANSWER); };
    await new Promise((resolve, reject) => {
      const req = request({ host: '127.0.0.1', port: s.port, method: 'POST', path: '/api/claude', headers: { host: `127.0.0.1:${s.port}`, 'content-type': 'application/json' } }, (res) => {
        res.once('data', () => { req.destroy(); resolve(); });
      });
      req.on('error', () => {});
      req.end(JSON.stringify({ task: 'brief', data: BRIEF_DATA }));
      setTimeout(() => reject(new Error('no first event')), 3000);
    });
    const deadline = Date.now() + 3000;
    while (s.app.ctx.claude.running && Date.now() < deadline) await sleep(10);
    assert.equal(control.calls[0].aborted, true);
    assert.equal(s.app.ctx.claude.running, false, 'the server is free for the next task');
  } finally { await s.close(); }
});

test('AC-15: server logs never contain the transcript, prompt, brief or spec text', async () => {
  const s = await startServer({ env: fakeEnv() });
  const lines = [];
  const orig = { log: console.log, error: console.error };
  console.log = (...a) => lines.push(a.join(' '));
  console.error = (...a) => lines.push(a.join(' '));
  try {
    const secret = 'ZEBRA-SECRET-IDEA';
    control.script = async function* () { yield skillUse('studio:animation-director'); yield success({ reply: `${secret} reply`, brief: { title: `${secret} title` }, ready: true }); };
    await runTask(s.port, 'brief', { brief: { title: `${secret} brief` }, transcript: `USER: ${secret} transcript` });
    control.script = async function* () { yield success('no json'); };
    await runTask(s.port, 'revise', { prompt: `${secret} prompt`, spec: { layers: [{ type: 'text', text: secret }] }, request: `${secret} request` });
    control.script = async function* () { throw new Error('failed'); };
    await runTask(s.port, 'spec', { prompt: `${secret} prompt`, brief: null });
  } finally {
    console.log = orig.log;
    console.error = orig.error;
    await s.close();
  }
  assert.ok(lines.some((l) => l.includes('task_finished')), 'task events are logged');
  assert.ok(lines.every((l) => !l.includes('ZEBRA')), lines.join('\n'));
});

test('SPEC-001 AC-17 and AC-24: the integration gets only the app key and the privacy switches', async () => {
  const s = await startServer({ env: fakeEnv() });
  // The integration's environment is built from the server's own process environment: set them there.
  const saved = {};
  const shellVars = { ANTHROPIC_AUTH_TOKEN: 'tok', CLAUDE_CODE_OAUTH_TOKEN: 'oauth', ANTHROPIC_BASE_URL: 'https://proxy.test', CLAUDE_CODE_USE_BEDROCK: '1', CLAUDE_CODE_USE_VERTEX: '1', AWS_ACCESS_KEY_ID: 'aws' };
  for (const [k, v] of Object.entries(shellVars)) { saved[k] = process.env[k]; process.env[k] = v; }
  try {
    control.script = async function* () { yield success(BRIEF_ANSWER); };
    await runTask(s.port, 'brief', BRIEF_DATA);
    const { env } = control.calls[0];
    assert.equal(env.ANTHROPIC_API_KEY, 'sk-test-key');
    for (const k of Object.keys(shellVars)) assert.equal(env[k], undefined, k);
    for (const k of ['DISABLE_TELEMETRY', 'DISABLE_ERROR_REPORTING', 'CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC']) assert.equal(env[k], '1', k);
  } finally {
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    await s.close();
  }
});
