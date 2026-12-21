# Table optimization comparison

December 20, 2026 · Apple M4 Pro · Chromium 153 · C2N 1.0.42 (optimized working tree) · AG Grid Community 37.0.0. Each scenario and library has three measured samples and one discarded warmup. The same workloads, inputs, viewport and CPU profiles were used before and after the component changes. Each interaction group has 36 measured actions (18 per individual column action). The [reference index](README.md) links all baseline and optimized reports.

## Changes

- Explicit pixel-width columns now use independent row grids and known track widths, avoiding repeated synchronous header geometry measurements. Flexible and intrinsic tracks retain their CSS subgrid layout.
- Uniform row height is measured initially and tracked by a ResizeObserver. Viewport width is tracked by a ResizeObserver for pixel-width column virtualization.
- Header cells reuse their identity across column changes. Virtual row and column windows retain their mounted items while the viewport is covered by part of the overscan buffer. The full window is recalculated when the buffer is consumed. Height-scaled, structured, detail and measured-height row windows preserve their existing arithmetic.

## Wide table interaction latency

10,000 rows, 80 columns, pinned edges. Values are p95 milliseconds from trusted wheel events, header clicks and application keyboard commands. Lower is better.

| Interaction      | C2N before 1× | C2N optimized 1× | AG Grid 1× | C2N before 4× | C2N optimized 4× | AG Grid 4× |
| ---------------- | ------------: | ---------------: | ---------: | ------------: | ---------------: | ---------: |
| Vertical wheel   |          80.4 |             80.7 |       96.0 |          80.6 |             80.5 |       98.7 |
| Horizontal wheel |          48.1 |             48.8 |       80.0 |          49.6 |             49.6 |       82.8 |
| Hide/show        |          32.2 |             32.8 |       31.2 |          48.4 |             32.6 |       31.8 |
| Show column      |          32.2 |             31.9 |       31.5 |          49.2 |             47.1 |       31.2 |
| Remove/add       |          31.0 |             32.0 |       31.2 |          46.8 |             32.8 |       32.6 |
| Add column       |          31.0 |             31.9 |       31.7 |          48.8 |             33.0 |       32.6 |
| Resize           |          31.1 |             32.3 |       30.2 |          48.5 |             33.0 |       31.5 |
| Sort             |          31.8 |             32.1 |       32.1 |          47.7 |             49.0 |       63.3 |
| Filter           |          31.2 |             32.5 |       31.8 |          32.8 |             47.3 |       32.8 |

At 4× CPU slowdown, the combined hide/show, remove/add and resize groups reduced p95 by 33%, 30% and 32%, respectively. Show alone still had one late action out of 18, down from two. Add and resize recorded no late actions in the optimized run. Show p95 includes the remaining late action because each individual action has 18 samples. At normal CPU all column operations remained within roughly 31–33 ms. The wide-table filter p95 increased from 32.8 to 47.3 ms at 4×, while the separate filter operation median fell from 30.2 to 27.1 ms.

## Continuous scrolling

The timed scroll covers 3,600 pixels in 1.8 seconds. Values are sample medians, in milliseconds accumulated over the scroll. Browser CPU includes other browser processes. Renderer task time and layout time measure work on the renderer main thread. Lower is better.

| Wide-table operation     | C2N before 1× | C2N optimized 1× | AG Grid 1× | C2N before 4× | C2N optimized 4× | AG Grid 4× |
| ------------------------ | ------------: | ---------------: | ---------: | ------------: | ---------------: | ---------: |
| Vertical renderer task   |         401.9 |            231.1 |      313.6 |         998.2 |            350.2 |      395.4 |
| Vertical layout          |          56.7 |             18.5 |       28.6 |         149.1 |             34.3 |       33.9 |
| Vertical browser CPU     |         809.5 |            698.3 |      681.5 |       2,165.0 |          1,953.2 |    1,917.5 |
| Horizontal renderer task |         414.8 |            248.3 |      277.3 |       1,078.4 |            387.6 |      438.5 |
| Horizontal layout        |          61.7 |             29.3 |       43.7 |         160.3 |             50.7 |       68.2 |
| Horizontal browser CPU   |         750.6 |            632.6 |      675.0 |       2,113.7 |          1,905.8 |    1,940.3 |

At normal CPU, wide-table renderer task time fell by 42% vertically and 40% horizontally. At 4× it fell by 65% and 64%, respectively. Both grids achieved a median 60 animation callbacks per second and 0% late callbacks for these continuous wide-table scrolls. C2N now spends less renderer task time than AG Grid on both wide scroll axes at both CPU rates. Traced large horizontal jumps still add 1,710 elements in C2N versus 1,196 in AG Grid at 4×, so large jumps remain a distinct cost.

| Vertical renderer task time, normal CPU (ms) | C2N before | C2N optimized | AG Grid |
| -------------------------------------------- | ---------: | ------------: | ------: |
| flat-1k                                      |      291.5 |         176.9 |   222.3 |
| flat-10k                                     |      299.4 |         192.3 |   222.3 |
| flat-100k                                    |      289.1 |         183.9 |   231.7 |
| flat-250k                                    |      286.1 |         273.2 |   215.2 |
| wide-10k                                     |      401.9 |         231.1 |   313.6 |
| wrapped-10k                                  |      228.2 |         187.0 |   201.5 |

The 250,000-row workload exceeds the browser height cap. The scaled scrollbar still needs to adjust spacers during scrolling, so its vertical renderer task time at 4× remains higher than AG Grid (625.3 vs 257.7 ms). At normal CPU, sort interaction p95 at 250,000 rows remained 48.0 ms vs 197.1 ms for AG Grid. At 4×, C2N sort interaction p95 rose from 166.0 to 213.9 ms (AG Grid 848.6 ms), while its separate sort operation median stayed near 164 ms.

## Mount, memory and production bundle

| Normal CPU metric                            | C2N before | C2N optimized | AG Grid |
| -------------------------------------------- | ---------: | ------------: | ------: |
| 250,000 rows mount (ms)                      |       15.1 |          19.4 |    62.6 |
| 250,000 rows mounted JS heap (MiB)           |       32.7 |          32.7 |    78.5 |
| Wide mount (ms)                              |       23.2 |          27.4 |    36.4 |
| Wide mounted JS heap (MiB)                   |       19.0 |          19.0 |    22.6 |
| Measured height mount (ms)                   |       18.1 |          35.0 |    57.0 |
| Measured height mounted JS heap (MiB)        |        3.4 |           3.4 |     7.2 |
| Initial production bundle (gzip KiB)         |       86.5 |          88.2 |   276.8 |
| Total reachable production bundle (gzip KiB) |      116.4 |         118.1 |   276.8 |

The measured-height normal-CPU mount wall median increased by one animation frame. Its renderer task median stayed at 14.7 ms (14.6 ms before) and the 4× mount median remained near 55 ms. Wide mount also increased modestly, while mounted heap stayed essentially constant. The optimized initial bundle grew by about 1.7 KiB; the report includes its CSS and shared dependencies.

The measurements and their limitations are described in the [benchmark methodology](../../README.md).
