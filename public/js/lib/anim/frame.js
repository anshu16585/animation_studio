// Computes what every layer looks like at time t (SPEC-002 §3.3, §3.5). Pure: the result depends
// only on the normalised spec and t (BR-PLAYER-2). Drawing and recording both use this.
import { ease } from './easing.js';

const TAU = Math.PI * 2;

function hexToRgba(hex) {
  let h = hex.slice(1);
  if (h.length <= 4) h = [...h].map((c) => c + c).join('');
  const n = (i) => parseInt(h.slice(i, i + 2), 16);
  return [n(0), n(2), n(4), h.length === 8 ? n(6) : 255];
}
const hex2 = (v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0');

/** Interpolates two colours per channel. */
export function mixColor(a, b, p) {
  const ca = hexToRgba(a);
  const cb = hexToRgba(b);
  const c = ca.map((v, i) => v + (cb[i] - v) * p);
  return `#${hex2(c[0])}${hex2(c[1])}${hex2(c[2])}${ca[3] === 255 && cb[3] === 255 ? '' : hex2(c[3])}`;
}

const mix = (a, b, p, isColor) => (isColor ? mixColor(a, b, p) : a + (b - a) * p);

/**
 * The value of one property at t, from its keys, explicit base value and default (§3.3 step 2).
 */
export function propAt(prop, t, start, easeName, isColor = false) {
  const { keys, base, def } = prop;
  if (!keys.length) return base !== undefined ? base : def;
  const first = keys[0];
  if (t < first.t) {
    if (base !== undefined && first.t > start) {
      const p = Math.min(1, Math.max(0, (t - start) / (first.t - start)));
      return mix(base, first.v, ease(easeName, p), isColor);
    }
    return first.v;
  }
  // The last key at or before t; with equal times the later key in the list wins.
  let i = keys.length - 1;
  while (keys[i].t > t) i -= 1;
  if (i === keys.length - 1) return keys[i].v;
  const a = keys[i];
  const b = keys[i + 1];
  return mix(a.v, b.v, ease(easeName, (t - a.t) / (b.t - a.t)), isColor);
}

/** Mulberry32: a small seeded random sequence, so particles are the same on every frame. */
export function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = s;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

const wrap = (v, lo, hi) => lo + ((((v - lo) % (hi - lo)) + (hi - lo)) % (hi - lo));

/** Positions (in % of the frame) and alpha of each particle at t (§3.5). */
export function particlesAt(layer, t, origin) {
  const { count, motion, speed } = layer.particles;
  const rand = seeded(1 + layer.index * 7919 + count);
  const out = [];
  const elapsed = t - layer.start;
  for (let i = 0; i < count; i += 1) {
    const x0 = rand() * 100;
    const y0 = rand() * 100;
    const phase = rand() * TAU;
    const v = 0.6 + rand() * 0.8; // each particle's own pace
    let x = x0;
    let y = y0;
    let alpha = 1;
    switch (motion) {
      case 'snow':
        y = wrap(y0 + t * speed * 8 * v, -2, 102);
        x = wrap(x0 + Math.sin(t * speed * 1.5 * v + phase) * 2, -2, 102);
        break;
      case 'rise':
        y = wrap(y0 - t * speed * 6 * v, -2, 102);
        x = x0 + Math.sin(t * speed * v + phase) * 1;
        break;
      case 'drift':
        x = wrap(x0 + t * speed * 5 * v, -2, 102);
        y = y0 + Math.sin(t * speed * 0.8 * v + phase) * 1;
        break;
      case 'twinkle':
        alpha = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * speed * 3 * v + phase));
        break;
      case 'burst': {
        const dist = Math.max(0, elapsed) * speed * 20 * v;
        x = origin.x + Math.cos(phase) * dist;
        y = origin.y + Math.sin(phase) * dist;
        alpha = Math.max(0, 1 - dist / 60);
        break;
      }
    }
    out.push({ x, y, alpha });
  }
  return out;
}

/** The camera at t: the point (x%, y%) placed at the frame centre, magnified by scale. */
export function cameraAt(camera, t) {
  if (!camera) return { x: 50, y: 50, scale: 1 };
  const at = (p, def) => propAt({ keys: camera.keys[p], base: undefined, def }, t, 0, camera.ease);
  return { x: at('x', 50), y: at('y', 50), scale: at('scale', 1) };
}

/** The state of one layer at t, or null if it isn't drawn (§3.3 steps 1-6). */
export function layerAt(layer, t) {
  if (!(layer.end > layer.start && t >= layer.start && t <= layer.end)) return null;
  const v = {};
  for (const [name, prop] of Object.entries(layer.props)) v[name] = propAt(prop, t, layer.start, layer.ease, name === 'fill');

  const loop = layer.loop;
  if (loop) {
    const tt = t * loop.speed * TAU;
    v.y += Math.sin(tt) * loop.bob;
    v.rotate += Math.sin(tt) * loop.sway + loop.spin * t;
    v.scale *= 1 + Math.sin(tt) * loop.pulse * 0.15;
    v.x += Math.sin(tt / 2) * loop.drift;
  }

  let opacity = v.opacity;
  if (layer.fadeIn) opacity *= Math.min(1, (t - layer.start) / layer.fadeIn);
  if (layer.fadeOut) opacity *= Math.min(1, (layer.end - t) / layer.fadeOut);
  v.opacity = Math.min(1, Math.max(0, opacity));
  if (!(v.opacity > 0)) return null;

  const state = { ...v, index: layer.index, type: layer.type, stroke: layer.stroke, lineWidth: layer.lineWidth, radius: layer.radius, glow: layer.glow };
  if (layer.type === 'text') {
    const chars = Array.from(layer.text);
    const shown = layer.typeOn ? Math.min(chars.length, Math.floor((chars.length * (t - layer.start)) / layer.typeOn)) : chars.length;
    Object.assign(state, { text: chars.slice(0, shown).join(''), font: layer.font, weight: layer.weight, align: layer.align });
  }
  if (layer.type === 'star') state.points = layer.points;
  if (layer.type === 'polygon') state.pts = layer.pts;
  if (layer.type === 'path') state.d = layer.d;
  if (layer.type === 'particles') {
    state.particles = particlesAt(layer, t, { x: v.x, y: v.y });
    state.dot = layer.particles.size;
    state.color = layer.particles.color;
  }
  return state;
}

/** Everything needed to draw the frame at t. */
export function frameAt(spec, t) {
  return {
    width: spec.width,
    height: spec.height,
    short: spec.short,
    bg: spec.bg,
    camera: cameraAt(spec.camera, t),
    layers: spec.layers.map((l) => layerAt(l, t)).filter(Boolean),
  };
}
