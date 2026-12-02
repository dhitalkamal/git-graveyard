// night palette. style.css uses the same hex values; a test checks both
export const COLORS = {
  night: '#0b1020',
  panel: '#121a30',
  text: '#e6ebf5',
  muted: '#aab4c8',
  focus: '#ffd166',
  added: '#7ee2a8',
  removed: '#ff9b9b',
  danger: '#ff8a8a',
  raised: '#ffe9a8',
};

// [text, background] pairs that appear on screen
export const PAIRS = [
  ['text', 'night'], ['muted', 'night'], ['text', 'panel'], ['muted', 'panel'], ['focus', 'night'],
  ['focus', 'panel'], ['added', 'panel'], ['removed', 'panel'], ['danger', 'panel'], ['raised', 'panel'],
];

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// wcag contrast ratio, 1 to 21
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// colors drawn by three only, not text; not in style.css
export const SCENE = {
  sky: '#0b1020',
  ground: '#17241d',
  moon: '#dfe7ff',
  stone: '#8d95a8',
  warn: '#9c8c74',
  danger: '#c24a4a',
  ward: '#7fa8d8',
  raised: '#ffe9a8',
  beam: '#fff4cc',
};
