import { performance } from 'node:perf_hooks';
import { generateDistrict } from '../js/model/district.js';
import { freshState } from '../js/model/state.js';
import { suggestPoints } from '../js/model/greedy.js';
const grid = generateDistrict();
for (const count of [1, 5]) {
  const start = performance.now();
  const proposal = await suggestPoints(grid, freshState(), count);
  console.log(JSON.stringify({ points: count, milliseconds: +(performance.now() - start).toFixed(2), added: proposal.added, meanMinutes: proposal.result.kpis.mean }));
}
