import { generateDistrict, initialPoints, isWalkable } from './district.js';
export const DEFAULTS = Object.freeze({ litres: 3, carry: 10, household: 2.3, hours: 12, flow: 12, handling: 30, load: 0.75, target: 30, waitTarget: 10, slow: false });
export const PARAM_RULES = {
  litres: [3, 20], carry: [2, 30], household: [1, 10], hours: [1, 24],
  flow: [1, 30], handling: [0, 120], load: [0.3, 1], target: [5, 90], waitTarget: [1, 30]
};
export const freshState = () => ({ version: 1, params: { ...DEFAULTS }, points: initialPoints(), blocked: [] });

export function validateState(value, grid = generateDistrict()) {
  if (!value || value.version !== 1 || !Array.isArray(value.points) || !Array.isArray(value.blocked) || !value.params) throw new Error('Unsupported plan format. Use a WaterReach version 1 plan.');
  const params = {};
  for (const [key, [min, max]] of Object.entries(PARAM_RULES)) {
    const n = value.params[key];
    if (typeof n !== 'number' || !Number.isFinite(n) || n < min || n > max) throw new Error(`Invalid ${key} value (${min}–${max} required).`);
    params[key] = n;
  }
  if (typeof value.params.slow !== 'boolean') throw new Error('Invalid slow walker setting.');
  params.slow = value.params.slow;
  const blocked = [...new Set(value.blocked)];
  if (blocked.some(i => !Number.isInteger(i) || !isWalkable(grid, i))) throw new Error('Invalid closed cell.');
  const closed = new Set(blocked), used = new Set(), ids = new Set();
  if (value.points.length > grid.cells.length) throw new Error('Too many water points.');
  const points = value.points.map(p => {
    if (!p || !/^P[1-9]\d{0,5}$/.test(p.id) || ids.has(p.id) || !Number.isInteger(p.cell) || !isWalkable(grid, p.cell, closed) || used.has(p.cell) || !Number.isInteger(p.taps) || p.taps < 1 || p.taps > 100000) throw new Error('Invalid or duplicate water point. Taps must be 1–100,000.');
    used.add(p.cell); ids.add(p.id);
    return { id: p.id, cell: p.cell, taps: p.taps };
  });
  return { version: 1, params, points, blocked: blocked.sort((a, b) => a - b) };
}

export function encodeHash(state) {
  const compact = [1, Object.keys(DEFAULTS).map(k => state.params[k]), state.points.map(p => [Number(p.id.slice(1)), p.cell, p.taps]), state.blocked];
  return '#wr=' + btoa(JSON.stringify(compact)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}
export function decodeHash(hash) {
  if (!hash.startsWith('#wr=') || hash.length > 100000) throw new Error('Invalid WaterReach share link.');
  try {
    const [version, values, points, blocked] = JSON.parse(atob(hash.slice(4).replaceAll('-', '+').replaceAll('_', '/')));
    const params = Object.fromEntries(Object.keys(DEFAULTS).map((key, i) => [key, values[i]]));
    return validateState({ version, params, points: points.map(([id, cell, taps]) => ({ id: `P${id}`, cell, taps })), blocked });
  } catch { throw new Error('This share link is invalid or uses an unsupported plan format.'); }
}
export const nextPointId = points => `P${Math.max(0, ...points.map(p => Number(p.id.slice(1)))) + 1}`;
