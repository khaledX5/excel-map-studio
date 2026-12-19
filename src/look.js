export const PALETTE = ['#1f6feb', '#e4572e', '#17936a', '#f2a900', '#8b4fc6', '#0e8fa8', '#d13d7b', '#6b8e23', '#a05a2c', '#4b5fc1', '#c0392b', '#54657a'];
const METERS_PER_PIXEL_AT_ZOOM_0 = 78271.517;
const MIN_BUBBLE = 5;

export const hexToRgb = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

export const metersPerPixel = (lat, zoom) => (METERS_PER_PIXEL_AT_ZOOM_0 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;

/** Own colour first, then the group's colour, then the next one in the palette. */
export function colorOf(point, { groups, groupColors, overrides }) {
  const own = overrides[point.id]?.color;
  if (own) return own;
  if (point.group === null) return groupColors[''] ?? PALETTE[0];
  return Object.hasOwn(groupColors, point.group) ? groupColors[point.group] : PALETTE[Math.max(0, groups.indexOf(point.group)) % PALETTE.length];
}

/** 0 to 1. Without a value column every point gets the same size. */
export function share(value, max) {
  if (value === null) return max === null ? 0.5 : 0;
  return max > 0 ? Math.max(0, value) / max : 0;
}

export const maxValue = (points) => points.reduce((max, p) => (p.value === null ? max : Math.max(max ?? 0, p.value)), null);

/** Area, not radius, follows the value, so a bubble twice as big means twice as much. */
export const bubbleRadius = (part, size) => Math.max(MIN_BUBBLE, Math.sqrt(part) * size);
