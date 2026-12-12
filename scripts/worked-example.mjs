import { generateDistrict } from '../js/model/district.js';
import { freshState } from '../js/model/state.js';
import { analyze } from '../js/model/analysis.js';
import { suggestPoints } from '../js/model/greedy.js';
import { tobler } from '../js/model/paths.js';
import { erlangC } from '../js/model/queue.js';
const grid = generateDistrict(), state = freshState(), initial = analyze(grid, state);
const proposal = await suggestPoints(grid, state, 1);
const bridge = structuredClone(state); bridge.blocked = [7 * 40 + 19];
const closed = analyze(grid, bridge);
const n = value => Number.isFinite(value) ? value.toFixed(6) : 'unbounded / unreachable';
const row = initial.rows[0];
console.log(`# Reproducible worked example

These are calculated outputs from the actual model, not measured outcomes.
Synthetic sample district – not a real place.

Reproduce from the app root with \`node scripts/worked-example.mjs\`.
In the UI, choose Reset sample. The UI rounds most values to one decimal place.
Coordinates below are one-based (column, row).

## Default sample

| Metric | Model output |
| --- | ---: |
| Population | ${initial.kpis.totalPopulation} people |
| Within 30 min round trip | ${n(initial.kpis.coverage)}% |
| Population-weighted mean round trip | ${n(initial.kpis.mean)} min |
| Population-weighted 90th percentile | ${n(initial.kpis.p90)} min |
| Worst reachable populated cell | (${grid.cells[initial.kpis.worstCell].x + 1}, ${grid.cells[initial.kpis.worstCell].y + 1}), ${n(initial.kpis.worstMinutes)} min |
| Cut off | ${initial.kpis.cutOff} people |
| Slow walker coverage (0.6× speed) | ${n(initial.kpis.slowCoverage)}% |
| Walking only | ${n(initial.kpis.walkingHours)} person-hours/day |
| Walking + queueing | ${n(initial.kpis.totalHours)} person-hours/day |
| Unstable points | ${initial.kpis.unstablePoints} points |

## Hand-check P1

P1 has ${row.people} assigned people and ${row.taps} taps.

1. Household demand = 3 L/person/day × 2.3 people/household = 6.9 L/household/day.
2. Trips = ceil(6.9 / 10) = 1 trip/household/day.
3. Assigned households = ${row.people} / 2.3 = ${n(row.people / 2.3)} households.
4. Arrival rate λ = ${row.people} / 2.3 / 12 = ${n(row.lambda)} trips/h.
5. Service time = 10 L / (12 L/min) × 60 + 30 s = ${n(initial.serviceSeconds)} s/trip.
6. Per-tap service rate μ = 3,600 / 80 = ${n(row.mu)} trips/h/tap.
7. Offered load a = λ/μ = ${n(row.lambda / row.mu)}; utilisation ρ = a/3 = ${n(row.utilisation)}.
8. Erlang C denominator = 1 + a + a²/2 + a³/[6(1−ρ)]. The numerator is a³/[6(1−ρ)]. Their ratio is P(wait) = ${n(row.probabilityWait)}.
9. Wq = P(wait) / (3 × 45 − λ) × 60 = ${n(row.waitMinutes)} min. The UI shows ${row.waitMinutes.toFixed(1)} min.
10. With 2 taps, Wq = ${n(erlangC(row.lambda, row.mu, 2).waitMinutes)} min, above the 10 min target; the smallest acceptable count is ${row.tapsNeeded} taps.

P3 has ${initial.rows[2].people} assigned people: λ = ${n(initial.rows[2].lambda)} trips/h, but 3 × 45 = 135 trips/h capacity. It is unstable. The app reports no finite mean wait or total daily queueing time. Its minimum recommendation is ${initial.rows[2].tapsNeeded} taps.

## Hand-check one flat step

At zero slope, speed is 6 × exp(−3.5 × 0.05) = ${n(tobler(0))} km/h.
A 50 m flat step takes 0.05 / v × 60 = ${n(3 / tobler(0))} min outbound.
Returning at 0.75× speed takes ${n(3 / tobler(0) / .75)} min.
The round trip is ${n(3 / tobler(0) * (1 + 1 / .75))} min.
This exact flat-grid case is tested; the synthetic terrain itself is not flat.

## Suggest next point

Choose Suggest next point. P4 is placed at (${grid.cells[proposal.added[0].cell].x + 1}, ${grid.cells[proposal.added[0].cell].y + 1}), cell index ${proposal.added[0].cell}, with ${proposal.added[0].taps} taps.

| Metric | Before | After |
| --- | ---: | ---: |
| Mean round trip | ${n(initial.kpis.mean)} min | ${n(proposal.result.kpis.mean)} min |
| Within 30 min | ${n(initial.kpis.coverage)}% | ${n(proposal.result.kpis.coverage)}% |
| Slow walker coverage | ${n(initial.kpis.slowCoverage)}% | ${n(proposal.result.kpis.slowCoverage)}% |
| Walking + queueing | unbounded | ${n(proposal.result.kpis.totalHours)} person-hours/day |
| Unstable points | ${initial.kpis.unstablePoints} | ${proposal.result.kpis.unstablePoints} |

## Close a bridge

Reset sample. Choose Block / unblock cell and close cell (20, 8), index 299, the west half of the northern crossing. The diagonal corner rule prevents bypassing the closure.

Mean round trip becomes ${n(closed.kpis.mean)} min; coverage becomes ${n(closed.kpis.coverage)}%; P90 becomes ${n(closed.kpis.p90)} min. ${closed.kpis.cutOff} people are cut off because the southern crossing remains open. The number of cells whose catchment changes is ${Array.from(initial.owners).filter((owner, i) => owner !== closed.owners[i]).length} (including the closed cell).

Use Undo to restore the original bridge and metrics.
`);
