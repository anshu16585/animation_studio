// Records the approved preview in real time and uploads it (SPEC-004 §3.1).
import { normalizeSpec, FONTS } from './lib/anim/normalize.js';
import { frameAt } from './lib/anim/frame.js';
import { drawFrame } from './anim/draw.js';

export const MESSAGES = {
  unsupported: "This browser can't record video. Try current Chrome, Edge or Safari.",
  hidden: 'Recording stopped because the tab was hidden — keep it visible while saving.',
  saveFirst: "Couldn't save the project, so the video wasn't recorded.",
};
const FORMATS = [['video/mp4;codecs=avc1', 'mp4'], ['video/mp4', 'mp4'], ['video/webm;codecs=vp9', 'webm'], ['video/webm', 'webm']];
const FONT_WAIT_MS = 5000;

export function canRecord(canvas) {
  return typeof MediaRecorder !== 'undefined' && typeof canvas.captureStream === 'function' && FORMATS.some(([m]) => MediaRecorder.isTypeSupported(m));
}

/** The first format this browser records: MP4 (H.264), MP4, WebM (VP9), WebM. */
export function pickFormat() {
  const found = FORMATS.find(([m]) => MediaRecorder.isTypeSupported(m));
  return found ? { mimeType: found[0], ext: found[1] } : null;
}

/** Waits for the four animation fonts, or 5 s, whichever is first (step 2a). */
function waitForFonts() {
  const loads = Object.values(FONTS).map((f) => document.fonts.load(`40px "${f}"`).catch(() => null));
  return Promise.race([Promise.all(loads), new Promise((r) => setTimeout(r, FONT_WAIT_MS))]);
}

class Cancelled extends Error {}

/** The animation time for a frame at `now` ms, recording having started at `start` ms (0…duration s). */
export function recordingTime(now, start, duration) {
  return Math.min(duration, Math.max(0, (now - start) / 1000));
}

/**
 * Records `rawSpec` on the player's canvas for exactly its duration. `onProgress(t, duration)`;
 * `signal` cancels. Resolves to { blob, ext }; rejects with Cancelled or with a hidden-tab error.
 */
function record(player, rawSpec, { signal, onProgress }) {
  // rAF doesn't run in a hidden tab, so a recording started there would be a frozen frame.
  if (document.hidden) return Promise.reject(new Error(MESSAGES.hidden));
  const spec = normalizeSpec(rawSpec);
  const { mimeType, ext } = pickFormat();
  const { canvas, ctx } = player;
  canvas.width = spec.width;
  canvas.height = spec.height;
  drawFrame(ctx, frameAt(spec, 0));
  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 8_000_000 });
  const chunks = [];
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };

  return new Promise((resolve, reject) => {
    let failure = null;
    let raf = 0;
    const finish = (err) => {
      failure = err;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onHidden);
      signal.removeEventListener('abort', onAbort);
      if (recorder.state !== 'inactive') recorder.stop();
      else done();
    };
    const done = () => {
      stream.getTracks().forEach((tr) => tr.stop());
      if (failure) reject(failure);
      else resolve({ blob: new Blob(chunks, { type: mimeType.split(';')[0] }), ext });
    };
    const onHidden = () => { if (document.hidden) finish(new Error(MESSAGES.hidden)); };
    const onAbort = () => finish(new Cancelled());
    recorder.onstop = done;
    document.addEventListener('visibilitychange', onHidden);
    signal.addEventListener('abort', onAbort);

    recorder.start();
    const start = performance.now();
    const tick = (now) => {
      const t = recordingTime(now, start, spec.duration); // rAF's `now` can precede `start` slightly
      drawFrame(ctx, frameAt(spec, t));
      onProgress(t, spec.duration);
      if (t >= spec.duration) finish(null);
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  });
}

/**
 * The whole save (steps 1-9). `hooks` lets the page show progress and results:
 * onPhase(phase, info), where phase is 'saving' | 'recording' | 'uploading' | 'saved'.
 * Returns { ok: true, result } | { ok: false, message } | { ok: false, cancelled: true }.
 */
export async function saveVideo({ store, player, signal, onPhase }) {
  try {
    onPhase('saving');
    let revision;
    try {
      revision = await store.saveNow(); // replaces any waiting save and holds the rest (step 2)
    } catch {
      return { ok: false, message: MESSAGES.saveFirst };
    }
    if (signal.aborted) return { ok: false, cancelled: true };
    await waitForFonts();
    if (signal.aborted) return { ok: false, cancelled: true };
    onPhase('recording', { t: 0, duration: normalizeSpec(store.project.spec).duration });
    const { blob, ext } = await record(player, store.project.spec, { signal, onProgress: (t, duration) => onPhase('recording', { t, duration }) });
    onPhase('uploading');
    const res = await fetch(`/api/save-video?ext=${ext}&revision=${revision}`, { method: 'POST', body: blob, headers: { 'Content-Type': blob.type }, signal });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, message: body.error ?? `Couldn't save the video (HTTP ${res.status}).` };
    return { ok: true, result: { ...body, ext } };
  } catch (err) {
    if (err instanceof Cancelled || signal.aborted) return { ok: false, cancelled: true };
    return { ok: false, message: err.message || "Couldn't save the video." };
  }
}
