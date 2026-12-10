import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';
import { loadConfig, APP_ROOT } from '../../server/config.js';
import { createApp, listen } from '../../server/main.js';

/** A temp folder removed by the returned cleanup. */
export function tempDir(prefix = 'studio-test-') {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

/**
 * Starts the real server in-process on a free port, with its own data and output folders.
 * `env` is the shell environment it sees. The developer's own .env is never read: `dotenv`
 * (if given) is written to a temp file and used as the .env instead.
 */
export async function startServer({ env = {}, dotenv, sdkInstalled, openPath } = {}) {
  const tmp = tempDir();
  let envFile = null;
  if (dotenv !== undefined) {
    envFile = join(tmp.dir, '.env');
    writeFileSync(envFile, dotenv);
  }
  const config = loadConfig({
    root: APP_ROOT,
    envFile,
    env: { STUDIO_DATA_DIR: join(tmp.dir, 'data'), STUDIO_OUTPUT_DIR: join(tmp.dir, 'output'), ...env },
  });
  const app = createApp(config, { ...(sdkInstalled ? { sdkInstalled } : {}), ...(openPath ? { openPath } : {}) });
  const port = await listen(app, 0);
  return {
    app, config, port, tmp,
    url: `http://127.0.0.1:${port}`,
    close: async () => { await new Promise((r) => app.server.close(r)); tmp.cleanup(); },
  };
}

/** Low-level HTTP call that lets tests set any Host/Origin header. */
export function call(port, { method = 'GET', path = '/', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, method, path, headers: { host: `127.0.0.1:${port}`, ...headers } }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json;
        try { json = JSON.parse(text); } catch { json = undefined; }
        resolve({ status: res.statusCode, headers: res.headers, text, json });
      });
    });
    req.on('error', reject);
    if (body !== undefined) req.write(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
    req.end();
  });
}

export const FAKE_CLAUDE = new URL('../fakes/fake-claude.mjs', import.meta.url).pathname;

/** Parses an event-stream body into its events. */
export function parseEvents(text) {
  return text.split('\n\n').map((chunk) => chunk.split('\n').filter((l) => l.startsWith('data: ')).map((l) => l.slice(6)).join('\n'))
    .filter(Boolean).map((d) => JSON.parse(d));
}

/** Runs a Claude task against a test server and returns its status and events. */
export async function runTask(port, task, data) {
  const r = await call(port, { method: 'POST', path: '/api/claude', headers: { 'content-type': 'application/json' }, body: { task, data } });
  return { ...r, events: r.status === 200 ? parseEvents(r.text) : [] };
}
