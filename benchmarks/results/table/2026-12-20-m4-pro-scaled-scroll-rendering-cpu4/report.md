# table benchmark

Run at 2026-12-20T18:52:10.297Z · commit `f5b471d70ac36f29524421d5a1199b646a8d379a` (working tree has changes)

Status: complete

darwin 25.6.0 arm64, Apple M4 Pro, 14 logical CPUs, 49152.0 MiB RAM. Chromium 153.0.8010.12, Node v24.24.0.

3 measured samples per implementation and scenario, 1 discarded warmups, 1080 × 600 viewport, CPU slowdown 4×. Values are medians. Raw samples, min/max and p95 are in the JSON report.

## Production bundle size (KiB)

| Implementation           | Initial JS raw | Initial CSS raw | Initial JS gzip | Initial CSS gzip | Initial JS+CSS gzip | Initial JS+CSS Brotli | All reachable JS+CSS gzip |
| ------------------------ | -------------: | --------------: | --------------: | ---------------: | ------------------: | --------------------: | ------------------------: |
| C2N Table 1.0.42         |          202.5 |           345.5 |            60.5 |             28.1 |                88.6 |                  74.3 |                     118.5 |
| AG Grid Community 37.0.0 |          976.7 |             0.2 |           276.7 |              0.2 |               276.8 |                 223.9 |                     276.8 |

Production assets are deduplicated through the Vite manifest. The initial footprint includes runtime dependencies, theme and the same benchmark harness. The total includes reachable lazy chunks. Compression is calculated per file.

## Operation performance (ms)

| Scenario    | Operation                     | C2N wall | AG wall | C2N browser CPU | AG browser CPU | C2N renderer task | AG renderer task |
| ----------- | ----------------------------- | -------: | ------: | --------------: | -------------: | ----------------: | ---------------: |
| flat-250k   | Cold page startup             |     79.4 |    80.5 |               — |              — |                 — |                — |
| flat-250k   | Mount                         |     60.1 |   226.8 |            76.3 |          295.9 |              62.4 |            231.7 |
| flat-250k   | 5 vertical jumps              |    148.5 |   166.0 |           269.7 |          317.1 |             116.0 |            139.3 |
| flat-250k   | Continuous vertical scroll    |   2097.3 |  2098.4 |          2061.3 |         1881.4 |             468.1 |            255.4 |
| flat-250k   | Traced vertical jumps         |    148.2 |   147.9 |           164.3 |          171.9 |              90.6 |            100.3 |
| flat-250k   | Sort                          |    160.5 |   826.3 |           174.3 |          859.1 |             161.5 |            827.1 |
| flat-250k   | Filter                        |    104.5 |   475.3 |           110.6 |          498.3 |              93.7 |            476.5 |
| flat-250k   | 25 individual transactions    |    347.4 | 10992.4 |           363.0 |        11225.9 |             347.7 |          10993.4 |
| flat-250k   | 25 updates in one transaction |     31.1 |   495.0 |            39.0 |          517.2 |              32.2 |            498.3 |
| flat-250k   | Destroy                       |      6.0 |    12.2 |             7.8 |           15.7 |               3.3 |             10.3 |
| wide-10k    | Cold page startup             |     77.3 |    81.9 |               — |              — |                 — |                — |
| wide-10k    | Mount                         |     95.0 |   148.4 |           123.1 |          185.2 |              99.8 |            153.4 |
| wide-10k    | 5 vertical jumps              |    239.3 |   196.9 |           276.9 |          261.2 |             170.8 |            171.3 |
| wide-10k    | Continuous vertical scroll    |   2108.2 |  2112.2 |          1952.0 |         1895.9 |             371.7 |            346.6 |
| wide-10k    | Traced vertical jumps         |    165.9 |   211.7 |           207.3 |          243.2 |             165.5 |            162.9 |
| wide-10k    | 4 horizontal jumps            |    135.5 |   140.8 |           169.4 |          171.1 |             123.4 |            118.1 |
| wide-10k    | Continuous horizontal scroll  |   2111.2 |  2096.8 |          1914.1 |         1931.1 |             358.5 |            427.1 |
| wide-10k    | Traced horizontal jumps       |    149.5 |   128.6 |           184.8 |          164.0 |             137.4 |            111.6 |
| wide-10k    | Sort                          |     39.4 |    67.2 |            48.8 |           86.4 |              41.0 |             68.5 |
| wide-10k    | Filter                        |     28.0 |    31.4 |            32.9 |           43.6 |              20.0 |             32.6 |
| wide-10k    | 25 individual transactions    |     50.1 |   416.1 |            74.1 |          473.7 |              52.9 |            418.5 |
| wide-10k    | 25 updates in one transaction |     29.6 |    48.3 |            38.7 |           61.2 |              31.7 |             51.0 |
| wide-10k    | Destroy                       |     24.7 |    22.4 |            22.5 |           24.4 |               3.5 |             10.2 |
| wrapped-10k | Cold page startup             |     79.5 |    80.5 |               — |              — |                 — |                — |
| wrapped-10k | Mount                         |     55.6 |   159.8 |            71.1 |          194.4 |              58.2 |            154.6 |
| wrapped-10k | 5 vertical jumps              |    161.6 |   183.5 |           198.1 |          244.7 |             100.7 |            151.3 |
| wrapped-10k | Continuous vertical scroll    |   2113.3 |  2112.4 |          1842.0 |         1860.8 |             206.1 |            185.8 |
| wrapped-10k | Traced vertical jumps         |    148.0 |   149.5 |           154.4 |          152.4 |              59.4 |             57.4 |
| wrapped-10k | Sort                          |     33.5 |    45.2 |            53.1 |           58.2 |              33.6 |             47.8 |
| wrapped-10k | Filter                        |     29.5 |    24.2 |            31.0 |           44.6 |               9.2 |             31.7 |
| wrapped-10k | 25 individual transactions    |     31.2 |   305.1 |            38.4 |          348.5 |              27.6 |            306.3 |
| wrapped-10k | 25 updates in one transaction |     17.9 |    37.2 |            27.8 |           61.2 |              19.5 |             38.8 |
| wrapped-10k | Destroy                       |      7.5 |    10.5 |             9.6 |           14.1 |               2.7 |              6.8 |

## Rendering pipeline (ms)

| Scenario    | Operation                    | C2N script | AG script | C2N style | AG style | C2N layout | AG layout |
| ----------- | ---------------------------- | ---------: | --------: | --------: | -------: | ---------: | --------: |
| flat-250k   | Mount                        |        6.1 |       2.6 |       3.3 |     18.4 |       14.0 |      12.5 |
| flat-250k   | 5 vertical jumps             |        2.0 |       2.4 |       7.6 |     13.8 |       20.8 |      10.8 |
| flat-250k   | Continuous vertical scroll   |        8.5 |      61.6 |      13.4 |     27.8 |       32.6 |      27.3 |
| wide-10k    | Mount                        |        6.2 |       2.8 |       5.7 |     21.9 |       19.7 |      14.6 |
| wide-10k    | 5 vertical jumps             |        0.4 |       4.7 |      14.8 |     26.1 |       32.5 |      17.2 |
| wide-10k    | 4 horizontal jumps           |        0.2 |       2.1 |      11.1 |     13.8 |       20.4 |      12.1 |
| wide-10k    | Continuous vertical scroll   |        2.2 |      71.4 |      15.9 |     55.3 |       35.5 |      32.2 |
| wide-10k    | Continuous horizontal scroll |        3.7 |      87.3 |      23.9 |     38.8 |       42.0 |      71.8 |
| wrapped-10k | Mount                        |        6.8 |      15.9 |       2.6 |     18.9 |       13.2 |      14.1 |
| wrapped-10k | 5 vertical jumps             |        1.7 |      27.8 |       6.1 |     16.8 |       20.5 |      20.6 |
| wrapped-10k | Continuous vertical scroll   |       10.6 |      66.7 |      10.0 |     22.1 |       22.2 |      21.4 |

Renderer main-thread durations are Chromium CDP counters. Style and layout are browser work; script includes grid JavaScript and the shared workload driver.

## Continuous scrolling frame pacing

| Scenario    | Axis       | C2N callbacks/s | AG callbacks/s | C2N p95 gap ms | AG p95 gap ms | C2N max gap ms | AG max gap ms | C2N late frames % | AG late frames % |
| ----------- | ---------- | --------------: | -------------: | -------------: | ------------: | -------------: | ------------: | ----------------: | ---------------: |
| flat-250k   | Vertical   |            60.0 |           60.0 |           16.7 |          16.7 |           16.8 |          16.8 |               0.0 |              0.0 |
| wide-10k    | Vertical   |            60.0 |           60.0 |           16.7 |          16.8 |           16.8 |          16.8 |               0.0 |              0.0 |
| wide-10k    | Horizontal |            60.0 |           60.0 |           16.8 |          16.8 |           16.8 |          16.8 |               0.0 |              0.0 |
| wrapped-10k | Vertical   |            60.0 |           60.0 |           16.7 |          16.8 |           16.8 |          16.8 |               0.0 |              0.0 |

Each untraced scroll moves 3,600 CSS pixels over 1.8 seconds. Callback intervals are measured using requestAnimationFrame, with a late gap defined as more than 1.5 times the page’s measured idle cadence. These are frame-pacing observations, not compositor presentation FPS.

## Separate paint and raster traces

| Scenario    | Operation               | C2N paint ms | AG paint ms | C2N paint events | AG paint events | C2N raster ms | AG raster ms | C2N raster events | AG raster events |
| ----------- | ----------------------- | -----------: | ----------: | ---------------: | --------------: | ------------: | -----------: | ----------------: | ---------------: |
| flat-250k   | Traced vertical jumps   |         20.0 |        11.3 |               20 |              36 |          14.8 |         17.1 |               115 |              110 |
| wide-10k    | Traced vertical jumps   |         37.9 |        23.3 |              312 |             303 |          19.0 |         14.2 |               378 |              660 |
| wide-10k    | Traced horizontal jumps |         27.8 |        16.4 |               26 |             123 |          17.2 |         11.0 |               173 |              435 |
| wrapped-10k | Traced vertical jumps   |          9.9 |         6.5 |               12 |              36 |          13.3 |          7.7 |               150 |              115 |

Paint and raster values are sums of complete Chromium trace events in a separate repetition of the jump workloads. Raster tasks may overlap across threads. Tracing adds recording overhead; continuous scrolling is measured without tracing. A dash means no complete event for that stage was recorded.

## DOM changes during traced scroll jumps

| Scenario    | Operation               | C2N elements added | AG elements added | C2N elements removed | AG elements removed |
| ----------- | ----------------------- | -----------------: | ----------------: | -------------------: | ------------------: |
| flat-250k   | Traced vertical jumps   |                145 |              1206 |                  145 |                1206 |
| wide-10k    | Traced vertical jumps   |                145 |              1742 |                  145 |                1742 |
| wide-10k    | Traced horizontal jumps |               1368 |              1196 |                 1368 |                1248 |
| wrapped-10k | Traced vertical jumps   |                 88 |               441 |                   88 |                 441 |

Child-list mutation counts cover direct element additions and removals throughout each rendered grid tree. Moving an existing element contributes to both counts. Descendants of added subtrees and nested shadow-root mutations are excluded.

## Memory and DOM

| Scenario    | Implementation    | Mounted heap MiB | Mounted heap Δ MiB | Mounted RSS MiB | Mounted RSS Δ MiB | After transactions heap Δ MiB | After destroy heap Δ MiB | Logical rows | Physical row nodes | Cells | DOM elements | Actual row height range px |
| ----------- | ----------------- | ---------------: | -----------------: | --------------: | ----------------: | ----------------------------: | -----------------------: | -----------: | -----------------: | ----: | -----------: | -------------------------: |
| flat-250k   | C2N Table         |             32.5 |                1.0 |           342.1 |              28.7 |                           6.6 |                      0.8 |           24 |                 24 |   192 |          470 |                  36.0–36.0 |
| flat-250k   | AG Grid Community |             78.5 |               46.1 |           404.3 |              84.3 |                          47.0 |                      1.8 |           22 |                 22 |   176 |          443 |                  36.0–36.0 |
| wide-10k    | C2N Table         |             18.8 |                1.6 |           334.3 |              39.2 |                           2.3 |                      0.8 |           24 |                 24 |   336 |         1190 |                  36.0–36.0 |
| wide-10k    | AG Grid Community |             22.6 |                4.5 |           345.0 |              43.6 |                           5.8 |                      2.1 |           22 |                 22 |   264 |          707 |                  36.0–36.0 |
| wrapped-10k | C2N Table         |              3.4 |                0.8 |           304.8 |              28.5 |                           1.6 |                      0.8 |           12 |                 12 |    96 |          266 |                 51.0–153.0 |
| wrapped-10k | AG Grid Community |              7.2 |                3.7 |           329.2 |              46.4 |                           4.6 |                      1.9 |            9 |                  9 |    72 |          331 |                 50.0–152.0 |

Memory is measured after forced garbage collection. Deltas use the loaded-library and generated-dataset baseline; absolute snapshots are in JSON. RSS sums browser-process resident memory and may double-count shared pages. CPU uses cumulative browser process times for processes present at both boundaries; renderer task duration is reported separately. Wall time includes two animation frames and successful rendered-state assertions per operation or jump. Results are hardware-dependent diagnostics, not fixed performance gates.
