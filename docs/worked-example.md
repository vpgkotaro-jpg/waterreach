# Reproducible worked example

These are calculated outputs from the actual model, not measured outcomes.
Synthetic sample district – not a real place.

Reproduce from the app root with `node scripts/worked-example.mjs`.
In the UI, choose Reset sample. The UI rounds most values to one decimal place.
Coordinates below are one-based (column, row).

## Default sample

| Metric | Model output |
| --- | ---: |
| Population | 10161 people |
| Within 30 min round trip | 98.759965% |
| Population-weighted mean round trip | 13.220154 min |
| Population-weighted 90th percentile | 21.682709 min |
| Worst reachable populated cell | (25, 1), 33.110730 min |
| Cut off | 0 people |
| Slow walker coverage (0.6× speed) | 78.840665% |
| Walking only | 973.405714 person-hours/day |
| Walking + queueing | unbounded / unreachable person-hours/day |
| Unstable points | 1 points |

## Hand-check P1

P1 has 2338 assigned people and 3 taps.

1. Household demand = 3 L/person/day × 2.3 people/household = 6.9 L/household/day.
2. Trips = ceil(6.9 / 10) = 1 trip/household/day.
3. Assigned households = 2338 / 2.3 = 1016.521739 households.
4. Arrival rate λ = 2338 / 2.3 / 12 = 84.710145 trips/h.
5. Service time = 10 L / (12 L/min) × 60 + 30 s = 80.000000 s/trip.
6. Per-tap service rate μ = 3,600 / 80 = 45.000000 trips/h/tap.
7. Offered load a = λ/μ = 1.882448; utilisation ρ = a/3 = 0.627483.
8. Erlang C denominator = 1 + a + a²/2 + a³/[6(1−ρ)]. The numerator is a³/[6(1−ρ)]. Their ratio is P(wait) = 0.390705.
9. Wq = P(wait) / (3 × 45 − λ) × 60 = 0.466143 min. The UI shows 0.5 min.
10. With 2 taps, Wq = 10.352558 min, above the 10 min target; the smallest acceptable count is 3 taps.

P3 has 5277 assigned people: λ = 191.195652 trips/h, but 3 × 45 = 135 trips/h capacity. It is unstable. The app reports no finite mean wait or total daily queueing time. Its minimum recommendation is 5 taps.

## Hand-check one flat step

At zero slope, speed is 6 × exp(−3.5 × 0.05) = 5.036742 km/h.
A 50 m flat step takes 0.05 / v × 60 = 0.595623 min outbound.
Returning at 0.75× speed takes 0.794164 min.
The round trip is 1.389787 min.
This exact flat-grid case is tested; the synthetic terrain itself is not flat.

## Suggest next point

Choose Suggest next point. P4 is placed at (26, 12), cell index 465, with 3 taps.

| Metric | Before | After |
| --- | ---: | ---: |
| Mean round trip | 13.220154 min | 10.021217 min |
| Within 30 min | 98.759965% | 99.980317% |
| Slow walker coverage | 78.840665% | 95.020175% |
| Walking + queueing | unbounded | 940.098095 person-hours/day |
| Unstable points | 1 | 0 |

## Close a bridge

Reset sample. Choose Block / unblock cell and close cell (20, 8), index 299, the west half of the northern crossing. The diagonal corner rule prevents bypassing the closure.

Mean round trip becomes 13.290991 min; coverage becomes 98.090739%; P90 becomes 21.682709 min. 0 people are cut off because the southern crossing remains open. The number of cells whose catchment changes is 33 (including the closed cell).

Use Undo to restore the original bridge and metrics.

