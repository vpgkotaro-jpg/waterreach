import test from 'node:test';
import assert from 'node:assert/strict';
import { tobler, buildGraph, dijkstra, pointRoundTrips, assignPoints } from '../js/model/paths.js';
import { walkingStats } from '../js/model/analysis.js';
import { flatGrid, closeTo } from './helpers.mjs';
test('Tobler peaks exactly at slope −0.05', () => assert.equal(tobler(-0.05), 6));
test('Tobler decays symmetrically about −0.05', () => closeTo(assert, tobler(-0.25), tobler(0.15)));
test('Uphill is slower than flat', () => assert.ok(tobler(0.1) < tobler(0)));
test('Flat grid has exact axial and diagonal times', () => {
  const d = dijkstra(buildGraph(flatGrid(5, 5)), [0]);
  closeTo(assert, d[4], 200 * 0.06 / tobler(0));
  closeTo(assert, d[24], 200 * Math.SQRT2 * 0.06 / tobler(0));
});
test('Multi-source search selects closest source', () => {
  const d = dijkstra(buildGraph(flatGrid(5, 1)), [0, 4]);
  closeTo(assert, d[3], 50 * 0.06 / tobler(0));
  assert.equal(d[4], 0);
});
test('Impassable wall forces a detour through its gap, without corner cutting', () => {
  const grid = flatGrid(5, 5), blocked = [2, 7, 12, 17];
  const d = dijkstra(buildGraph(grid, blocked), [0]);
  const expectedSteps = 2 * (3 + Math.SQRT2) + 2;
  closeTo(assert, d[4], expectedSteps * 50 * 0.06 / tobler(0));
});
test('Unreachable population is cut off, excluded from means but included in coverage denominator', () => {
  const grid = flatGrid(3, 1), d = dijkstra(buildGraph(grid, [1]), [0]);
  assert.equal(d[2], Infinity);
  const stats = walkingStats(grid, d, 30);
  assert.equal(stats.cutOff, 2); assert.equal(stats.mean, 0);
  closeTo(assert, stats.coverage, 100 / 3);
});
test('Round trip uses reversed slope and load multiplier', () => {
  const grid = flatGrid(2, 1); grid.cells[1].elevation = 5;
  const times = pointRoundTrips(buildGraph(grid), 1, 0.75);
  closeTo(assert, times[0], 3 / tobler(0.1) + 3 / tobler(-0.1) / 0.75);
});
test('Each assignment uses one point for both legs', () => {
  const grid = flatGrid(5, 1); grid.cells.forEach((c, i) => { c.elevation = i * i * 5; });
  const graph = buildGraph(grid), points = [{ cell: 0 }, { cell: 4 }];
  const a = assignPoints(graph, points, 0.6), left = pointRoundTrips(graph, 0, 0.6), right = pointRoundTrips(graph, 4, 0.6);
  for (let i = 0; i < 5; i++) closeTo(assert, a.times[i], Math.min(left[i], right[i]));
});
