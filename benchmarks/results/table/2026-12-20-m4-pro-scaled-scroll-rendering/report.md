# table benchmark

Run at 2026-12-20T19:00:45.669Z · commit `f5b471d70ac36f29524421d5a1199b646a8d379a` (working tree has changes)

Status: complete

darwin 25.6.0 arm64, Apple M4 Pro, 14 logical CPUs, 49152.0 MiB RAM. Chromium 153.0.8010.12, Node v24.24.0.

3 measured samples per implementation and scenario, 1 discarded warmups, 1080 × 600 viewport, CPU slowdown 1×. Values are medians. Raw samples, min/max and p95 are in the JSON report.

## Production bundle size (KiB)

| Implementation           | Initial JS raw | Initial CSS raw | Initial JS gzip | Initial CSS gzip | Initial JS+CSS gzip | Initial JS+CSS Brotli | All reachable JS+CSS gzip |
| ------------------------ | -------------: | --------------: | --------------: | ---------------: | ------------------: | --------------------: | ------------------------: |
| C2N Table 1.0.42         |          202.5 |           345.5 |            60.5 |             28.1 |                88.6 |                  74.3 |                     118.5 |
| AG Grid Community 37.0.0 |          976.7 |             0.2 |           276.7 |              0.2 |               276.8 |                 223.9 |                     276.8 |

Production assets are deduplicated through the Vite manifest. The initial footprint includes runtime dependencies, theme and the same benchmark harness. The total includes reachable lazy chunks. Compression is calculated per file.

## Operation performance (ms)

| Scenario    | Operation                     | C2N wall | AG wall | C2N browser CPU | AG browser CPU | C2N renderer task | AG renderer task |
| ----------- | ----------------------------- | -------: | ------: | --------------: | -------------: | ----------------: | ---------------: |
| flat-1k     | Cold page startup             |     41.5 |    53.9 |               — |              — |                 — |                — |
| flat-1k     | Mount                         |     18.6 |    29.3 |            28.0 |           41.0 |              15.2 |             30.3 |
| flat-1k     | 5 vertical jumps              |    152.7 |   161.6 |            74.9 |           83.1 |              31.0 |             34.5 |
| flat-1k     | Continuous vertical scroll    |   2096.9 |  2114.6 |           662.3 |          671.7 |             198.7 |            230.6 |
| flat-1k     | Traced vertical jumps         |    140.3 |   138.8 |            92.8 |           85.5 |              37.3 |             37.0 |
| flat-1k     | Sort                          |     20.4 |    14.1 |            10.5 |           12.3 |               5.3 |              7.0 |
| flat-1k     | Filter                        |     31.3 |    31.7 |             6.0 |            9.0 |               2.7 |              3.4 |
| flat-1k     | 25 individual transactions    |     31.6 |    31.8 |             9.4 |           46.3 |               5.4 |             19.3 |
| flat-1k     | 25 updates in one transaction |     12.6 |    14.3 |             9.2 |           10.1 |               5.4 |              5.4 |
| flat-1k     | Destroy                       |     16.7 |    17.1 |             1.5 |            5.1 |               0.8 |              2.5 |
| flat-10k    | Cold page startup             |     43.1 |    55.5 |               — |              — |                 — |                — |
| flat-10k    | Mount                         |     17.4 |    31.4 |            27.9 |           48.9 |              15.0 |             32.9 |
| flat-10k    | 5 vertical jumps              |    152.5 |   156.4 |            78.9 |           86.4 |              30.7 |             34.5 |
| flat-10k    | Continuous vertical scroll    |   2113.5 |  2114.6 |           661.6 |          644.5 |             199.6 |            226.7 |
| flat-10k    | Traced vertical jumps         |    141.2 |   138.2 |            93.5 |           89.5 |              37.0 |             36.2 |
| flat-10k    | Sort                          |     19.7 |    13.3 |            12.8 |           24.8 |               6.7 |             12.0 |
| flat-10k    | Filter                        |     31.6 |    31.7 |             8.2 |           16.7 |               4.0 |              7.0 |
| flat-10k    | 25 individual transactions    |     31.6 |    80.0 |            13.7 |          132.3 |               8.5 |             83.1 |
| flat-10k    | 25 updates in one transaction |     12.7 |    11.2 |            11.2 |           12.9 |               5.6 |              7.8 |
| flat-10k    | Destroy                       |     16.9 |    16.4 |             1.7 |            5.0 |               0.9 |              2.4 |
| flat-100k   | Cold page startup             |     43.3 |    52.5 |               — |              — |                 — |                — |
| flat-100k   | Mount                         |     14.5 |    46.5 |            23.1 |           86.0 |              15.2 |             47.4 |
| flat-100k   | 5 vertical jumps              |    139.2 |   151.3 |            97.9 |          111.3 |              32.8 |             38.2 |
| flat-100k   | Continuous vertical scroll    |   2098.3 |  2114.8 |           645.3 |          648.3 |             195.2 |            225.8 |
| flat-100k   | Traced vertical jumps         |    141.3 |   137.9 |            69.2 |           70.3 |              32.7 |             34.9 |
| flat-100k   | Sort                          |     27.3 |    67.5 |            29.2 |           86.1 |              20.5 |             68.5 |
| flat-100k   | Filter                        |     31.8 |    38.9 |            17.0 |           60.5 |              11.1 |             39.4 |
| flat-100k   | 25 individual transactions    |     65.1 |   831.8 |            78.4 |          887.2 |              44.4 |            832.2 |
| flat-100k   | 25 updates in one transaction |      8.0 |    42.0 |             9.9 |           46.5 |               5.9 |             38.5 |
| flat-100k   | Destroy                       |     10.8 |     6.4 |             1.6 |            5.1 |               0.8 |              2.6 |
| flat-250k   | Cold page startup             |     43.2 |    54.2 |               — |              — |                 — |                — |
| flat-250k   | Mount                         |     18.6 |    64.4 |            27.6 |          184.8 |              15.2 |             76.6 |
| flat-250k   | 5 vertical jumps              |    137.0 |   158.7 |           126.3 |          161.1 |              36.4 |             44.8 |
| flat-250k   | Continuous vertical scroll    |   2097.8 |  2114.5 |           743.1 |          632.9 |             227.3 |            217.9 |
| flat-250k   | Traced vertical jumps         |    141.0 |   137.5 |            64.2 |           70.1 |              31.5 |             34.2 |
| flat-250k   | Sort                          |     60.1 |   195.7 |            55.6 |          215.2 |              46.3 |            196.0 |
| flat-250k   | Filter                        |     31.8 |   104.9 |            28.1 |          126.3 |              23.0 |            105.3 |
| flat-250k   | 25 individual transactions    |     98.5 |  2570.7 |            97.0 |         2638.1 |              86.8 |           2571.2 |
| flat-250k   | 25 updates in one transaction |     23.7 |   109.0 |            12.9 |          124.3 |               7.9 |            109.5 |
| flat-250k   | Destroy                       |     31.6 |    11.2 |             1.8 |            5.3 |               0.9 |              2.6 |
| wide-10k    | Cold page startup             |     30.1 |    53.2 |               — |              — |                 — |                — |
| wide-10k    | Mount                         |     22.5 |    37.6 |            35.6 |           58.1 |              23.7 |             39.1 |
| wide-10k    | 5 vertical jumps              |    153.5 |   156.5 |            96.8 |          113.9 |              47.9 |             48.7 |
| wide-10k    | Continuous vertical scroll    |   2113.2 |  2114.9 |           663.3 |          655.2 |             221.2 |            291.4 |
| wide-10k    | Traced vertical jumps         |    144.0 |   142.5 |            93.8 |           92.3 |              51.9 |             50.7 |
| wide-10k    | 4 horizontal jumps            |    119.1 |   107.2 |            67.3 |           61.7 |              34.1 |             30.2 |
| wide-10k    | Continuous horizontal scroll  |   2096.3 |  2114.8 |           655.0 |          683.9 |             228.9 |            280.5 |
| wide-10k    | Traced horizontal jumps       |    129.6 |   126.9 |            89.0 |           87.1 |              47.8 |             40.9 |
| wide-10k    | Sort                          |     31.6 |    16.9 |            49.9 |           29.9 |              18.2 |             17.2 |
| wide-10k    | Filter                        |     31.4 |    31.1 |            10.9 |           17.5 |               6.1 |              8.3 |
| wide-10k    | 25 individual transactions    |     31.4 |    97.6 |            20.3 |          168.6 |              13.1 |            100.4 |
| wide-10k    | 25 updates in one transaction |      9.4 |    11.8 |            12.4 |           18.4 |               8.1 |             12.3 |
| wide-10k    | Destroy                       |     14.4 |     7.6 |             1.9 |            5.2 |               1.1 |              2.6 |
| wrapped-10k | Cold page startup             |     41.6 |    54.7 |               — |              — |                 — |                — |
| wrapped-10k | Mount                         |     18.0 |    57.2 |            27.2 |           71.9 |              14.6 |             38.6 |
| wrapped-10k | 5 vertical jumps              |    152.0 |   149.3 |            78.6 |          106.4 |              29.6 |             41.7 |
| wrapped-10k | Continuous vertical scroll    |   2113.7 |  2114.8 |           622.8 |          659.3 |             196.1 |            197.2 |
| wrapped-10k | Traced vertical jumps         |    146.9 |   135.6 |            61.7 |           49.0 |              23.4 |             21.3 |
| wrapped-10k | Sort                          |     18.0 |    12.4 |            15.1 |           22.0 |               7.3 |             13.1 |
| wrapped-10k | Filter                        |     31.7 |    26.2 |             8.7 |           17.4 |               3.8 |              7.5 |
| wrapped-10k | 25 individual transactions    |     31.7 |    75.9 |            16.1 |          127.8 |               9.1 |             77.1 |
| wrapped-10k | 25 updates in one transaction |     13.1 |    34.1 |            14.2 |           20.2 |               5.6 |              9.3 |
| wrapped-10k | Destroy                       |     16.5 |    16.4 |             1.5 |            3.8 |               0.7 |              2.1 |

## Rendering pipeline (ms)

| Scenario    | Operation                    | C2N script | AG script | C2N style | AG style | C2N layout | AG layout |
| ----------- | ---------------------------- | ---------: | --------: | --------: | -------: | ---------: | --------: |
| flat-1k     | Mount                        |        1.5 |       0.6 |       0.7 |      3.7 |        3.2 |       3.1 |
| flat-1k     | 5 vertical jumps             |        0.4 |       0.9 |       2.3 |      3.8 |        5.5 |       2.9 |
| flat-1k     | Continuous vertical scroll   |        6.5 |      65.5 |       9.7 |     20.3 |       19.3 |      23.7 |
| flat-10k    | Mount                        |        1.4 |       0.6 |       0.7 |      3.8 |        3.2 |       3.1 |
| flat-10k    | 5 vertical jumps             |        0.5 |       0.8 |       2.3 |      3.7 |        5.5 |       3.0 |
| flat-10k    | Continuous vertical scroll   |        6.4 |      64.5 |       9.8 |     20.7 |       21.2 |      23.7 |
| flat-100k   | Mount                        |        1.5 |       0.6 |       0.7 |      3.9 |        3.2 |       3.1 |
| flat-100k   | 5 vertical jumps             |        0.4 |       0.9 |       2.2 |      3.7 |        5.2 |       2.7 |
| flat-100k   | Continuous vertical scroll   |        6.6 |      68.0 |       9.8 |     21.5 |       20.5 |      24.8 |
| flat-250k   | Mount                        |        1.5 |       0.6 |       0.8 |      3.8 |        3.1 |       3.1 |
| flat-250k   | 5 vertical jumps             |        0.3 |       1.0 |       2.2 |      3.8 |        5.2 |       2.8 |
| flat-250k   | Continuous vertical scroll   |        6.3 |      65.4 |       7.0 |     20.0 |       15.6 |      23.5 |
| wide-10k    | Mount                        |        1.5 |       0.6 |       1.4 |      4.9 |        4.4 |       3.2 |
| wide-10k    | 5 vertical jumps             |        0.3 |       1.2 |       3.9 |      7.1 |        8.6 |       4.4 |
| wide-10k    | 4 horizontal jumps           |        0.3 |       0.4 |       2.9 |      3.5 |        5.8 |       3.2 |
| wide-10k    | Continuous vertical scroll   |        3.7 |      72.3 |       9.3 |     39.6 |       19.1 |      26.3 |
| wide-10k    | Continuous horizontal scroll |        6.5 |      63.3 |      14.0 |     25.2 |       24.7 |      43.5 |
| wrapped-10k | Mount                        |        1.6 |       4.3 |       0.6 |      4.1 |        3.3 |       3.6 |
| wrapped-10k | 5 vertical jumps             |        0.9 |       6.5 |       1.7 |      4.6 |        5.5 |       5.4 |
| wrapped-10k | Continuous vertical scroll   |       11.9 |      80.2 |       7.8 |     16.3 |       18.8 |      20.2 |

Renderer main-thread durations are Chromium CDP counters. Style and layout are browser work; script includes grid JavaScript and the shared workload driver.

## Continuous scrolling frame pacing

| Scenario    | Axis       | C2N callbacks/s | AG callbacks/s | C2N p95 gap ms | AG p95 gap ms | C2N max gap ms | AG max gap ms | C2N late frames % | AG late frames % |
| ----------- | ---------- | --------------: | -------------: | -------------: | ------------: | -------------: | ------------: | ----------------: | ---------------: |
| flat-1k     | Vertical   |            60.0 |           60.0 |           16.8 |          16.7 |           16.8 |          16.8 |               0.0 |              0.0 |
| flat-10k    | Vertical   |            60.0 |           60.0 |           16.7 |          16.8 |           16.8 |          16.8 |               0.0 |              0.0 |
| flat-100k   | Vertical   |            60.0 |           60.0 |           16.7 |          16.7 |           16.8 |          16.8 |               0.0 |              0.0 |
| flat-250k   | Vertical   |            60.0 |           60.0 |           16.7 |          16.7 |           16.8 |          16.8 |               0.0 |              0.0 |
| wide-10k    | Vertical   |            60.0 |           60.0 |           16.8 |          16.8 |           16.8 |          16.8 |               0.0 |              0.0 |
| wide-10k    | Horizontal |            60.0 |           60.0 |           16.7 |          16.7 |           16.8 |          16.8 |               0.0 |              0.0 |
| wrapped-10k | Vertical   |            60.0 |           60.0 |           16.8 |          16.7 |           16.8 |          16.8 |               0.0 |              0.0 |

Each untraced scroll moves 3,600 CSS pixels over 1.8 seconds. Callback intervals are measured using requestAnimationFrame, with a late gap defined as more than 1.5 times the page’s measured idle cadence. These are frame-pacing observations, not compositor presentation FPS.

## Separate paint and raster traces

| Scenario    | Operation               | C2N paint ms | AG paint ms | C2N paint events | AG paint events | C2N raster ms | AG raster ms | C2N raster events | AG raster events |
| ----------- | ----------------------- | -----------: | ----------: | ---------------: | --------------: | ------------: | -----------: | ----------------: | ---------------: |
| flat-1k     | Traced vertical jumps   |          5.9 |         3.9 |               22 |              38 |          22.5 |         20.1 |               115 |              115 |
| flat-10k    | Traced vertical jumps   |          5.8 |         3.8 |               20 |              36 |          19.9 |         17.7 |               120 |              115 |
| flat-100k   | Traced vertical jumps   |          6.1 |         3.9 |               20 |              36 |          22.0 |         16.5 |               115 |              110 |
| flat-250k   | Traced vertical jumps   |          6.1 |         3.9 |               20 |              36 |          20.5 |         17.3 |               115 |              105 |
| wide-10k    | Traced vertical jumps   |         11.4 |         7.0 |              312 |             303 |          20.6 |         15.8 |               362 |              660 |
| wide-10k    | Traced horizontal jumps |          9.0 |         6.3 |               26 |             123 |          18.4 |         13.7 |               173 |              435 |
| wrapped-10k | Traced vertical jumps   |          3.2 |         2.5 |               12 |              36 |          14.4 |          8.8 |               150 |              115 |

Paint and raster values are sums of complete Chromium trace events in a separate repetition of the jump workloads. Raster tasks may overlap across threads. Tracing adds recording overhead; continuous scrolling is measured without tracing. A dash means no complete event for that stage was recorded.

## DOM changes during traced scroll jumps

| Scenario    | Operation               | C2N elements added | AG elements added | C2N elements removed | AG elements removed |
| ----------- | ----------------------- | -----------------: | ----------------: | -------------------: | ------------------: |
| flat-1k     | Traced vertical jumps   |                145 |              1206 |                  145 |                1206 |
| flat-10k    | Traced vertical jumps   |                145 |              1206 |                  145 |                1206 |
| flat-100k   | Traced vertical jumps   |                145 |              1206 |                  145 |                1206 |
| flat-250k   | Traced vertical jumps   |                145 |              1206 |                  145 |                1206 |
| wide-10k    | Traced vertical jumps   |                145 |              1742 |                  145 |                1742 |
| wide-10k    | Traced horizontal jumps |               1368 |              1196 |                 1368 |                1248 |
| wrapped-10k | Traced vertical jumps   |                 88 |               441 |                   88 |                 441 |

Child-list mutation counts cover direct element additions and removals throughout each rendered grid tree. Moving an existing element contributes to both counts. Descendants of added subtrees and nested shadow-root mutations are excluded.

## Memory and DOM

| Scenario    | Implementation    | Mounted heap MiB | Mounted heap Δ MiB | Mounted RSS MiB | Mounted RSS Δ MiB | After transactions heap Δ MiB | After destroy heap Δ MiB | Logical rows | Physical row nodes | Cells | DOM elements | Actual row height range px |
| ----------- | ----------------- | ---------------: | -----------------: | --------------: | ----------------: | ----------------------------: | -----------------------: | -----------: | -----------------: | ----: | -----------: | -------------------------: |
| flat-1k     | C2N Table         |              2.6 |                1.0 |           305.1 |              29.7 |                           1.4 |                      0.7 |           24 |                 24 |   192 |          470 |                  36.0–36.0 |
| flat-1k     | AG Grid Community |              4.8 |                2.3 |           316.4 |              34.7 |                           3.4 |                      1.8 |           22 |                 22 |   176 |          443 |                  36.0–36.0 |
| flat-10k    | C2N Table         |              3.5 |                1.0 |           306.6 |              29.7 |                           1.7 |                      0.8 |           24 |                 24 |   192 |          470 |                  36.0–36.0 |
| flat-10k    | AG Grid Community |              7.3 |                3.9 |           321.1 |              38.2 |                           5.0 |                      1.8 |           22 |                 22 |   176 |          443 |                  36.0–36.0 |
| flat-100k   | C2N Table         |             14.4 |                1.0 |           321.5 |              29.0 |                           3.7 |                      0.7 |           24 |                 24 |   192 |          470 |                  36.0–36.0 |
| flat-100k   | AG Grid Community |             34.1 |               19.8 |           352.8 |              54.6 |                          20.7 |                      1.8 |           22 |                 22 |   176 |          443 |                  36.0–36.0 |
| flat-250k   | C2N Table         |             32.5 |                1.0 |           342.3 |              29.1 |                           6.6 |                      0.8 |           24 |                 24 |   192 |          470 |                  36.0–36.0 |
| flat-250k   | AG Grid Community |             78.5 |               46.1 |           404.8 |              85.3 |                          47.0 |                      1.8 |           22 |                 22 |   176 |          443 |                  36.0–36.0 |
| wide-10k    | C2N Table         |             18.8 |                1.6 |           334.4 |              38.9 |                           2.3 |                      0.8 |           24 |                 24 |   336 |         1190 |                  36.0–36.0 |
| wide-10k    | AG Grid Community |             22.6 |                4.5 |           345.5 |              44.0 |                           5.8 |                      2.1 |           22 |                 22 |   264 |          707 |                  36.0–36.0 |
| wrapped-10k | C2N Table         |              3.4 |                0.8 |           305.7 |              28.8 |                           1.6 |                      0.8 |           12 |                 12 |    96 |          266 |                 51.0–153.0 |
| wrapped-10k | AG Grid Community |              7.2 |                3.7 |           330.0 |              47.0 |                           4.6 |                      1.9 |            9 |                  9 |    72 |          331 |                 50.0–152.0 |

Memory is measured after forced garbage collection. Deltas use the loaded-library and generated-dataset baseline; absolute snapshots are in JSON. RSS sums browser-process resident memory and may double-count shared pages. CPU uses cumulative browser process times for processes present at both boundaries; renderer task duration is reported separately. Wall time includes two animation frames and successful rendered-state assertions per operation or jump. Results are hardware-dependent diagnostics, not fixed performance gates.
