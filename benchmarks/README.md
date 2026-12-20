# Component benchmarks

This private workspace compares real component builds with alternative implementations. The first suite compares `c2-table` from the published umbrella entry in the current checkout with AG Grid Community 37.0.0, installed only in this workspace. The ordinary `pnpm run bench:table` remains the table's internal regression benchmark.

## Interactive comparison

```sh
pnpm install --frozen-lockfile
pnpm benchmark:dev
```

Open the localhost URL printed by Vite. Choose a table workload and run the side-by-side comparison. Both grids remain interactive after the final transaction, so sorting, filtering, scrolling and rendering can also be inspected manually. The dashboard measures a single preview run; its iframes share the browser process and may have narrower viewports than the automated runner. The recorded reference section displays isolated timing, memory, CPU, frame-pacing, paint, raster, DOM and bundle-size results. Switch between normal CPU and 4× slowdown to examine the slower-CPU reference for the 250,000-row, wide and wrapped workloads. Update `reference.ts` to point to newer reviewed reference reports when needed.

## Reproducible measurements

```sh
pnpm exec playwright install chromium
pnpm benchmark --component table
pnpm benchmark --component table --scenario flat-100k,wrapped-10k --samples 5
pnpm benchmark --component table --scenario flat-1k --samples 1 --warmups 0
pnpm benchmark --component table --scenario wide-10k,wrapped-10k --cpu-rate 4
pnpm benchmark --component table --suite interactions --cpu-rate 4
```

The runner builds the current umbrella and the isolated production pages. Use `--skip-build` only when those outputs already correspond to the code under test. By default it runs one discarded warmup and three measured repetitions per grid per workload. The browser instances are fresh for each run, and the order alternates between grids. The benchmark runs serially to avoid competing measurements.

Results are written to `benchmarks/results/latest/table/report.md` and `report.json`. The JSON contains environment, versions, input size, exact commit and working-tree status, individual samples, medians, p95, min and max. `--output` accepts a path relative to the repository root or an absolute path. Copy a reviewed result to a dated directory under `benchmarks/results/table/` to keep it as a reference.

| Scenario      | Records | Columns | Layout                                          |
| ------------- | ------: | ------: | ----------------------------------------------- |
| `flat-1k`     |   1,000 |       8 | Uniform row window                              |
| `flat-10k`    |  10,000 |       8 | Uniform row window                              |
| `flat-100k`   | 100,000 |       8 | Uniform row window                              |
| `flat-250k`   | 250,000 |       8 | Uniform row window                              |
| `wide-10k`    |  10,000 |      80 | Row and column windows, pinned edges            |
| `wrapped-10k` |  10,000 |       8 | Measured variable row heights with wrapped text |

Each grid receives the same deterministic client-side records, columns, fixed widths, 1,080 × 600 viewport, 36 px nominal row and header heights, six-row overscan/buffer, row IDs, disabled row animations and enabled column sorting. The C2N CSS row-height token allows for its one-pixel row border; AG Grid registers the Community modules used by these operations. The wide case pins first and last columns. For wrapped content C2N uses `virtual="variable"` and AG Grid uses `wrapText` and `autoHeight` on the description column with matching compact line spacing and padding. Both display all eight columns in that case. Actual row heights and mounted row counts are recorded because implementations measure and buffer differently.

## Interaction smoothness suite

Run `pnpm benchmark --component table --suite interactions` to compare response latency and interruptions during actual browser-generated interactions. Its default workloads are the 250,000-row flat grid, the 80-column wide grid and the 10,000-row variable-height grid. Choose other scenarios with `--scenario` and add `--cpu-rate 4` for the slower CPU profile. Reports are saved in `benchmarks/results/latest/table/interactions/` by default.

Each grid performs twelve trusted events per operation type. Wheel events exercise the physical scrolling viewport, mouse clicks cycle the score header through ascending, descending and cleared sort, and the same trusted keyboard commands drive public APIs for filter changes, column visibility, column-definition removal/addition and resizing. The filter and column commands represent an application-controlled toolbar. The suite measures the visible grid response after those commands. The native popup, filter typing debounce and application toolbar rendering can vary and are outside this workload.

Every action validates the resulting visible state (including sorted cell text, filtered count and first visible record, column presence and width). The primary latency metric starts at the trusted event timestamp and ends at the next animation callback after the requested visual state is verified. Reports compare pooled p50, p95 and worst latency, p95 maximum frame gaps, the proportion of interactions with a late callback or a main-thread long task, and observed Chromium Event Timing durations. Event Timing entries below its reporting threshold may be absent, and wheel events use the verified-frame metric. This controlled benchmark is a laboratory responsiveness diagnostic. Field INP is measured from real application usage and devices. See [Event Timing API](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceEventTiming) and [interaction latency breakdown](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/identify-inp-causes).

The dashboard's interaction reference displays the pooled p50, p95 and late-frame percentages for the selected workload and CPU profile.

The automated test measures initial load, data mount, five distant vertical jumps, four horizontal jumps in the wide case, descending numeric sort, numeric filtering to the upper half of the dataset, 25 individual synchronous keyed transactions against the sorted/filtered view, another 25 updates submitted together in one synchronous transaction, and destruction. Both transaction cases use the public API of each grid. The batch comparison represents applications that can group incoming updates, where the grid can sort and filter once for a batch. Asynchronous deferred transaction throughput is a separate workload. Data and update creation happen before the measurement. Per-step assertions verify rendered rows, column presence, displayed counts and updated scores. Browser errors fail a run.

For continuous rendering, each grid scrolls the physical viewport by 3,600 CSS pixels over 1.8 seconds at the same time-driven velocity. Wide tables also scroll horizontally. The runner records individual `requestAnimationFrame` intervals without trace recording, calibrated against twelve idle frames. The continuous-scroll operation's CPU and wall time also include calibration, visible-state verification and returning to the starting window. It repeats the jump workloads separately with a Chromium rendering trace and a child-list observer. `--cpu-rate 4` applies Chromium's renderer CPU slowdown for a stressed profile; the report records the selected slowdown. Compare profiles at the same rate.

### Metrics

- **Wall time** measures from the operation call through settled rendering, including at least two animation frames per jump or operation. The JSON also includes synchronous API call time.
- **CPU** reports cumulative browser process CPU time consumed per operation for processes present at both boundaries. Chromium renderer task, script, layout and style durations are reported separately in the JSON. CPU time can exceed wall time when several processes execute in parallel. Measurement protocol 2 captures the operation metrics and ends the trace before the separate end-of-step DOM inspection. Earlier reports include that inspection in CPU and trace metrics.
- **Memory** records Chromium JavaScript heap and OS process-group RSS (Linux and macOS) after forced GC at baseline, mount, individual transactions, the batch and destroy. The baseline includes the loaded library and generated input data. The report includes absolute footprint and deltas. RSS is approximate and can count shared pages multiple times; JSON also reports sampled pre-GC heap and Chromium DOM counters.
- **DOM** counts logical rows, physical row nodes (including duplicated AG Grid pinned segments), mounted cells and grid elements including open shadow roots. Actual first rendered row height is recorded.
- **Rendering** reports renderer script, style recalculation and layout durations, frame callback rate, p95 and maximum callback gaps, and late-frame percentages relative to idle cadence. Separate jump traces record paint, raster, pre-paint and layerization event counts and durations. Raster timings can overlap across threads. Child-list mutation counts track direct element and text-node additions/removals in the rendered grid tree. Frame cadence describes main-thread callbacks, and compositor presentation is a separate measurement.
- **Size** walks the Vite production manifest from each isolated grid entry, deduplicating static dependencies, CSS and dynamic chunks. Raw, gzip and Brotli sizes are calculated per file. The footprint includes each grid's runtime, theme and the same small benchmark harness. AG Grid packages its theme in JavaScript. The dashboard is excluded from the measurement build.

Timing and memory results depend on hardware, browser version, OS, thermal state and background work. Compare repeated runs on the same machine and use the exact same scenario. This benchmark uses AG Grid's open-source Community edition and public APIs for comparable client-side operations; Enterprise-only features are outside this suite. For implementation reference, see [AG Grid modules](https://www.ag-grid.com/javascript-data-grid/modules/), [row height](https://www.ag-grid.com/javascript-data-grid/row-height/), [DOM virtualization](https://www.ag-grid.com/javascript-data-grid/dom-virtualisation/) and [transaction updates](https://www.ag-grid.com/javascript-data-grid/data-update-transactions/).

Frame timing and renderer diagnostics follow the browser APIs used by the runner. See [requestAnimationFrame](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame), [Chromium rendering and paint event definitions](https://developer.chrome.com/docs/devtools/performance/timeline-reference) and [CPU throttling](https://chromedevtools.github.io/devtools-protocol/tot/Emulation/#method-setCPUThrottlingRate).

## GitHub Actions

Open **Actions → Component benchmark → Run workflow**, select a branch, the `table` component and either `operations` or `interactions`. Optionally enter comma-separated scenario IDs, set the repetition count and choose a CPU slowdown. The workflow writes the Markdown report to the job summary and uploads both reports as a named artifact for 90 days. Results are diagnostic for performance comparisons.

## Adding another component

1. Add a directory under `benchmarks/` (for example `message-list/` or `chart/`) containing its fixtures, isolated HTML pages and implementation adapters.
2. Register its scenario list, implementation entries, operation sequence, memory sampling stages and Markdown formatter in `registry.mjs`. Each page exposes `window.benchmark.prepare(scenarioId)`, `window.benchmark.run(step)` for operation timing and `window.benchmark.inspect()` for separate rendered-state statistics. Assertions belong inside the operation harness.
3. Add its HTML inputs to `vite.config.ts` in the measurement build and any interactive dashboard route. Keep library imports local to the isolated page.
4. Add its pinned competing dependency to this private workspace and its ID to the manual workflow choice. The shared runner collects timings, CPU, memory, bundle sizes, environment metadata, samples and distributions for the new suite.
