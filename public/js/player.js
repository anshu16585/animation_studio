// The preview player (SPEC-002 §3.6): play/pause, a scrubber, the time, looping playback.
import { normalizeSpec } from './lib/anim/normalize.js';
import { frameAt } from './lib/anim/frame.js';
import { SAMPLE_SPEC } from './lib/anim/sample.js';
import { drawFrame, resetDrawLog } from './anim/draw.js';

export function createPlayer({ canvas, playBtn, scrubber, timeEl }) {
  const ctx = canvas.getContext('2d');
  let raw = null; // the spec object last given (null = sample)
  let spec = normalizeSpec(SAMPLE_SPEC);
  let time = 0;
  let playing = true;
  let last = null;
  let held = false; // the recorder is driving the canvas

  function size() {
    if (canvas.width !== spec.width) canvas.width = spec.width;
    if (canvas.height !== spec.height) canvas.height = spec.height;
  }

  function show() {
    drawFrame(ctx, frameAt(spec, time));
    scrubber.value = String(Math.round((time / spec.duration) * 1000));
    timeEl.textContent = `${time.toFixed(1)} / ${spec.duration.toFixed(1)} s`;
    playBtn.textContent = playing ? '❚❚' : '▶';
    playBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
  }

  function tick(now) {
    if (!held) {
      if (playing && last !== null) {
        time += (now - last) / 1000;
        if (time >= spec.duration) time %= spec.duration; // loop
      }
      last = now;
      show();
    }
    requestAnimationFrame(tick);
  }

  playBtn.addEventListener('click', () => { playing = !playing; last = null; show(); });
  scrubber.addEventListener('input', () => {
    time = Math.min(spec.duration, (Number(scrubber.value) / 1000) * spec.duration);
    last = null;
    show();
  });

  size();
  requestAnimationFrame(tick);

  return {
    /** Plays `s` (or the sample when null). A different spec restarts playback from 0. */
    setSpec(s) {
      if (s === raw) return;
      if (s && raw && JSON.stringify(s) === JSON.stringify(raw)) { raw = s; return; }
      raw = s;
      spec = normalizeSpec(s ?? SAMPLE_SPEC);
      resetDrawLog();
      time = 0;
      last = null;
      size();
      show();
    },
    get isSample() { return raw === null; },
    get spec() { return spec; },
    /** Stop the preview loop drawing, so a recorder can draw frames itself. */
    hold() { held = true; },
    release() { held = false; last = null; },
    canvas,
    ctx,
  };
}
