import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSpec, color, isPathData } from '../../public/js/lib/anim/normalize.js';

test('AC-6: invalid aspect, duration 99, count 5000, an unknown type and an invalid colour are clamped or ignored', () => {
  const n = normalizeSpec({
    aspect: '4:3', duration: 99, bg: '#zzz',
    layers: [
      { type: 'particles', particles: { count: 5000, size: 9, speed: 0.1, motion: 'tornado', color: 'red' } },
      { type: 'hologram', x: 10 },
      { type: 'circle', fill: 'not-a-colour', keys: [{ t: 1, fill: 'nope', x: 'left' }, { t: 2, x: 30 }] },
    ],
  });
  assert.equal(n.aspect, '16:9');
  assert.deepEqual([n.width, n.height, n.short], [1280, 720, 720]);
  assert.equal(n.duration, 30);
  assert.deepEqual(n.bg, { colors: ['#000000'], angle: 180 });
  assert.equal(n.layers.length, 2, 'unknown type dropped');
  assert.deepEqual(n.layers[0].particles, { count: 400, motion: 'drift', color: '#ffffff', size: 2, speed: 0.5 });
  const circle = n.layers[1];
  assert.equal(circle.props.fill.base, undefined, 'invalid colour treated as not set');
  assert.equal(circle.props.fill.def, '#ffffff');
  assert.deepEqual(circle.props.fill.keys, []);
  assert.deepEqual(circle.props.x.keys.map((k) => [k.t, k.v]), [[2, 30]]);
  assert.equal(normalizeSpec({ duration: 0.5 }).duration, 2);
});

test('nothing throws on any input', () => {
  for (const bad of [null, undefined, 7, 'spec', [], { layers: 'x' }, { layers: [null, 3, 'a', [], { type: 'rect', keys: 'k', loop: 5 }] }]) {
    const n = normalizeSpec(bad);
    assert.equal(n.aspect, '16:9');
    assert.equal(n.duration, bad && bad.layers ? 6 : 6);
  }
  assert.equal(normalizeSpec({ layers: [] }).layers.length, 0, 'empty layers → background only');
});

test('AC-13: defaults for rect, circle, text, particles and line; unusable polygon, path and text are ignored', () => {
  const n = normalizeSpec({
    aspect: '9:16',
    layers: [
      { type: 'rect' },
      { type: 'circle' },
      { type: 'text', text: 'Hi' },
      { type: 'particles' },
      { type: 'line', fill: '#123456' },
      { type: 'line' },
      { type: 'polygon', pts: [[0, 0], [1, 1]] },
      { type: 'path' },
      { type: 'path', d: 'hello world' },
      { type: 'text' },
      { type: 'text', text: '' },
    ],
  });
  assert.deepEqual([n.width, n.height, n.short], [720, 1280, 720]);
  assert.deepEqual(n.layers.map((l) => l.type), ['rect', 'circle', 'text', 'particles', 'line', 'line']);
  const [rect, circle, text, particles, line, bareLine] = n.layers;
  assert.deepEqual([rect.props.w.def, rect.props.h.def, rect.props.x.def, rect.props.y.def], [10, 10, 50, 50]);
  assert.equal(rect.props.fill.def, '#ffffff');
  assert.equal(rect.lineWidth, 0);
  assert.equal(circle.props.r.def, 5);
  assert.equal(text.props.size.def, 10);
  assert.equal(text.font, 'body');
  assert.equal(text.align, 'center');
  assert.deepEqual(particles.particles, { count: 50, motion: 'drift', color: '#ffffff', size: 1, speed: 1 });
  assert.equal(line.stroke, '#123456', 'line falls back to fill');
  assert.equal(line.lineWidth, 2);
  assert.equal(bareLine.stroke, '#ffffff');
  assert.equal(rect.start, 0);
  assert.equal(rect.end, 6);
  assert.equal(rect.ease, 'inOut');
});

test('fill "none" draws an outline only; stroke sets the default line width', () => {
  const [outline, stroked] = normalizeSpec({ layers: [{ type: 'star', fill: 'none' }, { type: 'rect', stroke: '#ff0000' }] }).layers;
  assert.equal(outline.props.fill.def, null);
  assert.equal(outline.stroke, '#ffffff');
  assert.equal(outline.points, 5);
  assert.equal(stroked.lineWidth, 2);
});

test('colour and path data checks', () => {
  assert.equal(color('#ABC'), '#abc');
  assert.equal(color('#a1b2c3d4'), '#a1b2c3d4');
  assert.equal(color('#12345'), undefined);
  assert.equal(color('rgb(0,0,0)'), undefined);
  assert.ok(isPathData('M10 55 L90 55 L75 75 L25 75 Z M48 55 L48 15 L78 50 Z'));
  assert.ok(isPathData('m0,0c1.5-2 3e1 4 .5.5z'));
  assert.ok(!isPathData('L10 10'));
  assert.ok(!isPathData('M10 10 <script>'));
});
