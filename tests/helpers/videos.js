import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const FFMPEG = createRequire(import.meta.url)('ffmpeg-static');

/** Generates a 2-second 320×180 test video with the bundled converter. */
export function makeVideo(dir, name, codecArgs) {
  const out = join(dir, name);
  const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=30', '-t', '2', ...codecArgs, out]);
  if (r.status !== 0) throw new Error(`fixture ${name} failed: ${r.stderr}`);
  return out;
}

export function makeFixtures(dir) {
  return {
    webm: makeVideo(dir, 'vp9.webm', ['-c:v', 'libvpx-vp9', '-b:v', '200k', '-deadline', 'realtime']),
    h264: makeVideo(dir, 'h264.mp4', ['-c:v', 'libx264', '-pix_fmt', 'yuv420p']),
    mpeg4: makeVideo(dir, 'mpeg4.mp4', ['-c:v', 'mpeg4']),
  };
}

/** The converter's description of a file: codec line and duration. */
export function probe(file) {
  const r = spawnSync(FFMPEG, ['-hide_banner', '-i', file], { encoding: 'utf8' });
  const video = r.stderr.split('\n').find((l) => /Video: /.test(l)) ?? '';
  const d = r.stderr.match(/Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/);
  return { video, duration: d ? Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]) : NaN };
}

/** Top-level MP4 box types in order, e.g. ['ftyp', 'moov', 'mdat']. */
export function mp4Boxes(file) {
  const buf = readFileSync(file);
  const boxes = [];
  for (let i = 0; i + 8 <= buf.length;) {
    let size = buf.readUInt32BE(i);
    const type = buf.toString('latin1', i + 4, i + 8);
    if (size === 1) size = Number(buf.readBigUInt64BE(i + 8));
    if (size < 8) break;
    boxes.push(type);
    i += size;
  }
  return boxes;
}
