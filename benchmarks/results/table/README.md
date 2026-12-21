# Table reference results

| Date       | Environment                                                             | C2N    | AG Grid          | Reports                                                                                                                                             |
| ---------- | ----------------------------------------------------------------------- | ------ | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-20 | Apple M4 Pro, Chromium 153                                              | 1.0.42 | Community 37.0.0 | [Markdown](2026-12-20-m4-pro/report.md) · [Raw JSON](2026-12-20-m4-pro/report.json)                                                                 |
| 2026-12-20 | Apple M4 Pro, Chromium 153, rendering, normal CPU                       | 1.0.42 | Community 37.0.0 | [Markdown](2026-12-20-m4-pro-rendering/report.md) · [Raw JSON](2026-12-20-m4-pro-rendering/report.json)                                             |
| 2026-12-20 | Apple M4 Pro, Chromium 153, rendering, 4× CPU slowdown                  | 1.0.42 | Community 37.0.0 | [Markdown](2026-12-20-m4-pro-rendering-cpu4/report.md) · [Raw JSON](2026-12-20-m4-pro-rendering-cpu4/report.json)                                   |
| 2026-12-20 | Apple M4 Pro, Chromium 153, interactions, normal CPU                    | 1.0.42 | Community 37.0.0 | [Markdown](2026-12-20-m4-pro-interactions/report.md) · [Raw JSON](2026-12-20-m4-pro-interactions/report.json)                                       |
| 2026-12-20 | Apple M4 Pro, Chromium 153, interactions, 4× CPU slowdown               | 1.0.42 | Community 37.0.0 | [Markdown](2026-12-20-m4-pro-interactions-cpu4/report.md) · [Raw JSON](2026-12-20-m4-pro-interactions-cpu4/report.json)                             |
| 2026-12-20 | Apple M4 Pro, Chromium 153, optimized rendering, normal CPU             | 1.0.42 | Community 37.0.0 | [Markdown](2026-12-20-m4-pro-optimized-rendering/report.md) · [Raw JSON](2026-12-20-m4-pro-optimized-rendering/report.json)                         |
| 2026-12-20 | Apple M4 Pro, Chromium 153, optimized rendering, 4× CPU slowdown        | 1.0.42 | Community 37.0.0 | [Markdown](2026-12-20-m4-pro-optimized-rendering-cpu4/report.md) · [Raw JSON](2026-12-20-m4-pro-optimized-rendering-cpu4/report.json)               |
| 2026-12-20 | Apple M4 Pro, Chromium 153, optimized interactions, normal CPU          | 1.0.42 | Community 37.0.0 | [Markdown](2026-12-20-m4-pro-optimized-interactions/report.md) · [Raw JSON](2026-12-20-m4-pro-optimized-interactions/report.json)                   |
| 2026-12-20 | Apple M4 Pro, Chromium 153, optimized interactions, 4× CPU slowdown     | 1.0.42 | Community 37.0.0 | [Markdown](2026-12-20-m4-pro-optimized-interactions-cpu4/report.md) · [Raw JSON](2026-12-20-m4-pro-optimized-interactions-cpu4/report.json)         |
| 2026-12-20 | Apple M4 Pro, Chromium 153, scaled-scroll rendering, normal CPU         | 1.0.42 | Community 37.0.0 | [Markdown](2026-12-20-m4-pro-scaled-scroll-rendering/report.md) · [Raw JSON](2026-12-20-m4-pro-scaled-scroll-rendering/report.json)                 |
| 2026-12-20 | Apple M4 Pro, Chromium 153, scaled-scroll rendering, 4× CPU slowdown    | 1.0.42 | Community 37.0.0 | [Markdown](2026-12-20-m4-pro-scaled-scroll-rendering-cpu4/report.md) · [Raw JSON](2026-12-20-m4-pro-scaled-scroll-rendering-cpu4/report.json)       |
| 2026-12-20 | Apple M4 Pro, Chromium 153, scaled-scroll interactions, normal CPU      | 1.0.42 | Community 37.0.0 | [Markdown](2026-12-20-m4-pro-scaled-scroll-interactions/report.md) · [Raw JSON](2026-12-20-m4-pro-scaled-scroll-interactions/report.json)           |
| 2026-12-20 | Apple M4 Pro, Chromium 153, scaled-scroll interactions, 4× CPU slowdown | 1.0.42 | Community 37.0.0 | [Markdown](2026-12-20-m4-pro-scaled-scroll-interactions-cpu4/report.md) · [Raw JSON](2026-12-20-m4-pro-scaled-scroll-interactions-cpu4/report.json) |
| 2026-12-20 | Apple M4 Pro, Chromium 153, reviewed rendering, normal CPU              | 1.0.42 | Community 37.0.0 | [Markdown](2026-12-20-m4-pro-reviewed-rendering/report.md) · [Raw JSON](2026-12-20-m4-pro-reviewed-rendering/report.json)                           |
| 2026-12-20 | Apple M4 Pro, Chromium 153, reviewed rendering, 4× CPU slowdown         | 1.0.42 | Community 37.0.0 | [Markdown](2026-12-20-m4-pro-reviewed-rendering-cpu4/report.md) · [Raw JSON](2026-12-20-m4-pro-reviewed-rendering-cpu4/report.json)                 |
| 2026-12-20 | Apple M4 Pro, Chromium 153, reviewed interactions, normal CPU           | 1.0.42 | Community 37.0.0 | [Markdown](2026-12-20-m4-pro-reviewed-interactions/report.md) · [Raw JSON](2026-12-20-m4-pro-reviewed-interactions/report.json)                     |
| 2026-12-20 | Apple M4 Pro, Chromium 153, reviewed interactions, 4× CPU slowdown      | 1.0.42 | Community 37.0.0 | [Markdown](2026-12-20-m4-pro-reviewed-interactions-cpu4/report.md) · [Raw JSON](2026-12-20-m4-pro-reviewed-interactions-cpu4/report.json)           |

## Reviewed reference

The [reviewed comparison](reviewed-optimization.md) records the current implementation from a clean commit, following the compatibility fixes and measurement-protocol correction. The interactive benchmark app uses these reports for the normal and 4× CPU profiles. Historical CPU and trace metrics include end-of-step DOM inspection; the reviewed reports use measurement protocol 2, which collects inspection statistics after the measurements.

## Scaled-scroll prototype reference

The [scaled scrolling, filtering and column visibility comparison](scaled-scroll-optimization.md) measures the additional improvements to the 250,000-row workload, filter predicates and column visibility against the previous optimized reference.

## Previous optimized reference

The [first before-and-after comparison](optimization.md) records the table's column changes and scrolling optimizations against the original reference. It includes the interaction p95, continuous renderer task and layout time, browser CPU, mount, memory and production bundle measurements.

## First reference

The six-scenario run used three measured repetitions per library with one discarded warmup. At 250,000 records, C2N mounted in 16.9 ms and sorted in 64.6 ms, compared with 66.3 ms and 201.9 ms for AG Grid. A single transaction containing 25 updates took 30.5 ms and 131.8 ms respectively. The mounted JavaScript heaps were 32.7 MiB and 78.5 MiB including the identical input data. Initial production JavaScript and CSS assets compressed to 85.6 KiB and 275.3 KiB. At 10,000 wrapped records, measured-height mounting took 19.3 ms and 57.5 ms.

AG Grid mounted fewer rows and cells in the wide workload (22 logical rows and 264 cells, compared with C2N's 30 rows and 420 cells). Horizontal scroll wall times were similar, while AG Grid used less browser CPU on the four jumps (80.6 ms versus 111.3 ms). These provide concrete comparison points for the next table changes.

See the [benchmark methodology](../../README.md) for what the timing, memory and bundle measurements include. Future runs should retain the same scenario definitions and compare on equivalent hardware.

## Rendering comparison

The rendering extension measures a 3,600-pixel continuous scroll over 1.8 seconds and independent traced jumps. Both grids achieved a median 60 animation callbacks per second and 0% late callbacks in all normal and 4× CPU slowdown scenarios on this machine. Initial rendering at 250,000 records remains faster for C2N (15.1 ms vs 68.5 ms at normal CPU, 64.5 ms vs 222.2 ms with slowdown).

For 250,000 rows, five traced vertical jumps added and removed 151 elements in C2N and 1,206 in AG Grid. For the 80-column workload, vertical jumps added 151 versus 1,742 elements. Horizontal jumps showed a different pattern, with 1,710 versus 1,196 additions. In that wide case C2N spent 61.7 ms in layout during continuous horizontal scrolling, compared with 43.5 ms for AG Grid. With 4× slowdown those figures were 160.3 ms and 64.1 ms. The normal-speed traced horizontal jumps also recorded 9.9 ms and 6.4 ms of paint, respectively. Total renderer task time during continuous horizontal scrolling was 414.8 ms versus 279.1 ms at normal CPU and 1,078.4 ms versus 406.5 ms with slowdown. These numbers identify horizontal window replacement, layout and painting as areas to investigate in future C2N performance work.

## Interaction smoothness

The interaction suite recorded 2,736 measured trusted wheel, sort-header click and application keyboard-command interactions across the two CPU profiles. Each operation has 36 measured interactions per grid and scenario. In the 250,000-row workload, C2N's sort p95 was 48.3 ms versus 198.4 ms for AG Grid at normal CPU, and 166.0 ms versus 946.9 ms at 4× slowdown. The slower profile recorded long tasks on 66.7% and 100% of sort actions, respectively. Filtering at 250,000 rows under the slower profile took 49.3 ms versus 82.3 ms at p95.

For the wide 10,000-row workload under 4× slowdown, C2N handled horizontal wheel events in 49.6 ms at p95 compared with 81.0 ms for AG Grid. Column changes favored AG Grid in that profile: hide/show p95 was 48.4 ms versus 30.6 ms, removing/adding definitions was 46.8 ms versus 32.7 ms, and resize was 48.5 ms versus 30.7 ms (C2N versus AG Grid). At normal CPU all three column-change p95 measurements were close to 32 ms. These measurements concern application-controlled filter and column commands and real grid-header sorting. See the individual action and Event Timing tables in the full reports for more detail.

Separating the column actions identifies the difference: at 4× slowdown, removing a wide-table column took 32.9 ms versus 32.7 ms at p95, and hiding took 32.9 ms versus 31.5 ms. Showing took 49.2 ms versus 30.1 ms, and adding took 48.8 ms versus 32.8 ms. Both show and add caused late frames in 11.1% of C2N actions and 0% of AG Grid actions. Those are the specific column interactions with the largest measured responsiveness gap.
