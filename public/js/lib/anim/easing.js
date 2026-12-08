// Easing curves (SPEC-002 §3.4). p runs from 0 to 1.
const N = 7.5625;
const D = 2.75;

export const EASING = {
  linear: (p) => p,
  in: (p) => p ** 3,
  out: (p) => 1 - (1 - p) ** 3,
  inOut: (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2),
  back: (p) => 1 + 2.70158 * (p - 1) ** 3 + 1.70158 * (p - 1) ** 2,
  bounce: (p) => {
    if (p < 1 / D) return N * p * p;
    if (p < 2 / D) return N * (p - 1.5 / D) ** 2 + 0.75;
    if (p < 2.5 / D) return N * (p - 2.25 / D) ** 2 + 0.9375;
    return N * (p - 2.625 / D) ** 2 + 0.984375;
  },
};

export function ease(name, p) {
  return (EASING[name] ?? EASING.inOut)(p);
}
