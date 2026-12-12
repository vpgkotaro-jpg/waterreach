import { isWalkable } from './district.js';

/** Speed in km/h; slope is rise / horizontal run. */
export const tobler = slope => 6 * Math.exp(-3.5 * Math.abs(slope + 0.05));

export function buildGraph(grid, blocked = []) {
  const closed = new Set(blocked), edges = Array.from({ length: grid.cells.length }, () => []);
  const walkable = grid.cells.map((_, i) => isWalkable(grid, i, closed));
  for (let i = 0; i < grid.cells.length; i++) {
    if (!walkable[i]) continue;
    const { x, y, elevation } = grid.cells[i];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || nx >= grid.width || ny < 0 || ny >= grid.height) continue;
      const j = ny * grid.width + nx;
      if (!walkable[j]) continue;
      // No diagonal corner cutting across a river or closed cell.
      if (dx && dy && (!walkable[y * grid.width + nx] || !walkable[ny * grid.width + x])) continue;
      const distance = grid.cellSize * Math.hypot(dx, dy);
      const slope = (grid.cells[j].elevation - elevation) / distance;
      edges[i].push({ to: j, forward: distance * 0.06 / tobler(slope), reverse: distance * 0.06 / tobler(-slope) });
    }
  }
  return { edges, walkable };
}

class MinHeap {
  constructor() { this.items = []; }
  push(cell, time) {
    const a = this.items, item = { cell, time }; let i = a.length;
    a.push(item);
    while (i > 0) { const p = (i - 1) >> 1; if (a[p].time <= time) break; a[i] = a[p]; i = p; }
    a[i] = item;
  }
  pop() {
    const a = this.items, first = a[0], last = a.pop();
    if (a.length) {
      let i = 0;
      while (i * 2 + 1 < a.length) {
        let child = i * 2 + 1;
        if (child + 1 < a.length && a[child + 1].time < a[child].time) child++;
        if (a[child].time >= last.time) break;
        a[i] = a[child]; i = child;
      }
      a[i] = last;
    }
    return first;
  }
}

/** Multi-source Dijkstra. Times are minutes. reverse traverses transposed costs. */
export function dijkstra(graph, sources, reverse = false, speedMultiplier = 1) {
  const distances = new Float64Array(graph.edges.length).fill(Infinity), heap = new MinHeap();
  for (const source of sources) if (graph.walkable[source]) { distances[source] = 0; heap.push(source, 0); }
  while (heap.items.length) {
    const { cell, time } = heap.pop();
    if (time > distances[cell]) continue;
    for (const edge of graph.edges[cell]) {
      const next = time + (reverse ? edge.reverse : edge.forward) / speedMultiplier;
      if (next < distances[edge.to]) { distances[edge.to] = next; heap.push(edge.to, next); }
    }
  }
  return distances;
}

export function pointRoundTrips(graph, cell, loadFactor) {
  // Reverse search gives resident -> point. Forward search gives point -> resident.
  // Retain point identity: independently merging the two multi-source minima
  // could incorrectly send a resident to one point and return from another.
  const outbound = dijkstra(graph, [cell], true);
  const loadedReturn = dijkstra(graph, [cell], false, loadFactor);
  return outbound.map((time, i) => time + loadedReturn[i]);
}

export function assignPoints(graph, points, loadFactor) {
  const times = new Float64Array(graph.edges.length).fill(Infinity);
  const owners = new Int32Array(graph.edges.length).fill(-1);
  points.forEach((point, p) => {
    const roundTrips = pointRoundTrips(graph, point.cell, loadFactor);
    for (let i = 0; i < times.length; i++) if (roundTrips[i] < times[i]) { times[i] = roundTrips[i]; owners[i] = p; }
  });
  return { times, owners };
}
