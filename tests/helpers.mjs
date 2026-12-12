export function flatGrid(width, height, population = 1) {
  return { width, height, cellSize: 50, cells: Array.from({ length: width * height }, (_, i) => ({ x: i % width, y: Math.floor(i / width), elevation: 0, type: 'open', population })) };
}
export const closeTo = (assert, actual, expected, epsilon = 1e-9) => assert.ok(Math.abs(actual - expected) < epsilon, `${actual} != ${expected}`);
