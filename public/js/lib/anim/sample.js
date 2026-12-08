// The sample spec played when the project has no animation (SPEC-002 §13).
export const SAMPLE_SPEC = Object.freeze({
  aspect: '16:9',
  duration: 6,
  bg: { gradient: ['#ff9a5a', '#3a2a6b'], angle: 180 },
  layers: [
    { type: 'circle', x: 50, y: 62, r: 16, fill: '#ffd36b', glow: 40, keys: [{ t: 0, y: 70 }, { t: 6, y: 58 }], ease: 'inOut' },
    { type: 'rect', x: 50, y: 84, w: 100, h: 32, fill: '#24305e' },
    { type: 'particles', particles: { count: 40, motion: 'twinkle', color: '#ffffff', size: 0.4 } },
    {
      type: 'path', d: 'M10 55 L90 55 L75 75 L25 75 Z M48 55 L48 15 L78 50 Z', x: 20, y: 70, size: 16, fill: '#ffffff',
      keys: [{ t: 0, x: 12 }, { t: 6, x: 80 }], loop: { bob: 1.2, sway: 4, speed: 0.6 },
    },
    { type: 'text', text: 'Sample preview', x: 50, y: 20, size: 7, font: 'display', fill: '#ffffff', fadeIn: 1 },
  ],
});
