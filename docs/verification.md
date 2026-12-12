# Verification record

Verification date: December 2026. This record describes software checks, not a real-world trial.

## Automated tests

Run from the app root:

```sh
node --test
```

Result on Node v24.18.0: **43 tests passed, 0 failed, 0 skipped**. The built-in runner counts the eight controller subtests and their parent, alongside the 34 model/state tests.

The tests check:

- Hiking speed peak, symmetry, uphill penalty and loaded reverse-slope travel.
- Exact flat axial/diagonal paths, multi-source minima, a wall detour, no corner cutting and unreachable cells.
- Same-point outbound/return assignment, population-weighted statistics and slower-walker coverage.
- Hand-computable M/M/1 and M/M/2 probabilities/waits, unstable queues, smallest acceptable tap count and numerical stability at large capacity.
- Tiny-grid optimal location, non-worsening reachable travel times, final-catchment tap sizing, disconnected areas and cancellation.
- Deterministic terrain, two bridges, closures changing catchments and the extreme valid demand scenario.
- URL round-trip validation, invalid inputs, zero points, blocked residential cells and explicit non-finite JSON values.
- Actual UI controller code through a dependency-free DOM adapter: startup, keyboard point toggling, point removal on closure, 25 Undo steps, empty-plan messaging, offline fallback suggestions and acceptance, invalid/valid import and subpath-safe share links.

The DOM adapter is **not a real browser**. It does not validate layout, canvas appearance, assistive-technology behaviour, print pagination or browser console behaviour.

## Timing

Run:

```sh
node scripts/benchmark.mjs
```

One recorded run on this development environment:

| Request | Pure planner elapsed time |
| --- | ---: |
| Suggest 1 point | 226.37 ms |
| Suggest 5 points | 196.92 ms |

The second request benefits from runtime warm-up. Both execute well below 2 seconds in Node on this machine. These are code benchmarks, not browser/hardware guarantees or measured social outcomes. The browser implementation uses a worker to avoid occupying the main UI thread; offline/unsupported-worker operation uses cooperative animation-frame yielding.

## Other checks completed

- All 18 JavaScript/module files passed `node --check`.
- Regenerating `scripts/worked-example.mjs` exactly matched `docs/worked-example.md`.
- Reviewed the static resources for external requests, runtime dependencies, random sampling, unfinished UI copy and TODO markers. The SVG namespace inside the inline favicon is not a network request.
- All application, test and documentation files are under the requested app root. No Git commands were run and no repository was created.

## Checks not completed in this environment

The environment denied binding a local HTTP server and prevented the installed browser from starting for headless verification. Therefore **real-browser visual inspection, console checks, hosted-subpath loading, accessibility auditing, actual offline browser behaviour and printed-page inspection remain unverified**. The code includes these behaviours, but the automated DOM-adapter checks are not a substitute for them.

Manual browser checks to perform when a local static server is available:

1. Load the app under a nested path and inspect the developer console for errors.
2. Check desktop and 380 px layouts, keyboard focus, all map layers, cursor announcements and both dialogs.
3. Close bridge cell (20, 8); compare the values in `worked-example.md`. Reopen or Undo.
4. Suggest one and five points, accept/discard, cancel a running suggestion and change a parameter while it runs. Confirm no stale result is applied.
5. Turn off networking after load; add/remove points, change assumptions and run a new suggestion.
6. Export, import and reopen a shared URL. Try denied device storage and invalid JSON. Confirm imported KPIs are recalculated.
7. Remove all points and create a fully unstable plan; ensure explicit cut-off and unbounded messages appear.
8. Print the sample plan on A4. The print stylesheet is designed for one page; very large point tables may require more pages.

The live URL is intentionally unset. No site was published.
