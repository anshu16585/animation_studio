import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdir, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { isAbsolute, join, resolve, sep } from 'node:path';
import { HttpError, readJsonBody, sendJson } from './http.js';
import { log } from './log.js';
import { createSaveFolder, titleSlug } from './slug.js';
import { chooseConverter, convertRecording } from './convert.js';
import { formatVariantsFile } from '../public/js/lib/variants.js';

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

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const hasVariants = (v) => isObj(v) && ['veo', 'kling', 'runway'].every((k) => typeof v[k] === 'string' && v[k] !== '');

/** Writes prompt, brief, spec and (if any) variants files from the approved project (SPEC-004 §3.2). */
async function writeProjectFiles(dir, doc) {
  await writeFile(join(dir, 'prompt.txt'), typeof doc.prompt === 'string' ? doc.prompt : '');
  await writeFile(join(dir, 'brief.json'), `${JSON.stringify(doc.brief ?? null, null, 2)}\n`);
  await writeFile(join(dir, 'animation-spec.json'), `${JSON.stringify(doc.spec, null, 2)}\n`);
  if (hasVariants(doc.variants)) await writeFile(join(dir, 'prompts-for-veo-kling-runway.txt'), formatVariantsFile(doc.variants));
}

/**
 * POST /api/save-video: stores the recording as it arrives, converts it, and writes the project
 * files from the server's own copy of the approved revision (SPEC-004 §3.1 steps 5-8, §5).
 */
async function saveVideo(req, res, url, ctx) {
  const ext = url.searchParams.get('ext');
  if (ext !== 'webm' && ext !== 'mp4') throw new HttpError(400, 'The recording type must be webm or mp4.');
  const revisionText = url.searchParams.get('revision');
  if (!/^\d+$/.test(revisionText ?? '')) throw new HttpError(400, 'The save is missing its project revision.');
  if (req.headers['content-length'] === '0') throw new HttpError(400, 'The recording is empty.');

  const { revision, doc } = await ctx.state.snapshot();
  if (!isObj(doc.spec)) throw new HttpError(409, 'Nothing to save yet — render a preview first.');
  if (revision !== Number(revisionText)) throw new HttpError(409, 'The project changed in another tab — save again.');

  const started = Date.now();
  const dir = await createSaveFolder(ctx.config.outputDir, doc.brief?.title);
  const raw = join(dir, `recording.${ext}`);
  const discard = () => rm(dir, { recursive: true, force: true });
  let bytes;
  try {
    // pipeline keeps backpressure, so the upload is written as it arrives, never held in memory (BR-SAVE-6).
    await pipeline(req, createWriteStream(raw));
    bytes = (await stat(raw)).size;
  } catch (err) {
    await discard();
    if (req.aborted || err.code === 'ERR_STREAM_PREMATURE_CLOSE' || err.code === 'ECONNRESET') {
      log('error', 'save_failed', { reason: 'upload interrupted' });
      return;
    }
    log('error', 'save_failed', { reason: err.code ?? err.message });
    throw new HttpError(500, `Couldn't save the video: ${err.code ?? err.message}`);
  }
  if (bytes === 0) {
    await discard();
    throw new HttpError(400, 'The recording is empty.');
  }

  // The upload has arrived: from here the folder is finished even if the page has moved on.
  const final = join(dir, `${titleSlug(doc.brief?.title)}.mp4`);
  const result = await convertRecording(chooseConverter(ctx.config.converter), ext, raw, final);
  let video = raw;
  try {
    if (result.converted) {
      await rm(raw, { force: true });
      video = final;
    } else {
      await rm(final, { force: true });
      log('warn', 'conversion_failed', { dir, error: String(result.error).slice(0, 300) });
    }
    await writeProjectFiles(dir, doc);
  } catch (err) {
    await discard();
    log('error', 'save_failed', { reason: err.code ?? err.message });
    throw new HttpError(500, `Couldn't save the video: ${err.code ?? err.message}`);
  }
  log('info', 'video_saved', { dir, ext, converted: result.converted, bytes, ms: Date.now() - started });
  if (!res.destroyed) sendJson(res, 200, { dir, video, converted: result.converted });
}

export function registerVideoRoutes(router, ctx, { openPath = openInOs } = {}) {
  router.route('POST', '/api/save-video', (req, res, url) => saveVideo(req, res, url, ctx));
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
