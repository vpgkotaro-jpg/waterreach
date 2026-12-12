export const SEED = 202612;
export function seededRandom(seed) {
  let n = seed >>> 0;
  return () => {
    n += 0x6D2B79F5;
    let t = n;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function generateDistrict(seed = SEED) {
  const width = 40, height = 28, cellSize = 50, random = seededRandom(seed);
  const cells = [];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const river = x === 19 || x === 20;
    const bridge = river && (y === 7 || y === 21);
    const road = x % 6 === 3 || y % 7 === 0;
    const density = Math.exp(-((x - 22) ** 2 / 170 + (y - 14) ** 2 / 95));
    const elevation = 4 + (x > 20 ? 92 * Math.exp(-((x - 33) ** 2 / 55 + (y - 10) ** 2 / 130)) : 3 * Math.sin(y / 6));
    cells.push({ x, y, elevation: Math.round(elevation * 10) / 10,
      type: bridge ? 'bridge' : river ? 'river' : road ? 'road' : 'open',
      population: river ? 0 : Math.round((2 + 24 * density) * (0.65 + random() * 0.7)) });
  }
  return { seed, width, height, cellSize, cells };
}
export const initialPoints = () => [
  { id: 'P1', cell: 6 + 8 * 40, taps: 3 },
  { id: 'P2', cell: 13 + 22 * 40, taps: 3 },
  { id: 'P3', cell: 33 + 19 * 40, taps: 3 }
];
export function isWalkable(grid, index, blocked = new Set()) {
  return index >= 0 && index < grid.cells.length && grid.cells[index].type !== 'river' && !blocked.has(index);
}
