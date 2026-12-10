// Converting a recording to the final MP4 (SPEC-004 §3.3): H.264, 4:2:0, metadata at the front,
// the recording's own frame timing. Bundled converter first, then the system one, else none.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';

let systemConverter;

function bundledConverter() {
  try {
    const path = createRequire(import.meta.url)('ffmpeg-static');
    return path && existsSync(path) ? path : null;
  } catch {
    return null;
  }
}

function findSystemConverter() {
  if (systemConverter === undefined) {
    const r = spawnSync('ffmpeg', ['-hide_banner', '-version'], { stdio: 'ignore' });
    systemConverter = r.status === 0 ? 'ffmpeg' : null;
  }
  return systemConverter;
}

/** The converter to use: STUDIO_CONVERTER (a path, or "none"), else bundled, else system, else null. */
export function chooseConverter(setting) {
  if (setting === 'none') return null;
  if (setting) return setting;
  return bundledConverter() ?? findSystemConverter();
}

/** Runs the converter; scripts (.js/.mjs, used by tests) run under this Node. Resolves { code, stderr }. */
export function runConverter(converter, args) {
  const [cmd, argv] = /\.m?js$/.test(converter) ? [process.execPath, [converter, ...args]] : [converter, args];
  return new Promise((resolve) => {
    const child = spawn(cmd, argv, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', (d) => { stderr = (stderr + d).slice(-20_000); });
    child.on('error', (err) => resolve({ code: -1, stderr: String(err.message) }));
    child.on('close', (code) => resolve({ code, stderr }));
  });
}

/**
 * True if the recording is an MP4 holding H.264 video with 4:2:0 colour, so it can be copied as is.
 * Chrome records full-range 4:2:0, which the converter reports as yuvj420p.
 */
export function isPlayableMp4(ext, probeOutput) {
  const video = probeOutput.split('\n').find((l) => /Stream #\d+:\d+.*: Video: /.test(l)) ?? '';
  return ext === 'mp4' && /Video: h264\b/.test(video) && /\byuvj?420p\b/.test(video);
}

/** The converter arguments that turn `input` into the final MP4 at `output`. */
export function conversionArgs(copy, input, output) {
  const video = copy
    ? ['-c:v', 'copy']
    : ['-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p'];
  return ['-hide_banner', '-loglevel', 'error', '-y', '-i', input, '-map', '0:v:0', '-an', ...video, '-fps_mode', 'passthrough', '-movflags', '+faststart', output];
}

/**
 * Converts `input` to `output`. Resolves { converted: true } or { converted: false, error }.
 */
export async function convertRecording(converter, ext, input, output) {
  if (!converter) return { converted: false, error: 'no converter available' };
  const probe = await runConverter(converter, ['-hide_banner', '-i', input]);
  if (probe.code === -1) return { converted: false, error: probe.stderr };
  const copy = isPlayableMp4(ext, probe.stderr);
  const run = await runConverter(converter, conversionArgs(copy, input, output));
  if (run.code !== 0) return { converted: false, error: run.stderr.trim() || `converter exited with ${run.code}` };
  return { converted: true, copied: copy };
}
