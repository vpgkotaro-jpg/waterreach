import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDistrict } from '../js/model/district.js';
import { freshState, validateState, encodeHash, decodeHash } from '../js/model/state.js';
import { analyze, planJSON, walkingStats } from '../js/model/analysis.js';
import { suggestPoints } from '../js/model/greedy.js';
import { flatGrid, closeTo } from './helpers.mjs';

test('Closing a sample bridge changes catchments and coverage', () => {
  const grid = generateDistrict(), state = freshState(), before = analyze(grid, state);
  state.blocked = [299]; const after = analyze(grid, state);
  assert.ok(after.kpis.mean > before.kpis.mean);
  assert.ok(after.kpis.coverage < before.kpis.coverage);
  assert.ok(after.owners.some((owner, i) => owner !== before.owners[i]));
  assert.equal(after.kpis.cutOff, 0);
});
test('Closing both bridges cuts off the east bank if all remaining points are west', () => {
  const grid = generateDistrict(), state = freshState();
  state.points = state.points.slice(0, 2); state.blocked = [299, 859];
  const result = analyze(grid, state);
  const eastPeople = grid.cells.filter(c => c.x > 20).reduce((sum, c) => sum + c.population, 0);
  assert.equal(result.kpis.cutOff, eastPeople);
});
test('Slow walker coverage uses the entire population and 0.6× speed', () => {
  const stats = walkingStats(flatGrid(4, 1, 10), new Float64Array([0, 18, 30, Infinity]), 30);
  assert.equal(stats.coverage, 75); assert.equal(stats.slowCoverage, 50);
  assert.equal(stats.cutOff, 10); closeTo(assert, stats.mean, 16); assert.equal(stats.p90, 30);
});
test('Adding a point restores service before optimising means in a disconnected plan', async () => {
  const grid = flatGrid(5, 1, 10), state = { ...freshState(), points: [{ id: 'P1', cell: 0, taps: 3 }], blocked: [2] };
  const result = await suggestPoints(grid, state, 1, { stride: 1 });
  assert.ok(result.added[0].cell > 2); assert.equal(result.result.kpis.cutOff, 10);
});
test('Suggested tap sizes meet the target in final catchments', async () => {
  const grid = generateDistrict(); const result = await suggestPoints(grid, freshState(), 5);
  for (const point of result.added) {
    const row = result.result.rows.find(row => row.id === point.id);
    assert.equal(row.taps, row.tapsNeeded);
    assert.ok(row.waitMinutes <= result.state.params.waitTarget);
  }
  assert.deepEqual(result.state.points.slice(0, 3), freshState().points);
});
test('Extreme valid demand produces an importable suggestion with enough taps', async () => {
  const state = freshState(); Object.assign(state.params, { litres: 20, carry: 2, household: 1, hours: 1, flow: 1, handling: 120 });
  const suggestion = await suggestPoints(generateDistrict(), state, 1);
  assert.doesNotThrow(() => validateState(suggestion.state));
  const added = suggestion.result.rows.find(row => row.id === suggestion.added[0].id);
  assert.ok(added.taps > 1000); assert.equal(added.unstable, false);
});
test('Export preserves unbounded meaning and imports by recomputing KPIs', () => {
  const grid = generateDistrict(), state = freshState(), result = analyze(grid, state);
  const exported = JSON.parse(planJSON(state, result));
  assert.equal(exported.kpis.totalHours, 'unbounded or unreachable');
  assert.deepEqual(validateState(exported), state);
  assert.equal(analyze(grid, validateState(exported)).kpis.totalHours, Infinity);
});
test('Empty plans and all closed residential cells round-trip safely', () => {
  const state = freshState(); state.points = [];
  state.blocked = generateDistrict().cells.map((c, i) => c.type !== 'river' ? i : -1).filter(i => i >= 0);
  const roundTrip = decodeHash(encodeHash(state));
  assert.deepEqual(roundTrip, state);
  const result = analyze(generateDistrict(), roundTrip);
  assert.equal(result.kpis.cutOff, result.kpis.totalPopulation);
  assert.equal(result.kpis.mean, Infinity);
});
test('Greedy can be cancelled at cooperative yield boundaries', async () => {
  await assert.rejects(suggestPoints(generateDistrict(), freshState(), 5, { yieldControl: async () => { throw new Error('cancelled'); } }), /cancelled/);
});
