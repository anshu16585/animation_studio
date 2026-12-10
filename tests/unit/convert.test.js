import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPlayableMp4, conversionArgs } from '../../server/convert.js';

const line = (video) => `Input #0, mov,mp4,m4a,3gp,3g2,mj2, from 'recording.mp4':\n  Duration: 00:00:02.00\n  Stream #0:0[0x1](und): Video: ${video}\n`;

test('H.264 MP4s with 4:2:0 colour are copied; other codecs, colour formats and WebM are re-encoded', () => {
  // As Chrome records it (2026-12-08): full-range 4:2:0.
  assert.equal(isPlayableMp4('mp4', line('h264 (Baseline) (avc1 / 0x31637661), yuvj420p(pc, bt709/bt709/iec61966-2-1, progressive), 1280x720, 76 kb/s')), true);
  assert.equal(isPlayableMp4('mp4', line('h264 (High) (avc1 / 0x31637661), yuv420p(progressive), 320x180')), true);
  assert.equal(isPlayableMp4('mp4', line('h264 (High 4:4:4 Predictive) (avc1 / 0x31637661), yuv444p(progressive), 320x180')), false);
  assert.equal(isPlayableMp4('mp4', line('mpeg4 (Simple Profile) (mp4v / 0x7634706D), yuv420p, 320x180')), false);
  assert.equal(isPlayableMp4('mp4', line('hevc (Main) (hvc1 / 0x31637668), yuv420p(tv), 1280x720')), false);
  assert.equal(isPlayableMp4('webm', line('h264 (High), yuv420p')), false);
});

test('conversion keeps frame timing and puts metadata first; re-encoding targets H.264 4:2:0', () => {
  const copy = conversionArgs(true, 'in.mp4', 'out.mp4');
  assert.deepEqual(copy.slice(copy.indexOf('-c:v'), copy.indexOf('-c:v') + 2), ['-c:v', 'copy']);
  const encode = conversionArgs(false, 'in.webm', 'out.mp4');
  for (const [flag, value] of [['-c:v', 'libx264'], ['-pix_fmt', 'yuv420p'], ['-fps_mode', 'passthrough'], ['-movflags', '+faststart']]) {
    assert.equal(encode[encode.indexOf(flag) + 1], value, flag);
  }
  assert.equal(copy[copy.indexOf('-fps_mode') + 1], 'passthrough');
});
