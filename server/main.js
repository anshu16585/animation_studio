import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { loadConfig, ConfigError } from './config.js';
import { createRouter, sendJson } from './http.js';
import { log } from './log.js';
import { createStateStore, registerStateRoutes } from './state.js';
import { registerClaudeRoutes } from './claude.js';
import { registerVideoRoutes } from './video.js';

/** Whether the Claude integration is installed, without loading it. */
export function defaultSdkInstalled() {
  try {
    import.meta.resolve('@anthropic-ai/claude-agent-sdk');
    return true;
  } catch {
    return false;
  }
}

/**
 * Builds the HTTP server. `sdkInstalled` is replaceable so tests can simulate a missing install.
 * Returns { server, router, ctx }; call `listen(server, port)` to start it.
 */
export function createApp(config, { sdkInstalled = defaultSdkInstalled, openPath } = {}) {
  const ctx = {
    config,
    port: config.port,
    sdkInstalled: () => Boolean(config.fakeClaude) || sdkInstalled(),
    state: createStateStore(config.dataDir),
  };
  const router = createRouter({ staticDir: join(config.root, 'public'), getPort: () => ctx.port });

  router.route('GET', '/api/health', (req, res) => {
    sendJson(res, 200, { sdk: ctx.sdkInstalled(), apiKey: Boolean(config.apiKey), output: config.outputDir });
  });

  registerStateRoutes(router, ctx.state);
  ctx.claude = registerClaudeRoutes(router, ctx);
  registerVideoRoutes(router, ctx, openPath ? { openPath } : {});

  const server = createServer((req, res) => router.handle(req, res));
  return { server, router, ctx };
}

/** Listens on 127.0.0.1 only (SPEC-001 BR-SHELL-2). Port 0 picks a free port. */
export function listen(app, port) {
  return new Promise((resolve, reject) => {
    app.server.once('error', reject);
    app.server.listen(port, '127.0.0.1', () => {
      app.server.off('error', reject);
      app.ctx.port = app.server.address().port;
      resolve(app.ctx.port);
    });
  });
}

function openBrowser(url) {
  const [cmd, args] =
    process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]]
    : process.platform === 'darwin' ? ['open', [url]]
    : ['xdg-open', [url]];
  const child = spawn(cmd, args, { stdio: 'ignore', detached: true });
  child.on('error', () => {}); // The URL is already printed; the user can open it by hand.
  child.unref();
}

export async function main() {
  let config;
  try {
    config = loadConfig();
  } catch (err) {
    if (err instanceof ConfigError) { console.error(err.message); process.exit(1); }
    throw err;
  }
  mkdirSync(config.outputDir, { recursive: true });
  const app = createApp(config);
  try {
    await listen(app, config.port);
  } catch (err) {
    if (err.code === 'EADDRINUSE') {
      console.error(`Port ${config.port} is already in use. Close the other program using it, or set a different PORT in your .env file.`);
      process.exit(1);
    }
    throw err;
  }
  const url = `http://127.0.0.1:${app.ctx.port}`;
  log('info', 'server_started', { url, output: config.outputDir });
  console.log(`\nAnimation Studio is running at ${url}\nVideos are saved to ${config.outputDir}\n`);
  if (config.apiKey) log('info', 'api_key_found', { source: config.apiKeySource });
  else log('warn', 'api_key_missing');
  if (config.openBrowser) openBrowser(url);
}
