# WaterReach

WaterReach is a static browser planning tool for emergency water access after an earthquake cuts piped supply. A city disaster-planning officer can compare where residents walk, how carrying water slows the return, and whether the taps can serve the resulting demand. Add water points, close a bridge, adjust demand and receive a greedy placement suggestion with before/after metrics and tap sizing. The contribution is bringing access, capacity and an illustrative slower-walker comparison into one inspectable local scenario. **Synthetic sample district – not a real place.** This is an Urban Resilience track entry for the UrbanForge hackathon.

## Try it

Live: https://vpgkotaro-jpg.github.io/waterreach/ (no login, no install; synthetic sample district)

Serve this directory with any static server. For example, from this app root:

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000/`. A static host can serve the folder at any subpath: all asset URLs are relative. There is no build step, dependency installation, account, external font, CDN, API request, analytics or backend. Use an HTTP static server rather than double-clicking the HTML file: browsers restrict ES modules under `file:` URLs.

After the app's modules have loaded, calculations and editing work offline. The app prefers a same-origin module worker for suggestions and falls back to frame-by-frame computation when offline or if the worker cannot start. Offline **reload** is not promised: there is no service worker or installable cache. Device storage failures do not prevent use; export JSON to keep a copy. No app data is transmitted. Serving assets and initially loading a worker are the only ordinary resource loads.

## How to use in 60 seconds

1. Choose **Reset sample**. Read the access cards and the triangle on the unstable point.
2. Click **P3**, then add taps with **+**, or select a land cell to create a point. The point table reports trips/h and the minimum taps for the wait target.
3. Change daily demand, carry capacity or the round-trip target. Enable **Show slow walker comparison** to see coverage at 60% speed.
4. Choose **Block / unblock cell**, then close cell **(20, 8)** on the northern bridge. Observe changed catchments and coverage; use **Undo** to restore it.
5. Choose **Suggest next point**, or select **1–5** and **Suggest N points**. Read the before/after cards and accept or discard. New taps are sized for the suggested final catchments.
6. **Export plan** downloads JSON; **Import plan** restores it and recalculates results. **Share link** encodes the current accepted plan in the URL hash. **Print summary** prints the map, metrics and point table.

Keyboard: Tab reaches every control, including the map. Arrow keys move its cell cursor; Enter or Space adds/removes a water point (or toggles a closure when that tool is selected). The live cell text includes coordinates, population, elevation, point assignment and time. Table point buttons select points without using the map. Dialogs support Escape. Changes can be undone for up to 50 steps, including imports, reset and accepted suggestions. Pending suggestions are previews and are not exported or shared.

## Model

### District and routes

The fixed seed generates a 40 × 28 grid with 50 m cells, a two-cell-wide river, two bridges, a hill to the east and denser central population. Walkable types are road, open and bridge. The simplified district has no building interiors: open cells represent residential access. River cells and user-closed cells are impassable. Closing a populated cell preserves its residents as cut-off population. Closing a cell holding a point removes the point and displays a notice; Undo restores both.

An eight-neighbour Dijkstra search uses horizontal distance `d` (50 m axial, `50√2` m diagonal) and slope `s = elevation change / d`. Diagonal corner cutting through blocked cells is prohibited.

```text
v(s) = 6 exp(−3.5 |s + 0.05|)                 km/h
step minutes = (d / 1000) / v(s) × 60
loaded return speed = load factor × v(reverse slope)
round trip(cell, point) = shortest outbound + shortest loaded return
assignment(cell) = argmin over points of round trip(cell, point)
```

The path engine supports multiple sources. For round-trip assignment it keeps each source's identity through separate forward and transposed searches, then merges the complete round-trip results. Simply adding two independently merged multi-source minima would sometimes use different water points for the outbound and return legs. Each leg here may use its own least-time route but always uses the same point. Equal round-trip times select the earlier point in the plan. Walking times do not include queue or filling time.

### Water demand and queues

```text
household demand = L/person/day × people/household
trips/household/day = ceil(household demand / carry L)
assigned households = assigned population / household size
λ = assigned households × trips/household/day / open hours     trips/h
service seconds = carry L / flow (L/min) × 60 + handling s
μ = 3600 / service seconds                                   trips/h/tap
a = λ/μ;  ρ = λ/(cμ)
P(wait) = [a^c / (c! (1−ρ))] /
          [Σ(k=0 to c−1) a^k/k! + a^c/(c! (1−ρ))]
Wq = P(wait)/(cμ−λ) × 60                                     min
```

The queue is M/M/c: independent Poisson arrivals, exponential service and `c` identical parallel taps. A numerically stable recurrence computes the Erlang C probability without overflowing factorials. For `λ ≥ cμ`, the app reports **unstable – queue grows without bound**, not a finite waiting time. The tap search finds the smallest positive integer with stable mean wait at or below the target. The probability of waiting is shown in the selected-point editor; the table gives utilisation and mean wait.

Household counts are an aggregate estimate and may be fractional. Each household makes an integer number of trips. Every trip fills the full carry capacity, including a potentially partly needed final trip. One person collects water per household trip. Walking + queueing person-hours/day are `Σ(household trips × (round-trip min + Wq) / 60)`, excluding filling/handling time. They are unbounded if any assigned point is unstable, and a reachable-population subtotal if anyone is cut off. When no one is served, the UI shows **Not served**, not a zero-burden claim.

### KPIs and placement

Coverage is population within the round-trip target divided by **all** population. Population-weighted mean, weighted P90 (the first sorted time reaching 90% cumulative weight), and worst populated cell exclude unreachable cells. Cut-off population is always shown separately. Slow walker coverage uses `round-trip time / 0.6` against the same target and population denominator; it does not change the main plan's queues.

Greedy placement evaluates alternating walkable cells on a checkerboard, using cached shortest-path time arrays. It minimises the population-weighted mean round trip and breaks equal means by maximising population within target; remaining ties use cell order. In a disconnected plan, reducing cut-off population takes precedence, then mean time. This avoids favouring a low mean for a small served island. Reconnecting residents can increase the **reported reachable-only mean** by including newly served remote residents; existing residents' best walking times never increase when a point is added. With the same reachable population, mean time cannot worsen.

For 1–5 additions, selection repeats against the updated walking-time field. New points receive the minimum taps for their **final** catchments. Existing tap counts are preserved. The algorithm does not optimise queues, construction cost or global site combinations, and it is not guaranteed to find the global optimum. A module worker performs the heavy loop; a cooperative animation-frame fallback is available. Editing or cancelling invalidates an in-flight result.

### Defaults

| Parameter | Default | Editable range / notes |
| --- | --- | --- |
| Grid | 40 × 28 cells | Fixed synthetic geometry |
| Cell size | 50 m | Fixed |
| Generator seed | 202612, dimensionless | Fixed in the app |
| Initial water points | 3 points | P1 (7, 9), P2 (14, 23), P3 (34, 20); one-based coordinates |
| Initial / manually added taps | 3 taps/point | Minimum 1; imported/manual limit 100,000 |
| Daily demand | 3 L/person/day | 3–20 L/person/day |
| Carry capacity | 10 L/household trip | 2–30 L/trip |
| Household size | 2.3 people/household | 1–10 people/household |
| Opening time | 12 h/day | 1–24 h/day |
| Flow per tap | 12 L/min | 1–30 L/min |
| Handling time | 30 s/trip | 0–120 s/trip |
| Loaded speed | 0.75× unloaded speed | 0.30–1.00× |
| Round-trip target | 30 min | 5–90 min |
| Mean-wait target | 10 min | 1–30 min |
| Slow walker comparison | Off; 0.6× speed when shown | Illustrative, not a population-specific calibration |
| Suggestion count | 1 point | 1–5 points |
| Candidate sampling | Every second walkable cell | Checkerboard; full grid in tiny-grid tests |

**3 L is a drinking-water minimum commonly used in Japanese preparedness guidance. Replace it with the local plan's figure.** It is not a complete household allowance for cooking, washing and sanitation. Carry capacity, collection arrangements and source capacity should also be replaced with locally justified assumptions before making operational decisions.

## How to check it yourself

Use a current Node version supporting ES modules, `structuredClone`, `btoa`/`atob` and the built-in test runner (Node 20 or later is recommended). No dependencies are needed:

```sh
node --test
node scripts/worked-example.mjs
node scripts/benchmark.mjs
```

`npm test` is an alias for `node --test`. The verified run reports **43 passed, 0 failed, 0 skipped**. Tests cover the hiking function, exact flat-grid routes, wall detours, inaccessible population, source-preserving round trips, known M/M/1 and M/M/2 results, unstable queues, minimal tap sizing, tiny-grid placement, deterministic generation, and URL round-trips. Additional regression checks cover bridge closures, slow walkers, extreme input values and UI controller events through a small DOM adapter (not a real browser).

The complete reproducible example is in [docs/worked-example.md](docs/worked-example.md); its contents are generated directly by `scripts/worked-example.mjs`. Here are values from that run:

| Default sample metric | Actual calculated output |
| --- | ---: |
| Population | 10,161 people |
| Within 30 min round trip | 98.759965% |
| Mean round trip | 13.220154 min |
| P90 round trip | 21.682709 min |
| Slow walker coverage | 78.840665% |
| Unstable points | 1 point |

For a hand check, P1 serves 2,338 people with 3 taps. Each household needs `ceil(3 × 2.3 / 10) = 1` trip/day, so `λ = 2338 / 2.3 / 12 = 84.710145` trips/h. Filling and handling take `10 / 12 × 60 + 30 = 80` s, giving `μ = 45` trips/h/tap. Erlang C gives `ρ = 0.627483`, `P(wait) = 0.390705` and `Wq = 0.466143` min (UI: **0.5 min**). At two taps the mean wait is **10.352558 min**, so three is the smallest tap count meeting the 10 min target.

P3 receives **191.195652 trips/h** against **135 trips/h** capacity and is unstable. Suggest next point chooses P4 at **(26, 12)** with **3 taps**, reducing the calculated mean from **13.220154 to 10.021217 min** and leaving **0 unstable points**. These are model outputs, not measured improvements. Closing bridge cell **(20, 8)** in the default plan changes the mean to **13.290991 min** and coverage to **98.090739%**.

For a visual check: try a narrow 380 px viewport, keyboard-only point editing, every layer, 20 successive changes followed by Undo, zero points, imported invalid JSON, offline operation after load, a hosted subpath, and print preview. The print stylesheet targets a one-page A4 summary for the sample-sized plan; unusually large imported point tables can span extra pages. See [docs/verification.md](docs/verification.md) for the actual automated results and any environment limitations.

## Structure

```text
index.html                 Accessible static interface and model explanation
styles.css                 Responsive screen and print styles
js/app.js                  Controls, persistence, undo, import/export and suggestions
js/map.js                  Canvas layers, markers and cursor
js/planner-worker.js       Background suggestion handler
js/model/                 Pure terrain, path, queue, analysis, state and greedy modules
tests/                    Dependency-free Node tests
scripts/                  Reproducible example and benchmark
docs/                     Worked example and verification record
LICENSE                   MIT
```

Plan JSON includes version, parameters, points, closures, fixed seed, KPIs and point results. Infinity becomes the explicit string `unbounded or unreachable`; import ignores stored outputs and recalculates them. Hash encoding uses URL-safe base64 of compact positional arrays, not encryption. Import and hash decoding validate numeric limits, cell indices, unique point IDs and placements before changing state. No personal information belongs in plans.

## Limits and what is not claimed

- Synthetic terrain and population; no real district, infrastructure inventory or demand survey.
- Straight grid movement with no surveyed streets, building entrances, debris depth or traffic.
- Everyone chooses the nearest point by round-trip time; no queue-aware redistribution, capacity limits on routes, household timing or behavioural response.
- Steady-state queues with no morning peak, schedule interruptions, finite opening-time transients or source depletion. Finite daily hours scale the average arrival rate; they do not simulate a queue forming and clearing during the day.
- No elderly/disabled-specific speeds yet. The slow walker multiplier illustrates sensitivity, not any group's measured speed or experience.
- Constant flow, full containers each trip and one collector per household trip. Demand, carrying ability and handling variability need local assessment.
- No water safety, storage, energy, replenishment, construction feasibility or operating costs. Lower calculated walking burden is not an assessed environmental saving.
- Greedy, subsampled placement; not a global optimum, guaranteed emergency plan or substitute for field judgment.
- Not validated against a real event. No real users, pilots, measured impact or measured results are claimed. Benchmark timings refer only to code execution on the development machine.

Built during the UrbanForge submission period (December 2026)

AI use: This project was written with AI coding assistants (OpenAI Codex and Anthropic Claude Code) under the author's direction; all formulas are standard and cited, and the tests check them against hand-computed values.

## References

- Tobler W. (1993). *Three presentations on geographical analysis and modeling*. Hiking function.
- Gross & Harris. *Fundamentals of Queueing Theory*. Standard M/M/c queue and Erlang C waiting-time formula.

MIT licensed. Copyright 2026 WaterReach contributors.
