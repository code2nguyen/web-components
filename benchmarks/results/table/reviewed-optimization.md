# Reviewed table benchmark reference

Measured from clean commit `69f516b73`, with the same M4 Pro, Chromium 153, scenarios, three repetitions and one warmup as the earlier runs. These are the current results for the reviewed implementation and AG Grid Community 37.0.0.

The implementation review retained shared CSS subgrid to preserve authored row and header styling. Cached pixel widths are checked with header resize observations, and scaled scrolling, window retention, compiled filter predicates and indexed column state remain optimized. The review also corrected programmatic scrolling after uniform height changes and separated end-of-step DOM inspection from CPU and rendering-trace metrics (measurement protocol 2). The [previous prototype comparison](scaled-scroll-optimization.md) and [original comparison](optimization.md) remain available. Historical renderer and CPU results have a different measurement boundary, so use the reviewed C2N and AG Grid samples for direct comparison. The interaction latency protocol is unchanged.

## Interaction latency (p95 ms)

| Operation                | C2N 1× | AG Grid 1× | C2N 4× | AG Grid 4× |
| ------------------------ | -----: | ---------: | -----: | ---------: |
| 250k rows filter         |   32.3 |       32.3 |   32.7 |       93.5 |
| 250k rows sort           |   48.9 |      198.4 |  166.2 |      815.8 |
| 250k rows vertical wheel |   63.2 |       80.8 |   82.1 |       97.7 |
| Wide filter              |   32.8 |       32.5 |   32.8 |       32.8 |
| Wide show column         |   32.7 |       31.3 |   33.0 |       30.5 |
| Wide add column          |   32.7 |       32.4 |   32.8 |       32.9 |
| Wide resize              |   32.7 |       30.6 |   32.8 |       31.8 |
| Wide horizontal wheel    |   49.2 |       82.5 |   49.4 |       82.9 |

At 4× slowdown, C2N filters the 250,000-row workload at 32.7 ms p95, compared with 93.5 ms for AG Grid. Wide filtering and showing a column stay close to 33 ms. Wide filtering records one late action out of 36, and showing a column records zero out of 18.

## Continuous scrolling

Accumulated renderer task time during the scroll operation (ms). The frame-pacing loop covers 3,600 pixels in 1.8 seconds; operation timing also includes calibration and returning to the starting window.

| Workload                 | C2N 1× | AG Grid 1× | C2N 4× | AG Grid 4× |
| ------------------------ | -----: | ---------: | -----: | ---------: |
| 250k rows vertical       |  248.8 |      234.9 |  508.2 |      224.1 |
| Wide vertical            |  259.8 |      306.8 |  393.1 |      341.6 |
| Wide horizontal          |  220.7 |      275.5 |  343.4 |      441.7 |
| Measured-height vertical |  218.4 |      196.3 |  217.7 |      186.7 |

C2N uses less renderer task time for horizontal wide-table scrolling at both CPU rates. At 250,000 rows, normal-CPU vertical scrolling is within 6% of AG Grid and the 4× profile continues to favor AG Grid. Both grids have a median 60 callbacks per second and 0% late callbacks during the 250k scroll.

## Mount, memory and production bundle (normal CPU)

| Measurement                                  |   C2N | AG Grid |
| -------------------------------------------- | ----: | ------: |
| 250,000 rows mount (ms)                      |  14.4 |    66.0 |
| 250,000 rows heap (MiB)                      |  32.5 |    78.5 |
| Wide table mount (ms)                        |  25.5 |    35.3 |
| Wide table heap (MiB)                        |  18.8 |    22.6 |
| Measured height mount (ms)                   |  17.7 |    56.9 |
| Measured height heap (MiB)                   |   3.4 |     7.2 |
| Initial production bundle (gzip KiB)         |  89.0 |   276.9 |
| Total reachable production bundle (gzip KiB) | 118.9 |   276.9 |

For full samples including browser CPU, layout, memory, paint, raster and DOM measurements, use the four reviewed reports in the [reference index](README.md).
