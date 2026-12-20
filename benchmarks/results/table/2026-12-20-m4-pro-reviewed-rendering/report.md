# table benchmark

Run at 2026-12-20T20:23:34.524Z · commit `69f516b73e1212d3804dd3c1085a87454d54597c`

Status: complete

darwin 25.6.0 arm64, Apple M4 Pro, 14 logical CPUs, 49152.0 MiB RAM. Chromium 153.0.8010.12, Node v24.24.0.

3 measured samples per implementation and scenario, 1 discarded warmups, 1080 × 600 viewport, CPU slowdown 1×. Values are medians. Raw samples, min/max and p95 are in the JSON report.

Measurement protocol 2 captures renderer and browser CPU, and ends each rendering trace, before collecting end-of-step DOM statistics.

## Production bundle size (KiB)

| Implementation           | Initial JS raw | Initial CSS raw | Initial JS gzip | Initial CSS gzip | Initial JS+CSS gzip | Initial JS+CSS Brotli | All reachable JS+CSS gzip |
| ------------------------ | -------------: | --------------: | --------------: | ---------------: | ------------------: | --------------------: | ------------------------: |
| C2N Table 1.0.42         |          204.2 |           345.5 |            60.9 |             28.1 |                89.0 |                  74.7 |                     118.9 |
| AG Grid Community 37.0.0 |          976.8 |             0.2 |           276.7 |              0.2 |               276.9 |                 223.9 |                     276.9 |

Production assets are deduplicated through the Vite manifest. The initial footprint includes runtime dependencies, theme and the same benchmark harness. The total includes reachable lazy chunks. Compression is calculated per file.

## Operation performance (ms)

| Scenario    | Operation                     | C2N wall | AG wall | C2N browser CPU | AG browser CPU | C2N renderer task | AG renderer task |
| ----------- | ----------------------------- | -------: | ------: | --------------: | -------------: | ----------------: | ---------------: |
| flat-1k     | Cold page startup             |     43.0 |    53.7 |               — |              — |                 — |                — |
| flat-1k     | Mount                         |     19.1 |    29.3 |            28.2 |           40.9 |              15.2 |             30.2 |
| flat-1k     | 5 vertical jumps              |    153.7 |   162.3 |            72.9 |           81.4 |              30.0 |             33.9 |
| flat-1k     | Continuous vertical scroll    |   2112.3 |  2097.5 |           630.7 |          663.2 |             185.0 |            221.4 |
| flat-1k     | Traced vertical jumps         |    142.3 |   137.9 |            82.1 |           77.9 |              35.8 |             34.9 |
| flat-1k     | Sort                          |     21.8 |    15.6 |            12.1 |           12.1 |               5.1 |              6.8 |
| flat-1k     | Filter                        |     31.3 |    31.4 |             5.7 |            9.2 |               2.6 |              3.4 |
| flat-1k     | 25 individual transactions    |     31.1 |    31.3 |             9.4 |           60.4 |               5.2 |             21.9 |
| flat-1k     | 25 updates in one transaction |     13.9 |    14.4 |             8.8 |           10.8 |               5.0 |              5.8 |
| flat-1k     | Destroy                       |     15.8 |    15.2 |             1.6 |            5.1 |               0.8 |              2.5 |
| flat-10k    | Cold page startup             |     25.0 |    52.0 |               — |              — |                 — |                — |
| flat-10k    | Mount                         |     16.8 |    30.5 |            27.1 |           47.2 |              15.4 |             31.7 |
| flat-10k    | 5 vertical jumps              |    151.3 |   155.9 |            79.3 |           85.3 |              31.3 |             33.7 |
| flat-10k    | Continuous vertical scroll    |   2115.6 |  2114.0 |           651.8 |          650.8 |             206.5 |            228.6 |
| flat-10k    | Traced vertical jumps         |    139.6 |   138.5 |            78.0 |           87.4 |              33.3 |             36.9 |
| flat-10k    | Sort                          |     23.3 |    11.7 |            12.4 |           23.6 |               6.5 |             11.6 |
| flat-10k    | Filter                        |     31.4 |    33.2 |             8.3 |           18.1 |               4.0 |              7.7 |
| flat-10k    | 25 individual transactions    |     31.0 |    78.6 |            14.0 |          130.7 |               8.3 |             79.7 |
| flat-10k    | 25 updates in one transaction |     12.8 |    33.1 |            10.7 |           14.5 |               5.3 |              8.6 |
| flat-10k    | Destroy                       |     16.4 |    15.3 |             1.6 |            5.3 |               0.8 |              2.5 |
| flat-100k   | Cold page startup             |     23.1 |    52.6 |               — |              — |                 — |                — |
| flat-100k   | Mount                         |     14.4 |    47.2 |            21.9 |           87.9 |              14.9 |             47.9 |
| flat-100k   | 5 vertical jumps              |    137.5 |   152.6 |            92.4 |          112.6 |              32.4 |             38.3 |
| flat-100k   | Continuous vertical scroll    |   2113.8 |  2114.0 |           644.0 |          640.2 |             205.3 |            220.2 |
| flat-100k   | Traced vertical jumps         |    141.1 |   137.7 |            69.7 |           71.4 |              32.6 |             35.0 |
| flat-100k   | Sort                          |     25.9 |    66.8 |            29.0 |           85.5 |              20.0 |             67.7 |
| flat-100k   | Filter                        |     31.9 |    38.4 |            15.3 |           58.8 |              10.8 |             38.7 |
| flat-100k   | 25 individual transactions    |     64.9 |   822.1 |            77.2 |          876.6 |              43.7 |            822.6 |
| flat-100k   | 25 updates in one transaction |      7.5 |    52.7 |            10.9 |           45.9 |               6.5 |             38.7 |
| flat-100k   | Destroy                       |      9.5 |     6.2 |             1.6 |            5.1 |               0.9 |              2.5 |
| flat-250k   | Cold page startup             |     42.3 |    53.4 |               — |              — |                 — |                — |
| flat-250k   | Mount                         |     14.4 |    66.0 |            22.1 |          183.7 |              15.0 |             77.8 |
| flat-250k   | 5 vertical jumps              |    141.7 |   145.0 |           126.6 |          156.8 |              37.7 |             44.0 |
| flat-250k   | Continuous vertical scroll    |   2113.7 |  2114.0 |           762.8 |          656.1 |             248.8 |            234.9 |
| flat-250k   | Traced vertical jumps         |    139.9 |   138.8 |            65.0 |           69.4 |              32.3 |             33.6 |
| flat-250k   | Sort                          |     45.0 |   201.6 |            53.2 |          220.6 |              45.0 |            201.7 |
| flat-250k   | Filter                        |     30.2 |   104.5 |            28.6 |          125.2 |              23.2 |            104.7 |
| flat-250k   | 25 individual transactions    |    100.2 |  2503.6 |           167.3 |         2572.0 |             100.0 |           2503.9 |
| flat-250k   | 25 updates in one transaction |     26.3 |   107.2 |            12.3 |          125.0 |               7.5 |            108.6 |
| flat-250k   | Destroy                       |     31.0 |    17.2 |             1.8 |            5.4 |               0.9 |              2.6 |
| wide-10k    | Cold page startup             |     41.7 |    52.8 |               — |              — |                 — |                — |
| wide-10k    | Mount                         |     25.5 |    35.3 |            40.9 |           51.9 |              24.1 |             36.2 |
| wide-10k    | 5 vertical jumps              |    148.1 |   160.9 |            95.4 |          112.6 |              47.2 |             48.3 |
| wide-10k    | Continuous vertical scroll    |   2115.2 |  2097.7 |           773.0 |          681.4 |             259.8 |            306.8 |
| wide-10k    | Traced vertical jumps         |    141.5 |   142.0 |            92.8 |           90.1 |              51.6 |             50.9 |
| wide-10k    | 4 horizontal jumps            |    117.1 |   111.6 |            95.6 |           62.9 |              42.2 |             30.7 |
| wide-10k    | Continuous horizontal scroll  |   2112.7 |  2097.5 |           637.6 |          677.2 |             220.7 |            275.5 |
| wide-10k    | Traced horizontal jumps       |    128.7 |   126.5 |            81.5 |           85.1 |              45.8 |             40.7 |
| wide-10k    | Sort                          |     31.3 |    16.8 |            51.2 |           30.6 |              18.3 |             16.9 |
| wide-10k    | Filter                        |     31.2 |    30.3 |            10.8 |           16.0 |               5.9 |              8.0 |
| wide-10k    | 25 individual transactions    |     31.3 |    96.7 |            19.8 |          158.2 |              12.6 |             98.1 |
| wide-10k    | 25 updates in one transaction |      7.7 |    11.7 |            11.0 |           17.8 |               7.9 |             12.2 |
| wide-10k    | Destroy                       |     12.6 |     8.8 |             1.9 |            5.2 |               1.1 |              2.5 |
| wrapped-10k | Cold page startup             |     41.4 |    54.1 |               — |              — |                 — |                — |
| wrapped-10k | Mount                         |     17.7 |    56.9 |            26.4 |           71.0 |              14.2 |             38.5 |
| wrapped-10k | 5 vertical jumps              |    151.3 |   148.9 |            75.3 |          106.6 |              29.7 |             41.1 |
| wrapped-10k | Continuous vertical scroll    |   2114.8 |  2114.5 |           668.4 |          640.3 |             218.4 |            196.3 |
| wrapped-10k | Traced vertical jumps         |    135.0 |   136.1 |            60.4 |           48.8 |              23.6 |             21.2 |
| wrapped-10k | Sort                          |     21.2 |    12.0 |            15.1 |           23.2 |               7.3 |             13.0 |
| wrapped-10k | Filter                        |     31.3 |    22.0 |             8.6 |           15.8 |               3.6 |              7.5 |
| wrapped-10k | 25 individual transactions    |     31.5 |    76.3 |            15.0 |          113.1 |               8.7 |             76.5 |
| wrapped-10k | 25 updates in one transaction |     14.0 |    36.1 |            10.9 |           20.2 |               5.6 |              9.0 |
| wrapped-10k | Destroy                       |     16.7 |    15.5 |             1.6 |            3.6 |               0.7 |              2.1 |

## Rendering pipeline (ms)

| Scenario    | Operation                    | C2N script | AG script | C2N style | AG style | C2N layout | AG layout |
| ----------- | ---------------------------- | ---------: | --------: | --------: | -------: | ---------: | --------: |
| flat-1k     | Mount                        |        1.6 |       0.6 |       0.8 |      3.7 |        3.4 |       2.9 |
| flat-1k     | 5 vertical jumps             |        0.3 |       0.9 |       2.3 |      3.8 |        5.7 |       2.9 |
| flat-1k     | Continuous vertical scroll   |        5.4 |      63.7 |       9.6 |     20.0 |       28.6 |      22.5 |
| flat-10k    | Mount                        |        1.5 |       0.6 |       0.7 |      3.8 |        3.5 |       2.9 |
| flat-10k    | 5 vertical jumps             |        0.4 |       0.8 |       2.4 |      3.7 |        6.0 |       2.9 |
| flat-10k    | Continuous vertical scroll   |        6.4 |      67.8 |      10.3 |     21.7 |       32.3 |      24.4 |
| flat-100k   | Mount                        |        1.5 |       0.6 |       0.7 |      3.8 |        3.5 |       3.1 |
| flat-100k   | 5 vertical jumps             |        0.3 |       1.0 |       2.2 |      3.9 |        5.2 |       2.7 |
| flat-100k   | Continuous vertical scroll   |        6.3 |      64.7 |      10.3 |     20.4 |       33.0 |      23.4 |
| flat-250k   | Mount                        |        1.5 |       0.6 |       0.7 |      4.0 |        3.4 |       3.2 |
| flat-250k   | 5 vertical jumps             |        0.4 |       1.0 |       2.2 |      3.7 |        5.6 |       2.7 |
| flat-250k   | Continuous vertical scroll   |        6.0 |      71.2 |       7.0 |     22.5 |       36.6 |      26.0 |
| wide-10k    | Mount                        |        1.6 |       0.6 |       1.4 |      4.6 |        4.8 |       3.2 |
| wide-10k    | 5 vertical jumps             |        0.3 |       1.3 |       3.7 |      7.2 |        8.9 |       4.3 |
| wide-10k    | 4 horizontal jumps           |        0.3 |       0.5 |       2.9 |      3.7 |        6.3 |       3.3 |
| wide-10k    | Continuous vertical scroll   |        3.6 |      76.5 |      10.8 |     41.1 |       35.0 |      27.6 |
| wide-10k    | Continuous horizontal scroll |        6.6 |      61.6 |      14.1 |     24.6 |       30.4 |      42.7 |
| wrapped-10k | Mount                        |        1.6 |       4.2 |       0.6 |      4.1 |        3.3 |       3.6 |
| wrapped-10k | 5 vertical jumps             |        0.9 |       6.5 |       1.7 |      4.6 |        6.0 |       5.3 |
| wrapped-10k | Continuous vertical scroll   |       12.5 |      77.4 |       7.4 |     16.3 |       36.9 |      19.9 |

Renderer main-thread durations are Chromium CDP counters. Style and layout are browser work; script includes grid JavaScript and the shared workload driver.

## Continuous scrolling frame pacing

| Scenario    | Axis       | C2N callbacks/s | AG callbacks/s | C2N p95 gap ms | AG p95 gap ms | C2N max gap ms | AG max gap ms | C2N late frames % | AG late frames % |
| ----------- | ---------- | --------------: | -------------: | -------------: | ------------: | -------------: | ------------: | ----------------: | ---------------: |
| flat-1k     | Vertical   |            60.0 |           60.0 |           16.7 |          16.8 |           16.8 |          16.8 |               0.0 |              0.0 |
| flat-10k    | Vertical   |            60.0 |           60.0 |           16.7 |          16.7 |           16.8 |          16.8 |               0.0 |              0.0 |
| flat-100k   | Vertical   |            60.0 |           60.0 |           16.8 |          16.7 |           16.8 |          16.8 |               0.0 |              0.0 |
| flat-250k   | Vertical   |            60.0 |           60.0 |           16.8 |          16.7 |           16.8 |          16.8 |               0.0 |              0.0 |
| wide-10k    | Vertical   |            60.0 |           60.0 |           16.7 |          16.7 |           16.8 |          16.8 |               0.0 |              0.0 |
| wide-10k    | Horizontal |            60.0 |           60.0 |           16.7 |          16.8 |           16.8 |          16.8 |               0.0 |              0.0 |
| wrapped-10k | Vertical   |            60.0 |           60.0 |           16.8 |          16.7 |           16.8 |          16.8 |               0.0 |              0.0 |

Each untraced scroll moves 3,600 CSS pixels over 1.8 seconds. Callback intervals are measured using requestAnimationFrame, with a late gap defined as more than 1.5 times the page’s measured idle cadence. These are frame-pacing observations, not compositor presentation FPS.

## Separate paint and raster traces

| Scenario    | Operation               | C2N paint ms | AG paint ms | C2N paint events | AG paint events | C2N raster ms | AG raster ms | C2N raster events | AG raster events |
| ----------- | ----------------------- | -----------: | ----------: | ---------------: | --------------: | ------------: | -----------: | ----------------: | ---------------: |
| flat-1k     | Traced vertical jumps   |          5.7 |         3.6 |               22 |              38 |          22.6 |         16.9 |               115 |              115 |
| flat-10k    | Traced vertical jumps   |          5.6 |         3.8 |               20 |              36 |          22.8 |         14.2 |               120 |              115 |
| flat-100k   | Traced vertical jumps   |          6.0 |         4.1 |               20 |              36 |          22.9 |         18.5 |               115 |              110 |
| flat-250k   | Traced vertical jumps   |          6.2 |         3.8 |               20 |              36 |          18.2 |         17.8 |               115 |              105 |
| wide-10k    | Traced vertical jumps   |         11.2 |         7.0 |              312 |             303 |          18.5 |         13.5 |               378 |              660 |
| wide-10k    | Traced horizontal jumps |          8.8 |         6.2 |               26 |             123 |          19.8 |         13.9 |               173 |              435 |
| wrapped-10k | Traced vertical jumps   |          3.3 |         2.5 |               12 |              36 |          13.0 |         10.1 |               150 |              115 |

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
| flat-1k     | C2N Table         |              2.6 |                1.0 |           306.0 |              30.2 |                           1.5 |                      0.8 |           24 |                 24 |   192 |          470 |                  36.0–36.0 |
| flat-1k     | AG Grid Community |              4.8 |                2.3 |           316.4 |              35.0 |                           3.4 |                      1.8 |           22 |                 22 |   176 |          443 |                  36.0–36.0 |
| flat-10k    | C2N Table         |              3.5 |                1.0 |           306.8 |              30.2 |                           1.7 |                      0.8 |           24 |                 24 |   192 |          470 |                  36.0–36.0 |
| flat-10k    | AG Grid Community |              7.3 |                3.9 |           320.7 |              38.0 |                           5.0 |                      1.8 |           22 |                 22 |   176 |          443 |                  36.0–36.0 |
| flat-100k   | C2N Table         |             14.4 |                1.0 |           321.7 |              29.7 |                           3.8 |                      0.8 |           24 |                 24 |   192 |          470 |                  36.0–36.0 |
| flat-100k   | AG Grid Community |             34.1 |               19.8 |           353.0 |              54.4 |                          20.7 |                      1.8 |           22 |                 22 |   176 |          443 |                  36.0–36.0 |
| flat-250k   | C2N Table         |             32.5 |                1.0 |           342.4 |              29.5 |                           6.6 |                      0.8 |           24 |                 24 |   192 |          470 |                  36.0–36.0 |
| flat-250k   | AG Grid Community |             78.5 |               46.1 |           405.2 |              85.6 |                          47.0 |                      1.8 |           22 |                 22 |   176 |          443 |                  36.0–36.0 |
| wide-10k    | C2N Table         |             18.8 |                1.7 |           334.7 |              39.4 |                           2.4 |                      0.8 |           24 |                 24 |   336 |         1190 |                  36.0–36.0 |
| wide-10k    | AG Grid Community |             22.6 |                4.5 |           345.3 |              43.9 |                           5.8 |                      2.1 |           22 |                 22 |   264 |          707 |                  36.0–36.0 |
| wrapped-10k | C2N Table         |              3.4 |                0.8 |           305.8 |              29.1 |                           1.6 |                      0.8 |           12 |                 12 |    96 |          266 |                 51.0–153.0 |
| wrapped-10k | AG Grid Community |              7.2 |                3.7 |           329.9 |              47.1 |                           4.6 |                      1.9 |            9 |                  9 |    72 |          331 |                 50.0–152.0 |

Memory is measured after forced garbage collection. Deltas use the loaded-library and generated-dataset baseline; absolute snapshots are in JSON. RSS sums browser-process resident memory and may double-count shared pages. CPU uses cumulative browser process times for processes present at both boundaries; renderer task duration is reported separately. Wall time includes two animation frames and successful rendered-state assertions per operation or jump. Results are hardware-dependent diagnostics, not fixed performance gates.
