import { buildGraph, assignPoints } from './paths.js';
import { erlangC, minimumTaps } from './queue.js';

export function walkingStats(grid, times, target) {
  let totalPopulation = 0, reachablePopulation = 0, within = 0, slowWithin = 0, weighted = 0;
  let worstMinutes = -1, worstCell = null;
  const distribution = [];
  grid.cells.forEach((cell, i) => {
    const pop = cell.population;
    totalPopulation += pop;
    if (!pop || !Number.isFinite(times[i])) return;
    reachablePopulation += pop; weighted += times[i] * pop;
    if (times[i] <= target) within += pop;
    if (times[i] / 0.6 <= target) slowWithin += pop;
    if (times[i] > worstMinutes) { worstMinutes = times[i]; worstCell = i; }
    distribution.push({ time: times[i], pop });
  });
  distribution.sort((a, b) => a.time - b.time);
  let accumulated = 0, p90 = Infinity;
  for (const item of distribution) { accumulated += item.pop; if (accumulated >= reachablePopulation * 0.9) { p90 = item.time; break; } }
  return { totalPopulation, reachablePopulation, cutOff: totalPopulation - reachablePopulation,
    coverage: totalPopulation ? within / totalPopulation * 100 : 0,
    slowCoverage: totalPopulation ? slowWithin / totalPopulation * 100 : 0,
    mean: reachablePopulation ? weighted / reachablePopulation : Infinity,
    p90, worstMinutes: worstCell === null ? Infinity : worstMinutes, worstCell };
}

export function analyze(grid, state, graph = buildGraph(grid, state.blocked)) {
  const { params, points } = state;
  const { times, owners } = assignPoints(graph, points, params.load);
  const kpis = walkingStats(grid, times, params.target);
  const tripsPerHousehold = Math.ceil(params.litres * params.household / params.carry);
  const serviceSeconds = params.carry / params.flow * 60 + params.handling;
  const mu = 3600 / serviceSeconds;
  const people = new Float64Array(points.length);
  let walkingHours = 0;
  grid.cells.forEach((cell, i) => {
    if (owners[i] < 0) return;
    people[owners[i]] += cell.population;
    walkingHours += cell.population / params.household * tripsPerHousehold * times[i] / 60;
  });
  let queueHours = 0;
  const rows = points.map((point, i) => {
    const tripsDay = people[i] / params.household * tripsPerHousehold;
    const lambda = tripsDay / params.hours;
    const queue = erlangC(lambda, mu, point.taps);
    queueHours += tripsDay * queue.waitMinutes / 60;
    return { ...point, people: people[i], tripsDay, lambda, mu, ...queue, tapsNeeded: minimumTaps(lambda, mu, params.waitTarget) };
  });
  return { times, owners, rows, tripsPerHousehold, serviceSeconds, kpis: {
    ...kpis, walkingHours, queueHours, totalHours: walkingHours + queueHours,
    unstablePoints: rows.filter(row => row.unstable).length
  } };
}

/** JSON cannot represent Infinity: preserve its meaning explicitly. */
export const planJSON = (state, result) => JSON.stringify({ ...state,
  district: 'Synthetic sample district – not a real place', seed: 202612,
  kpis: result.kpis, pointResults: result.rows
}, (_, value) => typeof value === 'number' && !Number.isFinite(value) ? 'unbounded or unreachable' : value, 2);
