// Runs one Claude task at a time through the Agent SDK and streams its progress (SPEC-003 §3.1).
import { readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { claudeEnv } from './config.js';
import { HttpError, readJsonBody } from './http.js';
import { isReadAllowed } from './read-guard.js';
import { checkRequest, isValidAnswer, taskPrompt } from './tasks.js';
import { extractAnswer } from '../public/js/lib/answer.js';
import { MSG } from '../public/js/lib/messages.js';
import { log } from './log.js';

export const MAX_TURNS = 16;
const KEEP_ALIVE_MS = 15_000;
const ALLOWED_TOOLS = ['Skill', 'Read'];

/** The app's skills, as the integration names them: `studio:<folder>`. */
export function skillNames(skillsDir) {
  const dir = join(skillsDir, 'skills');
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(dir, d.name, 'SKILL.md')))
    .map((d) => `studio:${d.name}`)
    .sort();
}

const deny = (event, reason) => ({ hookSpecificOutput: { hookEventName: event, permissionDecision: 'deny', permissionDecisionReason: reason } });

/**
 * The options for a run. Only the app's skills, no user or project settings, an app-owned config
 * folder, read-only tools with reads limited to the skill folder, and the allow-listed environment
 * (SPEC-003 BR-FLOW-1, BR-FLOW-2; SPEC-001 BR-SHELL-7, BR-SHELL-12).
 */
export function buildOptions(config, abortController) {
  const options = {
    cwd: config.skillsDir,
    settingSources: [],
    plugins: [{ type: 'local', path: config.skillsDir }],
    skills: skillNames(config.skillsDir),
    tools: ALLOWED_TOOLS,
    allowedTools: ALLOWED_TOOLS,
    permissionMode: 'dontAsk',
    mcpServers: {},
    strictMcpConfig: true,
    env: claudeEnv(config),
    persistSession: false,
    maxTurns: MAX_TURNS,
    abortController,
    hooks: {
      PreToolUse: [{
        hooks: [async (input) => {
          if (input.tool_name === 'Skill') return {};
          if (input.tool_name === 'Read' && isReadAllowed(input.tool_input?.file_path, config.skillsDir)) return {};
          return deny('PreToolUse', 'Only files in the app\'s skill folder can be read.');
        }],
      }],
      PreSkillShellCommand: [{ hooks: [async () => deny('PreSkillShellCommand', 'Skills cannot run commands in this app.')] }],
    },
  };
  if (config.model) options.model = config.model;
  return options;
}

/** The friendly message and log class for a failed run (SPEC-003 §6). */
export function classifyFailure({ reason, result, authFailed, error }, config) {
  if (reason === 'timeout') return { cls: 'timeout', message: MSG.timeout };
  if (authFailed) return { cls: 'rejected_key', message: MSG.rejectedKey(config.apiKeySource) };
  if (result?.subtype === 'error_max_turns') return { cls: 'turns', message: MSG.turns };
  const raw = String(error?.message ?? (Array.isArray(result?.errors) ? result.errors.join('; ') : result?.result) ?? 'Unknown error');
  if (/invalid x-api-key|invalid api key|authentication_error|\b401\b/i.test(raw)) return { cls: 'rejected_key', message: MSG.rejectedKey(config.apiKeySource) };
  if (/ENOTFOUND|ECONNREFUSED|ECONNRESET|EAI_AGAIN|ETIMEDOUT|fetch failed|connection error|network/i.test(raw)) return { cls: 'network', message: MSG.network };
  return { cls: 'other', message: raw.slice(0, 300) };
}

function skillName(input) {
  const name = input?.skill ?? input?.command ?? input?.name ?? '';
  return String(name).replace(/^\//, '').replace(/^studio:/, '');
}

export function createClaudeRunner(ctx) {
  const { config } = ctx;
  let running = false;
  let queryFn = null;

  async function loadQuery() {
    if (!queryFn) {
      const mod = config.fakeClaude
        ? await import(pathToFileURL(config.fakeClaude).href)
        : await import('@anthropic-ai/claude-agent-sdk');
      queryFn = mod.query;
    }
    return queryFn;
  }

  async function handle(req, res) {
    const body = await readJsonBody(req, 25 * 1024 * 1024);
    const problem = checkRequest(body);
    if (problem) throw new HttpError(400, problem);
    if (running) throw new HttpError(409, MSG.busy);
    if (!ctx.sdkInstalled()) throw new HttpError(503, MSG.install);
    if (!config.apiKey) throw new HttpError(503, MSG.noKey);

    running = true;
    const { task, data } = body;
    const started = Date.now();
    const abort = new AbortController();
    let reason = null; // 'disconnect' | 'timeout'
    let finished = false;

    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    const send = (event) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(event)}\n\n`); };
    const keepAlive = setInterval(() => { if (!res.writableEnded) res.write(': keep-alive\n\n'); }, KEEP_ALIVE_MS);
    const timer = setTimeout(() => { reason = 'timeout'; abort.abort(); }, config.taskTimeoutMs);
    res.on('close', () => {
      if (!finished) { reason = 'disconnect'; abort.abort(); }
    });

    let result = null;
    let authFailed = false;
    let error = null;
    try {
      const query = await loadQuery();
      for await (const msg of query({ prompt: taskPrompt(task, data), options: buildOptions(config, abort) })) {
        if (msg.type === 'assistant') {
          if (msg.error === 'authentication_failed') authFailed = true;
          for (const block of msg.message?.content ?? []) {
            if (block.type === 'tool_use' && block.name === 'Skill') {
              const name = skillName(block.input);
              if (name) send({ type: 'status', text: `Using skill: ${name}` });
            }
          }
        } else if (msg.type === 'result') {
          result = msg;
        }
      }
    } catch (err) {
      error = err;
    } finally {
      clearTimeout(timer);
      clearInterval(keepAlive);
    }

    const ms = Date.now() - started;
    const turns = result?.num_turns;
    try {
      if (reason === 'disconnect') {
        log('info', 'task_stopped', { task, ms });
        return;
      }
      if (!reason && !error && result?.subtype === 'success' && !result.is_error) {
        const answer = extractAnswer(result.result);
        if (isValidAnswer(task, answer)) {
          send({ type: 'done', data: answer });
          log('info', 'task_finished', { task, outcome: 'done', ms, turns });
          return;
        }
        send({ type: 'error', message: MSG.format });
        log('warn', 'task_failed', { task, class: 'format', ms });
        log('info', 'task_finished', { task, outcome: 'error', ms, turns });
        return;
      }
      const failure = classifyFailure({ reason, result, authFailed, error }, config);
      send({ type: 'error', message: failure.message });
      log('warn', 'task_failed', { task, class: failure.cls, error: failure.cls === 'other' ? failure.message : undefined });
      log('info', 'task_finished', { task, outcome: 'error', ms, turns });
    } finally {
      finished = true;
      running = false;
      if (!res.writableEnded) res.end();
    }
  }

  return { handle, get running() { return running; } };
}

export function registerClaudeRoutes(router, ctx) {
  const runner = createClaudeRunner(ctx);
  router.route('POST', '/api/claude', (req, res) => runner.handle(req, res));
  return runner;
}
