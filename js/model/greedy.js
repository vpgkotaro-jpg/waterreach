import { buildGraph, assignPoints, pointRoundTrips } from './paths.js';
import { analyze } from './analysis.js';
import { nextPointId } from './state.js';

/** Pure asynchronous planner; caller supplies yielding/progress hooks (no DOM here). */
export async function suggestPoints(grid, state, count = 1, { stride = 2, yieldControl = async () => {}, onProgress = () => {} } = {}) {
  if (!Number.isInteger(count) || count < 1 || count > 5) throw new RangeError('Choose 1–5 points');
  const graph = buildGraph(grid, state.blocked);
  const planned = structuredClone(state), occupied = new Set(state.points.map(p => p.cell));
  let { times } = assignPoints(graph, state.points, state.params.load);
  // Checkerboard sampling: every other cell, retaining both sides of the river.
  const candidates = grid.cells.map((_, i) => i).filter(i => graph.walkable[i] && (grid.cells[i].x + grid.cells[i].y) % stride === 0);
  const cache = new Map(), added = [];
  for (let step = 0; step < count; step++) {
    let best = null;
    for (let c = 0; c < candidates.length; c++) {
      const cell = candidates[c];
      if (occupied.has(cell)) continue;
      let proposed = cache.get(cell);
      if (!proposed) { proposed = pointRoundTrips(graph, cell, state.params.load); cache.set(cell, proposed); }
      let weighted = 0, reachable = 0, cutOff = 0, covered = 0;
      for (let i = 0; i < times.length; i++) {
        const pop = grid.cells[i].population;
        if (!pop) continue;
        const time = Math.min(times[i], proposed[i]);
        if (!Number.isFinite(time)) { cutOff += pop; continue; }
        weighted += pop * time; reachable += pop;
        if (time <= state.params.target) covered += pop;
      }
      const mean = reachable ? weighted / reachable : Infinity;
      if (!best || cutOff < best.cutOff || (cutOff === best.cutOff && (mean < best.mean - 1e-9 || (Math.abs(mean - best.mean) < 1e-9 && covered > best.covered)))) best = { cell, mean, covered, cutOff };
      if (c % (step ? 96 : 24) === 0) { onProgress((step + c / candidates.length) / count); await yieldControl(); }
    }
    if (!best) break;
    const point = { id: nextPointId(planned.points), cell: best.cell, taps: 1 };
    planned.points.push(point); occupied.add(best.cell); added.push(point);
    const selectedTimes = cache.get(best.cell);
    times = times.map((time, i) => Math.min(time, selectedTimes[i]));
  }
  // Allocate new points for the final catchments. Existing point taps stay unchanged.
  const sizing = analyze(grid, planned, graph);
  for (const point of added) point.taps = sizing.rows.find(row => row.id === point.id).tapsNeeded;
  onProgress(1);
  return { state: planned, added, result: analyze(grid, planned, graph) };
}
