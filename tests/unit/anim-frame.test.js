import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EASING } from '../../public/js/lib/anim/easing.js';
import { normalizeSpec } from '../../public/js/lib/anim/normalize.js';
import { frameAt, layerAt, mixColor, propAt } from '../../public/js/lib/anim/frame.js';
import { SAMPLE_SPEC } from '../../public/js/lib/anim/sample.js';

const r3 = (v) => Math.round(v * 1000) / 1000;
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);

test('AC-1: the sample spec gives §13\'s table at t = 0, 1.5, 3 and 6', () => {
  const spec = normalizeSpec(SAMPLE_SPEC);
  const table = [
    [0, 70, 12, 70, 0, 0],
    [1.5, 69.25, 16.25, 69.295, -2.351, 1],
    [3, 64, 46, 68.859, -3.804, 1],
    [6, 58, 80, 69.295, -2.351, 1],
  ];
  for (const [t, sunY, boatX, boatY, boatRot, labelOpacity] of table) {
    const sun = layerAt(spec.layers[0], t);
    const boat = layerAt(spec.layers[3], t);
    const label = spec.layers[4];
    assert.equal(r3(sun.y), sunY, `sun y at ${t}`);
    assert.equal(r3(boat.x), boatX, `boat x at ${t}`);
    assert.equal(r3(boat.y), boatY, `boat y at ${t}`);
    assert.equal(r3(boat.rotate) + 0, boatRot, `boat rotate at ${t}`);
    const labelState = layerAt(label, t);
    assert.equal(labelState ? r3(labelState.opacity) : 0, labelOpacity, `label opacity at ${t}`);
  }
});

test('AC-2: easing curves hit 0 and 1 at the ends; inOut, back and bounce checkpoints', () => {
  for (const [name, fn] of Object.entries(EASING)) {
    near(fn(0), 0);
    near(fn(1), 1);
    assert.ok(name);
  }
  near(EASING.inOut(0.5), 0.5);
  let overshoot = false;
  for (let p = 0.01; p < 1; p += 0.01) if (EASING.back(p) > 1) overshoot = true;
  assert.ok(overshoot, 'back exceeds 1 inside (0, 1)');
  near(EASING.bounce(1.5 / 2.75), 0.75);
});

test('§6: a layer whose end is not after its start is never drawn', () => {
  const [same, before] = normalizeSpec({ duration: 6, layers: [{ type: 'rect', start: 3, end: 3 }, { type: 'rect', start: 4, end: 2 }] }).layers;
  for (const t of [2, 3, 4]) {
    assert.equal(layerAt(same, t), null, `end = start at t = ${t}`);
    assert.equal(layerAt(before, t), null, `end < start at t = ${t}`);
  }
});

test('AC-3: first key at start wins; later first key eases from an explicit base; a default never eases', () => {
  const [atStart, later, noBase] = normalizeSpec({
    layers: [
      { type: 'rect', x: 10, keys: [{ t: 0, x: 40 }, { t: 2, x: 60 }] },
      { type: 'rect', x: 10, ease: 'linear', keys: [{ t: 2, x: 30 }] },
      { type: 'rect', keys: [{ t: 1, opacity: 0 }, { t: 2, opacity: 1 }] },
    ],
  }).layers;
  assert.equal(layerAt(atStart, 0).x, 40);
  assert.equal(layerAt(later, 0).x, 10);
  assert.equal(layerAt(later, 1).x, 20);
  assert.equal(layerAt(later, 3).x, 30, 'holds the last key');
  assert.equal(layerAt(noBase, 0), null, 'opacity 0 at t = 0 → not drawn');
  assert.equal(propAt(noBase.props.opacity, 0, 0, 'inOut'), 0);
  assert.equal(layerAt(noBase, 2).opacity, 1);
});

test('two keys at the same time: the later one in the list wins from that time on', () => {
  const [l] = normalizeSpec({ layers: [{ type: 'rect', ease: 'linear', keys: [{ t: 0, x: 0 }, { t: 1, x: 10 }, { t: 1, x: 90 }, { t: 2, x: 100 }] }] }).layers;
  assert.equal(layerAt(l, 1).x, 90);
  assert.equal(layerAt(l, 1.5).x, 95);
  assert.equal(layerAt(l, 0.5).x, 5);
});

test('AC-4: colours interpolate per channel', () => {
  assert.equal(mixColor('#000000', '#ffffff', 0.5), '#808080');
  const [l] = normalizeSpec({ layers: [{ type: 'rect', ease: 'linear', keys: [{ t: 0, fill: '#000000' }, { t: 2, fill: '#ffffff' }] }] }).layers;
  assert.equal(layerAt(l, 1).fill, '#808080');
  assert.equal(mixColor('#f00', '#00f', 0.5), '#800080');
});

test('AC-5: the same spec at the same t gives identical frames, particles included', () => {
  const raw = {
    aspect: '1:1', camera: { keys: [{ t: 0, scale: 1 }, { t: 6, scale: 1.4, x: 40 }] },
    layers: [
      ...['snow', 'rise', 'drift', 'twinkle', 'burst'].map((motion) => ({ type: 'particles', x: 30, particles: { count: 120, motion } })),
      { type: 'star', loop: { spin: 30, pulse: 0.5 } },
    ],
  };
  for (const t of [0, 0.7, 2.25, 5.9]) {
    assert.deepEqual(frameAt(normalizeSpec(raw), t), frameAt(normalizeSpec(raw), t));
  }
  const f = frameAt(normalizeSpec(raw), 1);
  assert.equal(f.layers[0].particles.length, 120);
  assert.ok(f.layers.slice(0, 5).every((l) => l.particles.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))));
  assert.notDeepEqual(f.layers[0].particles, frameAt(normalizeSpec(raw), 2).layers[0].particles, 'snow moves');
});

test('AC-7: fadeIn 1 gives opacity 0.5 at start + 0.5; typeOn 2 shows half the characters at start + 1', () => {
  const [fade, typed, fadeOut] = normalizeSpec({
    layers: [
      { type: 'circle', start: 1, fadeIn: 1 },
      { type: 'text', text: 'Hello', start: 1, typeOn: 2 },
      { type: 'circle', start: 0, end: 4, fadeOut: 2 },
    ],
  }).layers;
  near(layerAt(fade, 1.5).opacity, 0.5);
  assert.equal(layerAt(typed, 2).text, 'He');
  assert.equal(layerAt(typed, 3).text, 'Hello');
  near(layerAt(fadeOut, 3).opacity, 0.5);
});

test('visibility, loop drift and spin, camera', () => {
  const spec = normalizeSpec({
    camera: { keys: [{ t: 0, x: 50, y: 50, scale: 1 }, { t: 6, x: 30, y: 40, scale: 2 }], ease: 'linear' },
    layers: [
      { type: 'rect', start: 2, end: 3 },
      { type: 'rect', start: 3, end: 3 - 1 },
      { type: 'rect', loop: { spin: 10, drift: 4, speed: 0.25 } },
    ],
  });
  assert.equal(layerAt(spec.layers[0], 1), null);
  assert.ok(layerAt(spec.layers[0], 2.5));
  assert.equal(layerAt(spec.layers[1], 2.5), null, 'end ≤ start: never visible');
  const s = layerAt(spec.layers[2], 2);
  near(s.rotate, 20);
  near(s.x, 50 + Math.sin(2 * 0.25 * 2 * Math.PI / 2) * 4);
  assert.deepEqual(frameAt(spec, 3).camera, { x: 40, y: 45, scale: 1.5 });
  assert.deepEqual(frameAt(normalizeSpec({}), 1).camera, { x: 50, y: 50, scale: 1 });
});
