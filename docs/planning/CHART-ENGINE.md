# A light chart engine of our own

Plan and first version, 2026-12-29. `packages/components/chart` draws its 25 charts with uPlot (line, area, bar, sparkline, histogram, depth) and ECharts (the other 19). This document describes a third engine, built into the package, for the charts that need to be light and fast more than they need every feature.

**The decision.** The first plan was to replace both libraries. It is now: `native` is the light engine an application picks for a chart or a page, and uPlot and ECharts stay the default. Its case is strongest against ECharts, which it beats on size and speed; against uPlot it only wins on size.

```html
<c2-pie-chart engine="native" label-field="name"></c2-pie-chart>
```

```js
import { setChartEngine } from '@c2n/components/chart/chart-engine'

setChartEngine('native') // the whole page, before its first chart starts; a chart's own `engine` wins
```

**Where it stands.** It draws all 25 charts and is experimental: off unless asked for. The chart suite passes on it in Chromium, Firefox and WebKit, and `chart-engine-tests.yml` runs it on every pull request that touches the charts.

## What it promises

It gives up features to stay small and quick. A change that breaks one of these is a reason not to make it.

| Promise                                                                                                                             | Held by                                             |
| ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| A page with one chart downloads at most 20 kB of engine (9 kB for the line, area and bar family), the map and its projections aside | `test/native-size.test.ts`                          |
| The first picture is the finished chart: no animation, whatever `animation` says                                                    | `test/chart-engine.spec.ts`                         |
| Hover, click, tooltip, legend, zoom, annotations and the hidden table work as on the other engines                                  | The chart suite, run with `C2N_CHART_ENGINE=native` |
| No chart library is downloaded                                                                                                      | `test/chart-engine.spec.ts`                         |

Not promised: animation of any kind, the ECharts or uPlot instance, or an ECharts feature that our elements do not use.

| Choose `native` for                                   | Keep the default for                             |
| ----------------------------------------------------- | ------------------------------------------------ |
| Charts that do not animate, in reports and dashboards | Charts that should animate in                    |
| Pages with many small charts                          | A sunburst whose zoom is animated                |
| Mobile and public pages, where the download counts    | An application that reaches the ECharts instance |

A page saves most when all of its charts are native: one ECharts chart brings its 150 to 205 kB back, a map 231 kB with its outlines.

## Design

The elements already talk to an engine through one interface, `ChartAdapter` (`src/chart-adapter.ts`), so the engine changes without touching them. It has two halves, in `src/engines/native/`, on Canvas 2D or SVG and with no drawing library under them:

| Half          | Draws                                        | Files                                                             | How                                                                                                          |
| ------------- | -------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| **Cartesian** | line, area, bar, sparkline, histogram, depth | `cartesian.ts`, `paths.ts`                                        | One path per series over typed columns, built for tens of thousands of points and for data that keeps coming |
| **Scene**     | everything else                              | `graph.ts`, `scene.ts`, `text.ts`, `grid.ts`, one file per layout | A layout is a function from data to a flat list of marks; the scene paints them and hit-tests them           |
| Shared        |                                              | `scale.ts`                                                        | Ranges, steps and ticks: pure functions                                                                      |

Decisions:

- **A chart settles its engine once**, when it starts (`drawsWith` in `chart-base.ts`), from its `engine` attribute, then from `setChartEngine()`. Both engines can be on one page, so nothing at module level may assume one of them.
- **It reads the options the elements already write**: the subset of the uPlot and ECharts formats our charts use, and nothing else. One test suite judges every engine.
- **A layout holds no state and never touches the DOM.** Data in, marks out.
- **Each layout is a separate module**, loaded when a chart needs it.
- **It repaints the whole canvas.** ECharts does too as we configure it (`useDirtyRect: false`). From 1,000 marks up a hover is painted on a layer of its own, unless it also fades the rest or something is drawn over it.
- **No dependency.** Map projections (`d3-geo`, `topojson-client`) and the Venn layout (`@upsetjs/venn.js`) belong to those charts, not to the engine.

## Comparison

Reproduce with `node packages/components/chart/scripts/compare-engines.mjs`. It makes a production build of a page per chart. Measured in headless Chromium in a 4-core container, uPlot 1.6.32 and ECharts 6.1.0. Compare columns, not machines.

### Download

JavaScript a page with one chart requests, gzipped, Lit and the element included.

| Chart                                               | Page before the loader fix | Page today | Page, native | Engine today | Engine, native |
| --------------------------------------------------- | -------------------------: | ---------: | -----------: | -----------: | -------------: |
| line                                                |                      50 kB |      51 kB |        36 kB |        22 kB |           7 kB |
| pie                                                 |                     310 kB |     193 kB |        47 kB |       164 kB |          17 kB |
| scatter                                             |                     313 kB |     237 kB |        49 kB |       205 kB |          17 kB |
| treemap                                             |                     314 kB |     186 kB |        50 kB |       152 kB |          17 kB |
| sankey                                              |                     314 kB |     185 kB |        52 kB |       152 kB |          18 kB |
| chord                                               |                     313 kB |     184 kB |        49 kB |       152 kB |          17 kB |
| heatmap                                             |                     326 kB |     250 kB |        61 kB |       205 kB |          15 kB |
| map (its engine columns include the world outlines) |                     371 kB |     282 kB |       111 kB |       231 kB |          60 kB |

The loader fix is a change to the ECharts path this comparison led to: each chart used to ship the whole of ECharts.

### Speed

Main-thread milliseconds, median, animation off. Lower is better; read differences under about 15% as equal.

| Chart, rows         | Create, old → native | New data, old → native | Pointer move, old → native |
| ------------------- | -------------------: | ---------------------: | -------------------------: |
| line, 1,000         |              19 → 17 |              2.0 → 2.2 |                  3.1 → 3.1 |
| line, 50,000        |              78 → 72 |              3.8 → 3.5 |                  2.9 → 2.9 |
| bar, 200            |              15 → 16 |              1.9 → 2.0 |                  2.6 → 2.7 |
| pie, 8              |               11 → 8 |              3.0 → 1.8 |                  2.0 → 1.6 |
| scatter, 1,000      |              23 → 19 |               26 → 6.2 |                  2.3 → 2.0 |
| scatter, 20,000 × 2 |            176 → 122 |                88 → 82 |                  4.1 → 3.9 |
| candlestick, 500    |              32 → 23 |              9.8 → 8.1 |                  5.1 → 5.2 |
| heatmap, 1,500      |             112 → 76 |                36 → 26 |                 11.9 → 4.5 |
| treemap, 300        |              95 → 29 |               22 → 8.4 |                  3.4 → 2.9 |
| sankey, 80 links    |              29 → 20 |              6.9 → 4.7 |                  7.6 → 6.8 |
| chord, 80 links     |              24 → 17 |              5.5 → 3.9 |                  6.2 → 4.9 |
| map, world          |              37 → 25 |             13.5 → 6.9 |                  2.3 → 3.0 |

Against uPlot it is a draw: uPlot is already about as fast as a canvas allows, so `native` only wins on weight there. Against ECharts, creating a chart takes 17 to 70% less time and new data 7 to 76% less. The dense scatter gains little on new data because most of its time is the canvas filling 40,000 circles. A pointer move over the map is slightly slower: the whole map is painted again.

These were measured before the entrance animation was removed, with animation off, so that change does not affect them. Not measured: a phone, a slowed-down processor, a 2x screen, or a page with many charts.

### Behaviour

The chart suite, in Chromium, with every chart on one engine:

| Engine    | Passed     |
| --------- | ---------- |
| `default` | 657 of 657 |
| `native`  | 657 of 657 |

The gauge layout that arrived from `develop` in the meantime failed 8 tests on `native` until the engine learned three more options. The first run in CI, with other fonts and browsers, found two bugs that Chromium with one font had hidden: texts were measured in `sans-serif` and written in the font of the page, and a chart said it was ready a frame before it was drawn. That is what each change to a chart costs: a run on both engines, and sometimes a fix in ours.

Side-by-side screenshots of every kind of chart match closely. Canvas text uses the font the page gives the chart, where ECharts falls back to `sans-serif`, and an axis label may wrap a word earlier because of it. Glows and shadows are approximated.

## Plan

| Phase                                  | What                                                                                                                                                                                                                                                                             | Done when                                  |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| **1. First version** (done)            | Both halves, reading the options the charts already write                                                                                                                                                                                                                        | The suite passes on it                     |
| **2. A light engine to choose** (done) | `engine` per chart, no animation, a size limit a test holds                                                                                                                                                                                                                      | A page can mix engines                     |
| **3. Fit to recommend**                | Done: Firefox and WebKit, a native run of the chart suite in CI, a gallery card and the docs page. Left: dark theme, forced colours and print looked at; measured on a slowed-down processor, a 2x screen and a page of 20 charts; a repaint of only the hovered region of a map | "Experimental" goes from the documentation |
| **4. Optional**                        | Charts hand marks to the scene themselves, without the option formats; static charts drawn to SVG on the server, which needs a way to measure text there                                                                                                                         | Only if a need shows up                    |

Replacing ECharts is no longer a goal, and neither is replacing uPlot. uPlot draws as fast, is mature, runs in our suite on every browser and is maintained by others; 14 kB does not pay for owning that. It is worth another look once `native` has been used in real applications and in Firefox and Safari: it would leave two engines instead of three. Removing the `uplot` peer would be breaking.

**The price.** Two engines to maintain for the 19 ECharts charts: about 4,800 lines of our own beside the adapters. A new chart feature works on both, or its documentation says it needs the default engine.

## Found on the way in the current engines

- `echarts-loader.ts` did not tree-shake, and in most production builds sankey and chord charts drew their labels over each other. Both fixed.
- `points="auto"` on a line series is documented to show points when there is room, and never does: uPlot's own default is overridden. A test pins that, so the built-in engine does the same.
- uPlot draws nothing for a value alone between two gaps, and neither does the built-in engine, for the same reason.
- The "reveal" entrance of the uPlot charts animates an element that does not contain the canvas, so nothing is seen.
- Dates on an ECharts time axis are always in English. The built-in engine writes them in the language of the chart (`locale`, `lang`), as its tooltip does.
