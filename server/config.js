import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const APP_ROOT = fileURLToPath(new URL('..', import.meta.url));

export class ConfigError extends Error {}

/** Parses KEY=VALUE lines; `#` comments and blank lines are ignored, surrounding quotes removed. */
export function parseEnvFile(text) {
  const out = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    let value = line.slice(eq + 1).trim();
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
    out[line.slice(0, eq).trim()] = value;
  }
  return out;
}

function readEnvFile(path) {
  if (!path) return {};
  try {
    return parseEnvFile(readFileSync(path, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return {};
    throw err;
  }
}

/**
 * Reads the app's settings. Each comes from the shell environment if set there (non-empty),
 * otherwise from `.env` in the app folder. `envFile: null` reads no file (tests).
 */
export function loadConfig({ env = process.env, root = APP_ROOT, envFile = join(root, '.env') } = {}) {
  const file = readEnvFile(envFile);
  const pick = (key) => {
    if (env[key] !== undefined && env[key] !== '') return { value: env[key], source: 'shell' };
    if (file[key] !== undefined && file[key] !== '') return { value: file[key], source: '.env' };
    return { value: undefined, source: null };
  };

  const portRaw = pick('PORT').value;
  const port = portRaw === undefined ? 5173 : Number(portRaw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new ConfigError(`PORT must be a whole number from 1 to 65535 (got "${portRaw}"). Fix PORT in your .env file.`);
  }

  const timeoutRaw = pick('STUDIO_TASK_TIMEOUT_S').value;
  const taskTimeoutS = timeoutRaw === undefined ? 300 : Number(timeoutRaw);
  if (!(taskTimeoutS > 0)) throw new ConfigError(`STUDIO_TASK_TIMEOUT_S must be a positive number (got "${timeoutRaw}").`);

  const key = pick('ANTHROPIC_API_KEY');
  const dataDir = pick('STUDIO_DATA_DIR').value ?? join(root, 'data');
  return {
    root,
    port,
    openBrowser: pick('OPEN_BROWSER').value !== '0',
    model: pick('CLAUDE_MODEL').value,
    apiKey: key.value,
    apiKeySource: key.source,
    dataDir,
    outputDir: pick('STUDIO_OUTPUT_DIR').value ?? join(root, 'output'),
    claudeConfigDir: join(dataDir, 'claude-config'),
    skillsDir: join(root, 'studio-skills'),
    taskTimeoutMs: taskTimeoutS * 1000,
    fakeClaude: pick('STUDIO_FAKE_CLAUDE').value,
    converter: pick('STUDIO_CONVERTER').value,
  };
}

// Only these variables reach the Claude integration's process, so no credential, provider or
// endpoint setting from the user's shell can redirect it (SPEC-001 BR-SHELL-12).
const PASS_THROUGH = ['PATH', 'Path', 'HOME', 'USERPROFILE', 'TMPDIR', 'TEMP', 'TMP', 'SystemRoot', 'SYSTEMROOT', 'WINDIR', 'windir', 'PATHEXT', 'LANG', 'LC_ALL'];

/** The complete environment for the Claude integration's process. */
export function claudeEnv(config, base = process.env) {
  const out = {};
  for (const k of PASS_THROUGH) if (base[k] !== undefined) out[k] = base[k];
  return {
    ...out,
    ANTHROPIC_API_KEY: config.apiKey,
    CLAUDE_CONFIG_DIR: config.claudeConfigDir,
    DISABLE_TELEMETRY: '1',
    DISABLE_ERROR_REPORTING: '1',
    DISABLE_AUTOUPDATER: '1',
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
    // The integration's own bundled skills aren't the app's (SPEC-003 BR-FLOW-1).
    CLAUDE_CODE_DISABLE_BUNDLED_SKILLS: '1',
    CLAUDE_AGENT_SDK_CLIENT_APP: 'animation-studio/1.0.0',
  };
}
