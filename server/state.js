import { mkdir, readFile, rename, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { log } from './log.js';
import { HttpError, readJsonBody, sendJson } from './http.js';

export const STATE_LIMIT = 25 * 1024 * 1024;

/**
 * The saved project document. Reads and writes run one at a time, so a revision number always
 * names exactly one document. Writes go to a temp file that is then renamed over the old one, so
 * the file is always a complete document (SPEC-001 BR-SHELL-10).
 */
export function createStateStore(dataDir) {
  const file = join(dataDir, 'state.json');
  let revision = 0;
  let queue = Promise.resolve();
  const serial = (fn) => {
    const run = queue.then(fn);
    queue = run.catch(() => {});
    return run;
  };

  async function readDoc() {
    let text;
    try {
      text = await readFile(file, 'utf8');
    } catch (err) {
      if (err.code === 'ENOENT') return {};
      log('warn', 'state_file_unreadable', { file });
      return {};
    }
    try {
      const doc = JSON.parse(text);
      if (doc && typeof doc === 'object' && !Array.isArray(doc)) return doc;
    } catch { /* fall through */ }
    log('warn', 'state_file_unreadable', { file });
    return {};
  }

  return {
    read: () => serial(readDoc),
    /** Saves the document and returns its new revision. */
    write: (doc) => serial(async () => {
      await mkdir(dataDir, { recursive: true });
      const tmp = `${file}.${process.pid}.tmp`;
      try {
        await writeFile(tmp, JSON.stringify(doc));
        await rename(tmp, file);
      } catch (err) {
        await rm(tmp, { force: true }).catch(() => {});
        throw err;
      }
      revision += 1;
      return revision;
    }),
    /** The current document and its revision, read together. */
    snapshot: () => serial(async () => ({ revision, doc: await readDoc() })),
  };
}

export function registerStateRoutes(router, store) {
  router.route('GET', '/api/state', async (req, res) => {
    sendJson(res, 200, await store.read());
  });

  router.route('PUT', '/api/state', async (req, res) => {
    const doc = await readJsonBody(req, STATE_LIMIT);
    let revision;
    try {
      revision = await store.write(doc);
    } catch (err) {
      log('error', 'state_write_failed', { code: err.code });
      throw new HttpError(500, `Couldn't save the project (${err.code ?? 'write error'}).`);
    }
    sendJson(res, 200, { ok: true, revision });
  });
}
