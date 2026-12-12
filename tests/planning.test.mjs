import test from 'node:test';
import assert from 'node:assert/strict';
import { suggestPoints } from '../js/model/greedy.js';
import { analyze } from '../js/model/analysis.js';
import { DEFAULTS } from '../js/model/state.js';
import { flatGrid } from './helpers.mjs';
test('Greedy finds known optimum at the centre of a five-cell line', async () => {
  const state = { params: { ...DEFAULTS }, points: [], blocked: [] };
  const result = await suggestPoints(flatGrid(5, 1), state, 1, { stride: 1 });
  assert.equal(result.added[0].cell, 2);
});
test('Adding a greedy point never worsens reachable mean or individual time', async () => {
  const grid = flatGrid(7, 3), state = { params: { ...DEFAULTS }, points: [{ id: 'P1', cell: 0, taps: 2 }], blocked: [] };
  const before = analyze(grid, state), after = await suggestPoints(grid, state, 2, { stride: 1 });
  assert.ok(after.result.kpis.mean <= before.kpis.mean);
  before.times.forEach((time, i) => assert.ok(after.result.times[i] <= time));
  assert.equal(after.added.length, 2);
});
test('No water points gives all population cut off and no finite walking mean', () => {
  const result = analyze(flatGrid(3, 1), { params: { ...DEFAULTS }, points: [], blocked: [] });
  assert.equal(result.kpis.cutOff, 3); assert.equal(result.kpis.mean, Infinity); assert.equal(result.kpis.coverage, 0);
});
test('Queue overload makes daily total unbounded', () => {
  const result = analyze(flatGrid(3, 1, 1000), { params: { ...DEFAULTS }, points: [{ id: 'P1', cell: 0, taps: 1 }], blocked: [] });
  assert.equal(result.kpis.unstablePoints, 1); assert.equal(result.kpis.totalHours, Infinity);
});
test('Fractional aggregate households use ceiling trips per household', () => {
  const result = analyze(flatGrid(1, 1, 23), { params: { ...DEFAULTS, litres: 5 }, points: [{ id: 'P1', cell: 0, taps: 1 }], blocked: [] });
  assert.equal(result.tripsPerHousehold, 2); assert.equal(result.rows[0].tripsDay, 20);
});
