// the one place that reads the reduced motion setting
const query = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

export const motionOn = () => !query?.matches;

export function onMotionChange(fn) {
  query?.addEventListener('change', () => fn(motionOn()));
}
