// Turns any animation spec into a complete, safe one (SPEC-002 §3.1, §3.2, §6, BR-PLAYER-3).
// Invalid values become "not set", out-of-range numbers are clamped, unusable layers are dropped.
// Nothing here throws, whatever the input.

export const FRAMES = {
  '16:9': { width: 1280, height: 720 },
  '9:16': { width: 720, height: 1280 },
  '1:1': { width: 1080, height: 1080 },
};
export const TYPES = ['rect', 'circle', 'ellipse', 'star', 'polygon', 'path', 'line', 'text', 'particles'];
export const EASES = ['linear', 'in', 'out', 'inOut', 'back', 'bounce'];
export const FONTS = { display: 'Fredoka', body: 'Inter', hand: 'Caveat', bold: 'Archivo' };
export const MOTIONS = ['snow', 'rise', 'drift', 'twinkle', 'burst'];
/** Properties a key may set; `fill` is a colour, the rest are numbers. */
export const KEYED = ['x', 'y', 'scale', 'rotate', 'opacity', 'fill', 'w', 'h', 'r', 'size'];
const DEFAULTS = { x: 50, y: 50, scale: 1, rotate: 0, opacity: 1, w: 10, h: 10, r: 5, size: 10 };
const WHITE = '#ffffff';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** A valid `#rgb`, `#rgba`, `#rrggbb` or `#rrggbbaa` colour, lower-cased; anything else → undefined. */
export function color(v) {
  return typeof v === 'string' && /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v.trim()) ? v.trim().toLowerCase() : undefined;
}

/** True if `d` looks like SVG path data: starts with a moveto and holds only path commands and numbers. */
export function isPathData(d) {
  if (typeof d !== 'string') return false;
  const s = d.trim();
  if (!/^[Mm]/.test(s)) return false;
  const rest = s.replace(/[MmLlHhVvCcSsQqTtAaZz]/g, ' ').replace(/[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/g, ' ').replace(/[\s,]+/g, '');
  return rest === '';
}

function normBg(bg) {
  const solid = color(bg);
  if (solid) return { colors: [solid], angle: 180 };
  if (isObj(bg) && Array.isArray(bg.gradient)) {
    const colors = bg.gradient.map(color).filter(Boolean);
    if (colors.length) return { colors, angle: num(bg.angle) ?? 180 };
  }
  return { colors: ['#000000'], angle: 180 };
}

/** Keys for each property, sorted by time (stable, so the later of two same-time keys wins). */
function normKeys(keys, props) {
  const out = Object.fromEntries(props.map((p) => [p, []]));
  if (!Array.isArray(keys)) return out;
  keys.forEach((k, i) => {
    if (!isObj(k) || num(k.t) === undefined) return;
    for (const p of props) {
      const v = p === 'fill' ? color(k[p]) : num(k[p]);
      if (v !== undefined) out[p].push({ t: k.t, v, i });
    }
  });
  for (const p of props) out[p].sort((a, b) => a.t - b.t || a.i - b.i);
  return out;
}

function normCamera(camera) {
  if (!isObj(camera)) return null;
  const keys = normKeys(camera.keys, ['x', 'y', 'scale']);
  if (!keys.x.length && !keys.y.length && !keys.scale.length) return null;
  return { ease: EASES.includes(camera.ease) ? camera.ease : 'inOut', keys };
}

function normLoop(loop) {
  if (!isObj(loop)) return null;
  const out = {
    bob: num(loop.bob) ?? 0,
    sway: num(loop.sway) ?? 0,
    spin: num(loop.spin) ?? 0,
    pulse: clamp(num(loop.pulse) ?? 0, 0, 1),
    drift: num(loop.drift) ?? 0,
    speed: num(loop.speed) ?? 1,
  };
  return out.bob || out.sway || out.spin || out.pulse || out.drift ? out : null;
}

function normParticles(p) {
  const s = isObj(p) ? p : {};
  return {
    count: Math.floor(clamp(num(s.count) ?? 50, 0, 400)),
    motion: MOTIONS.includes(s.motion) ? s.motion : 'drift',
    color: color(s.color) ?? WHITE,
    size: clamp(num(s.size) ?? 1, 0.2, 2),
    speed: clamp(num(s.speed) ?? 1, 0.5, 3),
  };
}

function normPts(pts) {
  if (!Array.isArray(pts)) return null;
  const ok = pts.filter((p) => Array.isArray(p) && num(p[0]) !== undefined && num(p[1]) !== undefined).map((p) => [p[0], p[1]]);
  return ok.length >= 3 ? ok : null;
}

function normLayer(raw, index, duration) {
  if (!isObj(raw) || !TYPES.includes(raw.type)) return null;
  const type = raw.type;
  const layer = { index, type };

  if (type === 'polygon') { layer.pts = normPts(raw.pts); if (!layer.pts) return null; }
  if (type === 'path') { if (!isPathData(raw.d)) return null; layer.d = raw.d.trim(); }
  if (type === 'text') {
    if (typeof raw.text !== 'string' || raw.text === '') return null;
    layer.text = raw.text;
    layer.font = Object.hasOwn(FONTS, raw.font) ? raw.font : 'body';
    layer.weight = num(raw.weight) ?? (typeof raw.weight === 'string' && /^(normal|bold|[1-9]00)$/.test(raw.weight) ? raw.weight : undefined);
    layer.align = ['left', 'center', 'right'].includes(raw.align) ? raw.align : 'center';
    const typeOn = num(raw.typeOn);
    if (typeOn > 0) layer.typeOn = typeOn;
  }
  if (type === 'particles') layer.particles = normParticles(raw.particles);
  if (type === 'star') layer.points = Math.max(3, Math.round(num(raw.points) ?? 5));

  layer.start = num(raw.start) ?? 0;
  layer.end = num(raw.end) ?? duration;

  // Colours. "none" fill means outline only; with neither fill nor stroke set, fill is white.
  const fillNone = raw.fill === 'none';
  const fill = fillNone ? undefined : color(raw.fill);
  let stroke = color(raw.stroke);
  if (type === 'line') {
    stroke = stroke ?? fill ?? WHITE;
  } else if (fillNone && !stroke) {
    stroke = WHITE;
  }
  layer.stroke = stroke ?? null;
  const lineWidth = num(raw.lineWidth);
  layer.lineWidth = lineWidth !== undefined && lineWidth >= 0 ? lineWidth : (layer.stroke ? 2 : 0);
  layer.radius = Math.max(0, num(raw.radius) ?? 0);
  layer.glow = Math.max(0, num(raw.glow) ?? 0);

  // Animated properties: explicit base value (if any), default, and keys.
  const keys = normKeys(raw.keys, KEYED);
  layer.props = {};
  for (const p of KEYED) {
    let base;
    let def;
    if (p === 'fill') {
      base = fill;
      def = type === 'line' || fillNone || (stroke && !fill) ? null : WHITE;
    } else {
      base = num(raw[p]);
      def = DEFAULTS[p];
    }
    layer.props[p] = { base, def, keys: keys[p] };
  }
  layer.ease = EASES.includes(raw.ease) ? raw.ease : 'inOut';
  layer.loop = normLoop(raw.loop);
  const fadeIn = num(raw.fadeIn);
  const fadeOut = num(raw.fadeOut);
  if (fadeIn > 0) layer.fadeIn = fadeIn;
  if (fadeOut > 0) layer.fadeOut = fadeOut;
  return layer;
}

/** The complete, safe form of any spec. */
export function normalizeSpec(spec) {
  const s = isObj(spec) ? spec : {};
  const aspect = Object.hasOwn(FRAMES, s.aspect) ? s.aspect : '16:9';
  const { width, height } = FRAMES[aspect];
  const duration = clamp(num(s.duration) ?? 6, 2, 30);
  const layers = (Array.isArray(s.layers) ? s.layers : []).map((l, i) => normLayer(l, i, duration)).filter(Boolean);
  return {
    aspect, width, height,
    short: Math.min(width, height),
    duration,
    bg: normBg(s.bg),
    camera: normCamera(s.camera),
    layers,
  };
}
