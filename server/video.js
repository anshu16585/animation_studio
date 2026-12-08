import { spawn } from 'node:child_process';
import { mkdir, realpath, stat } from 'node:fs/promises';
import { isAbsolute, resolve, sep } from 'node:path';
import { HttpError, readJsonBody, sendJson } from './http.js';
import { log } from './log.js';

/** Asks the OS to show a folder in Explorer or Finder. */
export function openInOs(dir) {
  const [cmd, args] =
    process.platform === 'win32' ? ['explorer', [dir]]
    : process.platform === 'darwin' ? ['open', [dir]]
    : ['xdg-open', [dir]];
  const child = spawn(cmd, args, { stdio: 'ignore', detached: true });
  child.on('error', (err) => log('warn', 'open_failed', { code: err.code }));
  child.unref();
}

const inside = (child, parent) => child === parent || child.startsWith(parent + sep);

/** The real path of a folder the app may open, or an HttpError (SPEC-004 BR-SAVE-5). */
export async function resolveOpenable(dir, outputDir) {
  await mkdir(outputDir, { recursive: true });
  const root = await realpath(outputDir);
  if (dir === undefined) return root;
  if (typeof dir !== 'string' || dir === '' || dir.includes('\0') || !isAbsolute(dir)) throw new HttpError(400, 'The folder must be an absolute path.');
  const lexical = resolve(dir);
  if (!inside(lexical, resolve(outputDir)) && !inside(lexical, root)) throw new HttpError(403, 'Only folders inside the output folder can be opened.');
  let real;
  try {
    real = await realpath(lexical);
  } catch {
    throw new HttpError(404, 'That folder no longer exists.');
  }
  if (!inside(real, root)) throw new HttpError(403, 'Only folders inside the output folder can be opened.');
  if (!(await stat(real)).isDirectory()) throw new HttpError(404, 'That folder no longer exists.');
  return real;
}

export function registerVideoRoutes(router, ctx, { openPath = openInOs } = {}) {
  router.route('POST', '/api/open', async (req, res) => {
    const body = await readJsonBody(req, 64 * 1024);
    let dir;
    try {
      dir = await resolveOpenable(body.dir, ctx.config.outputDir);
    } catch (err) {
      if (err instanceof HttpError && err.status === 403) log('warn', 'open_refused', { path: String(body.dir).slice(0, 300) });
      throw err;
    }
    openPath(dir);
    sendJson(res, 200, { ok: true });
  });
}
