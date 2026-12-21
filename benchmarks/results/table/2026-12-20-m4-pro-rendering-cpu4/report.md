# table benchmark

Run at 2026-12-20T16:53:49.883Z · commit `f5b471d70ac36f29524421d5a1199b646a8d379a` (working tree has changes)

Status: complete

darwin 25.6.0 arm64, Apple M4 Pro, 14 logical CPUs, 49152.0 MiB RAM. Chromium 153.0.8010.12, Node v24.24.0.

3 measured samples per implementation and scenario, 1 discarded warmups, 1080 × 600 viewport, CPU slowdown 4×. Values are medians. Raw samples, min/max and p95 are in the JSON report.

## Production bundle size (KiB)

| Implementation           | Initial JS raw | Initial CSS raw | Initial JS gzip | Initial CSS gzip | Initial JS+CSS gzip | Initial JS+CSS Brotli | All reachable JS+CSS gzip |
| ------------------------ | -------------: | --------------: | --------------: | ---------------: | ------------------: | --------------------: | ------------------------: |
| C2N Table 1.0.42         |          197.9 |           345.5 |            58.4 |             28.1 |                86.5 |                  72.4 |                     116.4 |
| AG Grid Community 37.0.0 |          975.9 |             0.2 |           276.1 |              0.2 |               276.2 |                 223.5 |                     276.2 |

Production assets are deduplicated through the Vite manifest. The initial footprint includes runtime dependencies, theme and the same benchmark harness. The total includes reachable lazy chunks. Compression is calculated per file.

## Operation performance (ms)

| Scenario    | Operation                     | C2N wall | AG wall | C2N browser CPU | AG browser CPU | C2N renderer task | AG renderer task |
| ----------- | ----------------------------- | -------: | ------: | --------------: | -------------: | ----------------: | ---------------: |
| flat-250k   | Cold page startup             |     59.2 |    59.1 |               — |              — |                 — |                — |
| flat-250k   | Mount                         |     64.5 |   222.2 |            82.4 |          284.4 |              67.1 |            226.6 |
| flat-250k   | 5 vertical jumps              |    152.3 |   166.3 |           278.8 |          323.6 |             119.3 |            143.1 |
| flat-250k   | Continuous vertical scroll    |   2110.2 |  2096.8 |          2130.7 |         1875.1 |             650.1 |            238.5 |
| flat-250k   | Traced vertical jumps         |    150.7 |   148.9 |           166.5 |          172.2 |              92.3 |            101.2 |
| flat-250k   | Sort                          |    165.0 |   791.0 |           177.3 |          823.6 |             166.2 |            792.3 |
| flat-250k   | Filter                        |    126.8 |   485.7 |           140.8 |          510.1 |             118.4 |            488.0 |
| flat-250k   | 25 individual transactions    |    371.7 | 11148.7 |           402.6 |        11383.1 |             374.9 |          11148.1 |
| flat-250k   | 25 updates in one transaction |     33.0 |   472.3 |            40.9 |          489.8 |              34.1 |            473.2 |
| flat-250k   | Destroy                       |     18.2 |    19.8 |            16.9 |           22.8 |               3.2 |             11.0 |
| wide-10k    | Cold page startup             |     79.3 |    78.4 |               — |              — |                 — |                — |
| wide-10k    | Mount                         |     92.9 |   148.3 |           121.6 |          179.9 |              98.2 |            151.8 |
| wide-10k    | 5 vertical jumps              |    240.5 |   195.1 |           278.9 |          260.2 |             181.0 |            170.6 |
| wide-10k    | Continuous vertical scroll    |   2124.0 |  2111.6 |          2165.0 |         1927.2 |             998.2 |            408.2 |
| wide-10k    | Traced vertical jumps         |    229.9 |   212.9 |           281.9 |          246.4 |             197.4 |            167.4 |
| wide-10k    | 4 horizontal jumps            |    165.5 |   138.4 |           190.3 |          169.3 |             138.8 |            118.1 |
| wide-10k    | Continuous horizontal scroll  |   2097.1 |  2096.0 |          2113.7 |         1928.7 |            1078.4 |            406.5 |
| wide-10k    | Traced horizontal jumps       |    183.3 |   129.7 |           221.2 |          164.8 |             176.6 |            110.4 |
| wide-10k    | Sort                          |     45.8 |    65.5 |            55.0 |           84.3 |              47.3 |             66.5 |
| wide-10k    | Filter                        |     30.2 |    31.9 |            38.5 |           44.8 |              28.2 |             33.0 |
| wide-10k    | 25 individual transactions    |     50.8 |   418.0 |            61.9 |          472.2 |              52.8 |            419.2 |
| wide-10k    | 25 updates in one transaction |     33.5 |    48.0 |            44.3 |           60.2 |              35.8 |             50.4 |
| wide-10k    | Destroy                       |     26.3 |    18.0 |            23.8 |           20.7 |               3.9 |             10.8 |
| wrapped-10k | Cold page startup             |     76.7 |    79.3 |               — |              — |                 — |                — |
| wrapped-10k | Mount                         |     55.2 |   158.3 |            69.5 |          195.7 |              57.8 |            155.5 |
| wrapped-10k | 5 vertical jumps              |    162.2 |   186.2 |           196.4 |          255.0 |             104.0 |            150.8 |
| wrapped-10k | Continuous vertical scroll    |   2113.2 |  2113.6 |          1871.1 |         1858.2 |             254.7 |            176.3 |
| wrapped-10k | Traced vertical jumps         |    148.6 |   148.0 |           152.2 |          159.9 |              58.5 |             79.1 |
| wrapped-10k | Sort                          |     32.8 |    48.2 |            51.2 |           63.9 |              30.8 |             49.2 |
| wrapped-10k | Filter                        |     29.1 |    27.0 |            31.6 |           46.4 |              13.8 |             30.9 |
| wrapped-10k | 25 individual transactions    |     31.3 |   340.6 |            38.8 |          387.3 |              29.3 |            341.8 |
| wrapped-10k | 25 updates in one transaction |     18.1 |    31.9 |            26.7 |           51.7 |              19.1 |             33.6 |
| wrapped-10k | Destroy                       |     27.2 |    25.6 |            23.9 |           24.2 |               1.9 |              7.7 |

## Rendering pipeline (ms)

| Scenario    | Operation                    | C2N script | AG script | C2N style | AG style | C2N layout | AG layout |
| ----------- | ---------------------------- | ---------: | --------: | --------: | -------: | ---------: | --------: |
| flat-250k   | Mount                        |        6.2 |       2.6 |       3.5 |     17.7 |       15.3 |      12.6 |
| flat-250k   | 5 vertical jumps             |        1.1 |       2.8 |       8.7 |     13.6 |       22.7 |      10.7 |
| flat-250k   | Continuous vertical scroll   |        3.0 |      56.9 |      22.7 |     22.7 |       96.9 |      29.1 |
| wide-10k    | Mount                        |        4.9 |       1.7 |       6.0 |     20.9 |       20.7 |      13.6 |
| wide-10k    | 5 vertical jumps             |        0.8 |       5.0 |      14.0 |     26.6 |       34.3 |      16.9 |
| wide-10k    | 4 horizontal jumps           |        0.4 |       1.1 |      12.0 |     13.5 |       24.4 |      12.9 |
| wide-10k    | Continuous vertical scroll   |        4.8 |      96.3 |      28.7 |     62.9 |      149.1 |      42.0 |
| wide-10k    | Continuous horizontal scroll |        5.0 |      82.4 |      67.2 |     42.8 |      160.3 |      64.1 |
| wrapped-10k | Mount                        |        7.3 |      15.1 |       2.5 |     17.7 |       13.3 |      15.6 |
| wrapped-10k | 5 vertical jumps             |        2.6 |      28.6 |       7.0 |     16.8 |       22.1 |      19.7 |
| wrapped-10k | Continuous vertical scroll   |       14.3 |      61.8 |       7.9 |     15.9 |       48.3 |      17.4 |

Renderer main-thread durations are Chromium CDP counters. Style and layout are browser work; script includes grid JavaScript and the shared workload driver.

## Continuous scrolling frame pacing

| Scenario    | Axis       | C2N callbacks/s | AG callbacks/s | C2N p95 gap ms | AG p95 gap ms | C2N max gap ms | AG max gap ms | C2N late frames % | AG late frames % |
| ----------- | ---------- | --------------: | -------------: | -------------: | ------------: | -------------: | ------------: | ----------------: | ---------------: |
| flat-250k   | Vertical   |            60.0 |           60.0 |           16.7 |          16.7 |           16.8 |          16.8 |               0.0 |              0.0 |
| wide-10k    | Vertical   |            60.0 |           60.0 |           16.7 |          16.7 |           16.8 |          16.8 |               0.0 |              0.0 |
| wide-10k    | Horizontal |            60.0 |           60.0 |           16.8 |          16.7 |           16.8 |          16.8 |               0.0 |              0.0 |
| wrapped-10k | Vertical   |            60.0 |           60.0 |           16.8 |          16.7 |           16.8 |          16.8 |               0.0 |              0.0 |

Each untraced scroll moves 3,600 CSS pixels over 1.8 seconds. Callback intervals are measured using requestAnimationFrame, with a late gap defined as more than 1.5 times the page’s measured idle cadence. These are frame-pacing observations, not compositor presentation FPS.

## Separate paint and raster traces

| Scenario    | Operation               | C2N paint ms | AG paint ms | C2N paint events | AG paint events | C2N raster ms | AG raster ms | C2N raster events | AG raster events |
| ----------- | ----------------------- | -----------: | ----------: | ---------------: | --------------: | ------------: | -----------: | ----------------: | ---------------: |
| flat-250k   | Traced vertical jumps   |         17.3 |        11.5 |               20 |              36 |          15.1 |         14.0 |               112 |              110 |
| wide-10k    | Traced vertical jumps   |         36.1 |        25.7 |              324 |             303 |          16.8 |         16.2 |               378 |              660 |
| wide-10k    | Traced horizontal jumps |         32.7 |        16.0 |               26 |             123 |          16.2 |         10.8 |               173 |              446 |
| wrapped-10k | Traced vertical jumps   |          8.2 |        10.1 |               12 |              41 |          11.1 |         11.0 |               150 |              120 |

Paint and raster values are sums of complete Chromium trace events in a separate repetition of the jump workloads. Raster tasks may overlap across threads. Tracing adds recording overhead; continuous scrolling is measured without tracing. A dash means no complete event for that stage was recorded.

## DOM changes during traced scroll jumps

| Scenario    | Operation               | C2N elements added | AG elements added | C2N elements removed | AG elements removed |
| ----------- | ----------------------- | -----------------: | ----------------: | -------------------: | ------------------: |
| flat-250k   | Traced vertical jumps   |                151 |              1206 |                  151 |                1206 |
| wide-10k    | Traced vertical jumps   |                151 |              1742 |                  151 |                1742 |
| wide-10k    | Traced horizontal jumps |               1710 |              1196 |                 1710 |                1248 |
| wrapped-10k | Traced vertical jumps   |                 88 |               603 |                   88 |                 603 |

Child-list mutation counts cover direct element additions and removals throughout each rendered grid tree. Moving an existing element contributes to both counts. Descendants of added subtrees and nested shadow-root mutations are excluded.

## Memory and DOM

| Scenario    | Implementation    | Mounted heap MiB | Mounted heap Δ MiB | Mounted RSS MiB | Mounted RSS Δ MiB | After transactions heap Δ MiB | After destroy heap Δ MiB | Logical rows | Physical row nodes | Cells | DOM elements | Actual row height range px |
| ----------- | ----------------- | ---------------: | -----------------: | --------------: | ----------------: | ----------------------------: | -----------------------: | -----------: | -----------------: | ----: | -----------: | -------------------------: |
| flat-250k   | C2N Table         |             32.7 |                1.1 |           343.4 |              30.1 |                           6.7 |                      0.8 |           30 |                 30 |   240 |          572 |                  36.0–36.0 |
| flat-250k   | AG Grid Community |             78.5 |               46.1 |           403.8 |              84.4 |                          47.0 |                      1.8 |           22 |                 22 |   176 |          443 |                  36.0–36.0 |
| wide-10k    | C2N Table         |             19.0 |                1.8 |           336.0 |              41.3 |                           2.6 |                      0.8 |           30 |                 30 |   420 |         1364 |                  36.0–36.0 |
| wide-10k    | AG Grid Community |             22.6 |                4.5 |           345.2 |              44.0 |                           5.8 |                      2.1 |           22 |                 22 |   264 |          707 |                  36.0–36.0 |
| wrapped-10k | C2N Table         |              3.4 |                0.8 |           305.0 |              28.7 |                           1.6 |                      0.8 |           12 |                 12 |    96 |          266 |                 51.0–153.0 |
| wrapped-10k | AG Grid Community |              7.2 |                3.7 |           328.8 |              46.4 |                           4.6 |                      1.9 |            9 |                  9 |    72 |          331 |                 50.0–152.0 |

Memory is measured after forced garbage collection. Deltas use the loaded-library and generated-dataset baseline; absolute snapshots are in JSON. RSS sums browser-process resident memory and may double-count shared pages. CPU uses cumulative browser process times for processes present at both boundaries; renderer task duration is reported separately. Wall time includes two animation frames and successful rendered-state assertions per operation or jump. Results are hardware-dependent diagnostics, not fixed performance gates.
