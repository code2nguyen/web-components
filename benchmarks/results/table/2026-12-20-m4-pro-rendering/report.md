# table benchmark

Run at 2026-12-20T16:50:49.442Z · commit `f5b471d70ac36f29524421d5a1199b646a8d379a` (working tree has changes)

Status: complete

darwin 25.6.0 arm64, Apple M4 Pro, 14 logical CPUs, 49152.0 MiB RAM. Chromium 153.0.8010.12, Node v24.24.0.

3 measured samples per implementation and scenario, 1 discarded warmups, 1080 × 600 viewport, CPU slowdown 1×. Values are medians. Raw samples, min/max and p95 are in the JSON report.

## Production bundle size (KiB)

| Implementation           | Initial JS raw | Initial CSS raw | Initial JS gzip | Initial CSS gzip | Initial JS+CSS gzip | Initial JS+CSS Brotli | All reachable JS+CSS gzip |
| ------------------------ | -------------: | --------------: | --------------: | ---------------: | ------------------: | --------------------: | ------------------------: |
| C2N Table 1.0.42         |          197.9 |           345.5 |            58.4 |             28.1 |                86.5 |                  72.4 |                     116.4 |
| AG Grid Community 37.0.0 |          975.9 |             0.2 |           276.1 |              0.2 |               276.2 |                 223.5 |                     276.2 |

Production assets are deduplicated through the Vite manifest. The initial footprint includes runtime dependencies, theme and the same benchmark harness. The total includes reachable lazy chunks. Compression is calculated per file.

## Operation performance (ms)

| Scenario    | Operation                     | C2N wall | AG wall | C2N browser CPU | AG browser CPU | C2N renderer task | AG renderer task |
| ----------- | ----------------------------- | -------: | ------: | --------------: | -------------: | ----------------: | ---------------: |
| flat-1k     | Cold page startup             |     41.4 |    54.1 |               — |              — |                 — |                — |
| flat-1k     | Mount                         |     19.8 |    29.5 |            29.7 |           41.4 |              16.2 |             30.8 |
| flat-1k     | 5 vertical jumps              |    151.0 |   163.4 |            72.5 |           83.9 |              31.6 |             35.0 |
| flat-1k     | Continuous vertical scroll    |   2113.4 |  2116.8 |           717.8 |          628.5 |             291.5 |            216.8 |
| flat-1k     | Traced vertical jumps         |    140.9 |   138.9 |            71.7 |           90.8 |              34.7 |             37.7 |
| flat-1k     | Sort                          |     24.4 |    13.8 |            11.3 |           13.0 |               6.0 |              7.6 |
| flat-1k     | Filter                        |     31.7 |    31.6 |             6.7 |            9.0 |               3.0 |              3.4 |
| flat-1k     | 25 individual transactions    |     31.6 |    31.9 |            10.0 |           64.0 |               5.8 |             24.2 |
| flat-1k     | 25 updates in one transaction |     12.4 |    14.5 |             9.7 |           10.9 |               5.8 |              5.9 |
| flat-1k     | Destroy                       |     16.7 |    16.5 |             1.7 |            5.2 |               0.8 |              2.6 |
| flat-10k    | Cold page startup             |     40.9 |    51.6 |               — |              — |                 — |                — |
| flat-10k    | Mount                         |     18.3 |    30.4 |            29.4 |           47.6 |              16.0 |             32.0 |
| flat-10k    | 5 vertical jumps              |    150.3 |   159.3 |            77.3 |           87.0 |              32.0 |             34.1 |
| flat-10k    | Continuous vertical scroll    |   2114.7 |  2114.6 |           740.2 |          638.7 |             299.4 |            218.3 |
| flat-10k    | Traced vertical jumps         |    142.9 |   139.0 |            77.3 |           93.5 |              35.0 |             37.9 |
| flat-10k    | Sort                          |     25.2 |    12.9 |            14.4 |           24.4 |               7.6 |             11.7 |
| flat-10k    | Filter                        |     31.6 |    32.0 |            10.5 |           17.5 |               5.4 |              7.1 |
| flat-10k    | 25 individual transactions    |     31.6 |    77.9 |            14.0 |          130.4 |               8.9 |             79.4 |
| flat-10k    | 25 updates in one transaction |     12.0 |    15.9 |            11.6 |           12.8 |               5.9 |              7.7 |
| flat-10k    | Destroy                       |     16.3 |    15.0 |             1.6 |            5.1 |               0.8 |              2.5 |
| flat-100k   | Cold page startup             |     40.3 |    52.8 |               — |              — |                 — |                — |
| flat-100k   | Mount                         |     15.2 |    46.4 |            24.5 |           85.9 |              16.0 |             47.5 |
| flat-100k   | 5 vertical jumps              |    136.4 |   139.6 |            97.1 |          112.8 |              33.1 |             37.6 |
| flat-100k   | Continuous vertical scroll    |   2112.9 |  2115.2 |           684.6 |          656.4 |             289.1 |            230.5 |
| flat-100k   | Traced vertical jumps         |    143.2 |   137.6 |           112.5 |           70.7 |              43.5 |             34.7 |
| flat-100k   | Sort                          |     20.2 |    66.3 |            25.9 |           84.9 |              19.2 |             67.1 |
| flat-100k   | Filter                        |     31.8 |    38.0 |            26.4 |           59.4 |              14.1 |             38.6 |
| flat-100k   | 25 individual transactions    |     65.1 |   794.3 |            85.5 |          849.6 |              46.4 |            795.2 |
| flat-100k   | 25 updates in one transaction |      7.4 |    42.2 |            10.8 |           46.0 |               6.4 |             37.9 |
| flat-100k   | Destroy                       |     10.8 |     6.5 |             1.6 |            5.1 |               0.8 |              2.6 |
| flat-250k   | Cold page startup             |     40.8 |    53.5 |               — |              — |                 — |                — |
| flat-250k   | Mount                         |     15.1 |    68.5 |            24.4 |          178.3 |              15.8 |             77.9 |
| flat-250k   | 5 vertical jumps              |    140.0 |   150.2 |           131.2 |          163.2 |              37.8 |             44.1 |
| flat-250k   | Continuous vertical scroll    |   2114.3 |  2114.6 |           794.4 |          653.6 |             286.1 |            230.6 |
| flat-250k   | Traced vertical jumps         |    144.6 |   135.0 |            65.2 |           70.4 |              31.6 |             34.1 |
| flat-250k   | Sort                          |     45.2 |   192.0 |            53.3 |          210.5 |              43.2 |            192.3 |
| flat-250k   | Filter                        |     33.3 |   104.0 |            39.1 |          125.5 |              29.1 |            104.2 |
| flat-250k   | 25 individual transactions    |     98.5 |  2463.7 |           165.9 |         2529.6 |             102.8 |           2464.1 |
| flat-250k   | 25 updates in one transaction |     19.6 |   109.0 |            13.3 |          117.2 |               8.2 |            109.3 |
| flat-250k   | Destroy                       |     31.6 |    22.0 |             1.9 |            5.4 |               0.9 |              2.7 |
| wide-10k    | Cold page startup             |     29.8 |    52.7 |               — |              — |                 — |                — |
| wide-10k    | Mount                         |     23.2 |    36.7 |            37.8 |           54.3 |              24.4 |             37.9 |
| wide-10k    | 5 vertical jumps              |    152.3 |   161.3 |            98.6 |          112.9 |              49.6 |             48.3 |
| wide-10k    | Continuous vertical scroll    |   2112.9 |  2114.3 |           809.5 |          668.4 |             401.9 |            308.8 |
| wide-10k    | Traced vertical jumps         |    146.1 |   142.3 |           122.8 |           91.2 |              60.8 |             51.0 |
| wide-10k    | 4 horizontal jumps            |    113.1 |   108.4 |            63.0 |           63.3 |              36.7 |             30.5 |
| wide-10k    | Continuous horizontal scroll  |   2113.1 |  2114.6 |           750.6 |          687.5 |             414.8 |            279.1 |
| wide-10k    | Traced horizontal jumps       |    128.3 |   126.9 |            97.0 |           87.3 |              55.4 |             42.0 |
| wide-10k    | Sort                          |     30.0 |    17.2 |            20.2 |           31.0 |              12.9 |             17.5 |
| wide-10k    | Filter                        |     31.4 |    29.6 |            13.3 |           16.4 |               8.4 |              8.4 |
| wide-10k    | 25 individual transactions    |     31.6 |    96.2 |            22.5 |          159.0 |              14.6 |             97.5 |
| wide-10k    | 25 updates in one transaction |     30.5 |    11.8 |            16.6 |           18.7 |               9.3 |             12.3 |
| wide-10k    | Destroy                       |     12.6 |     7.9 |             2.0 |            5.3 |               1.1 |              2.7 |
| wrapped-10k | Cold page startup             |     40.6 |    55.5 |               — |              — |                 — |                — |
| wrapped-10k | Mount                         |     18.1 |    57.2 |            27.3 |           71.2 |              14.6 |             38.7 |
| wrapped-10k | 5 vertical jumps              |    151.8 |   148.8 |            73.8 |          108.0 |              29.2 |             41.6 |
| wrapped-10k | Continuous vertical scroll    |   2114.6 |  2114.6 |           687.6 |          663.4 |             228.2 |            192.9 |
| wrapped-10k | Traced vertical jumps         |    137.9 |   136.4 |            61.8 |           50.4 |              24.9 |             21.1 |
| wrapped-10k | Sort                          |     20.1 |    12.3 |            15.3 |           21.2 |               7.6 |             12.7 |
| wrapped-10k | Filter                        |     31.6 |    26.0 |            20.0 |           18.3 |               6.7 |              8.1 |
| wrapped-10k | 25 individual transactions    |     31.6 |    76.6 |            16.5 |          131.5 |               9.4 |             79.9 |
| wrapped-10k | 25 updates in one transaction |     14.7 |    31.2 |            11.0 |           19.5 |               5.6 |              9.0 |
| wrapped-10k | Destroy                       |     17.3 |    17.5 |             1.6 |            3.8 |               0.7 |              2.2 |

## Rendering pipeline (ms)

| Scenario    | Operation                    | C2N script | AG script | C2N style | AG style | C2N layout | AG layout |
| ----------- | ---------------------------- | ---------: | --------: | --------: | -------: | ---------: | --------: |
| flat-1k     | Mount                        |        1.4 |       0.6 |       0.8 |      3.6 |        3.5 |       3.0 |
| flat-1k     | 5 vertical jumps             |        0.3 |       0.9 |       2.3 |      3.9 |        6.0 |       2.9 |
| flat-1k     | Continuous vertical scroll   |        4.6 |      63.8 |       9.2 |     19.3 |       43.3 |      22.6 |
| flat-10k    | Mount                        |        1.4 |       0.6 |       0.8 |      3.7 |        3.5 |       3.0 |
| flat-10k    | 5 vertical jumps             |        0.3 |       0.8 |       2.5 |      3.7 |        6.3 |       3.0 |
| flat-10k    | Continuous vertical scroll   |        4.8 |      64.4 |       9.4 |     20.3 |       46.0 |      23.4 |
| flat-100k   | Mount                        |        1.4 |       0.6 |       0.8 |      4.0 |        3.5 |       3.2 |
| flat-100k   | 5 vertical jumps             |        0.3 |       0.9 |       2.3 |      3.6 |        6.1 |       2.6 |
| flat-100k   | Continuous vertical scroll   |        4.8 |      67.8 |       9.6 |     21.0 |       46.4 |      24.4 |
| flat-250k   | Mount                        |        1.4 |       0.6 |       0.8 |      3.8 |        3.5 |       3.1 |
| flat-250k   | 5 vertical jumps             |        0.3 |       0.9 |       2.3 |      3.6 |        6.0 |       2.7 |
| flat-250k   | Continuous vertical scroll   |        4.5 |      67.6 |       8.7 |     21.8 |       40.0 |      24.4 |
| wide-10k    | Mount                        |        1.5 |       0.6 |       1.5 |      4.7 |        4.8 |       3.3 |
| wide-10k    | 5 vertical jumps             |        0.4 |       1.3 |       3.9 |      7.2 |        9.2 |       4.5 |
| wide-10k    | 4 horizontal jumps           |        0.2 |       0.5 |       3.3 |      3.6 |        6.4 |       3.1 |
| wide-10k    | Continuous vertical scroll   |        5.7 |      76.8 |       9.9 |     41.3 |       56.7 |      28.2 |
| wide-10k    | Continuous horizontal scroll |        4.4 |      62.4 |      22.4 |     24.8 |       61.7 |      43.5 |
| wrapped-10k | Mount                        |        1.5 |       4.1 |       0.6 |      4.0 |        3.2 |       3.7 |
| wrapped-10k | 5 vertical jumps             |        0.8 |       6.6 |       1.8 |      4.5 |        6.1 |       5.4 |
| wrapped-10k | Continuous vertical scroll   |       12.1 |      75.3 |       7.2 |     15.6 |       37.9 |      19.6 |

Renderer main-thread durations are Chromium CDP counters. Style and layout are browser work; script includes grid JavaScript and the shared workload driver.

## Continuous scrolling frame pacing

| Scenario    | Axis       | C2N callbacks/s | AG callbacks/s | C2N p95 gap ms | AG p95 gap ms | C2N max gap ms | AG max gap ms | C2N late frames % | AG late frames % |
| ----------- | ---------- | --------------: | -------------: | -------------: | ------------: | -------------: | ------------: | ----------------: | ---------------: |
| flat-1k     | Vertical   |            60.0 |           60.0 |           16.7 |          16.8 |           16.8 |          16.8 |               0.0 |              0.0 |
| flat-10k    | Vertical   |            60.0 |           60.0 |           16.7 |          16.7 |           16.8 |          16.8 |               0.0 |              0.0 |
| flat-100k   | Vertical   |            60.0 |           60.0 |           16.7 |          16.8 |           16.8 |          16.8 |               0.0 |              0.0 |
| flat-250k   | Vertical   |            60.0 |           60.0 |           16.7 |          16.8 |           16.8 |          16.8 |               0.0 |              0.0 |
| wide-10k    | Vertical   |            60.0 |           60.0 |           16.8 |          16.8 |           16.8 |          16.8 |               0.0 |              0.0 |
| wide-10k    | Horizontal |            60.0 |           60.0 |           16.7 |          16.8 |           16.8 |          16.8 |               0.0 |              0.0 |
| wrapped-10k | Vertical   |            60.0 |           60.0 |           16.7 |          16.7 |           16.8 |          16.8 |               0.0 |              0.0 |

Each untraced scroll moves 3,600 CSS pixels over 1.8 seconds. Callback intervals are measured using requestAnimationFrame, with a late gap defined as more than 1.5 times the page’s measured idle cadence. These are frame-pacing observations, not compositor presentation FPS.

## Separate paint and raster traces

| Scenario    | Operation               | C2N paint ms | AG paint ms | C2N paint events | AG paint events | C2N raster ms | AG raster ms | C2N raster events | AG raster events |
| ----------- | ----------------------- | -----------: | ----------: | ---------------: | --------------: | ------------: | -----------: | ----------------: | ---------------: |
| flat-1k     | Traced vertical jumps   |          5.9 |         4.1 |               22 |              38 |          20.6 |         17.8 |               115 |              115 |
| flat-10k    | Traced vertical jumps   |          5.7 |         4.0 |               20 |              36 |          18.1 |         18.4 |               120 |              115 |
| flat-100k   | Traced vertical jumps   |          6.0 |         3.9 |               20 |              36 |          23.0 |         15.8 |               115 |              110 |
| flat-250k   | Traced vertical jumps   |          6.1 |         3.9 |               20 |              36 |          18.2 |         16.0 |               115 |              105 |
| wide-10k    | Traced vertical jumps   |         11.0 |         7.0 |              324 |             303 |          23.4 |         13.5 |               378 |              660 |
| wide-10k    | Traced horizontal jumps |          9.9 |         6.4 |               26 |             123 |          17.8 |         13.2 |               180 |              435 |
| wrapped-10k | Traced vertical jumps   |          3.2 |         2.4 |               12 |              36 |          15.1 |         11.1 |               150 |              115 |

Paint and raster values are sums of complete Chromium trace events in a separate repetition of the jump workloads. Raster tasks may overlap across threads. Tracing adds recording overhead; continuous scrolling is measured without tracing. A dash means no complete event for that stage was recorded.

## DOM changes during traced scroll jumps

| Scenario    | Operation               | C2N elements added | AG elements added | C2N elements removed | AG elements removed |
| ----------- | ----------------------- | -----------------: | ----------------: | -------------------: | ------------------: |
| flat-1k     | Traced vertical jumps   |                151 |              1206 |                  151 |                1206 |
| flat-10k    | Traced vertical jumps   |                151 |              1206 |                  151 |                1206 |
| flat-100k   | Traced vertical jumps   |                151 |              1206 |                  151 |                1206 |
| flat-250k   | Traced vertical jumps   |                151 |              1206 |                  151 |                1206 |
| wide-10k    | Traced vertical jumps   |                151 |              1742 |                  151 |                1742 |
| wide-10k    | Traced horizontal jumps |               1710 |              1196 |                 1710 |                1248 |
| wrapped-10k | Traced vertical jumps   |                 88 |               441 |                   88 |                 441 |

Child-list mutation counts cover direct element additions and removals throughout each rendered grid tree. Moving an existing element contributes to both counts. Descendants of added subtrees and nested shadow-root mutations are excluded.

## Memory and DOM

| Scenario    | Implementation    | Mounted heap MiB | Mounted heap Δ MiB | Mounted RSS MiB | Mounted RSS Δ MiB | After transactions heap Δ MiB | After destroy heap Δ MiB | Logical rows | Physical row nodes | Cells | DOM elements | Actual row height range px |
| ----------- | ----------------- | ---------------: | -----------------: | --------------: | ----------------: | ----------------------------: | -----------------------: | -----------: | -----------------: | ----: | -----------: | -------------------------: |
| flat-1k     | C2N Table         |              2.7 |                1.1 |           306.6 |              31.1 |                           1.6 |                      0.7 |           30 |                 30 |   240 |          572 |                  36.0–36.0 |
| flat-1k     | AG Grid Community |              4.8 |                2.3 |           316.3 |              34.8 |                           3.5 |                      1.8 |           22 |                 22 |   176 |          443 |                  36.0–36.0 |
| flat-10k    | C2N Table         |              3.6 |                1.1 |           307.6 |              31.0 |                           1.8 |                      0.7 |           30 |                 30 |   240 |          572 |                  36.0–36.0 |
| flat-10k    | AG Grid Community |              7.3 |                3.9 |           320.7 |              38.2 |                           5.0 |                      1.8 |           22 |                 22 |   176 |          443 |                  36.0–36.0 |
| flat-100k   | C2N Table         |             14.5 |                1.1 |           322.4 |              30.2 |                           3.9 |                      0.7 |           30 |                 30 |   240 |          572 |                  36.0–36.0 |
| flat-100k   | AG Grid Community |             34.1 |               19.8 |           352.8 |              54.5 |                          20.7 |                      1.8 |           22 |                 22 |   176 |          443 |                  36.0–36.0 |
| flat-250k   | C2N Table         |             32.7 |                1.1 |           343.3 |              30.3 |                           6.7 |                      0.8 |           30 |                 30 |   240 |          572 |                  36.0–36.0 |
| flat-250k   | AG Grid Community |             78.5 |               46.1 |           404.8 |              85.2 |                          47.0 |                      1.8 |           22 |                 22 |   176 |          443 |                  36.0–36.0 |
| wide-10k    | C2N Table         |             19.0 |                1.8 |           336.6 |              41.5 |                           2.6 |                      0.8 |           30 |                 30 |   420 |         1364 |                  36.0–36.0 |
| wide-10k    | AG Grid Community |             22.6 |                4.5 |           344.9 |              43.8 |                           5.8 |                      2.1 |           22 |                 22 |   264 |          707 |                  36.0–36.0 |
| wrapped-10k | C2N Table         |              3.4 |                0.8 |           305.5 |              28.9 |                           1.6 |                      0.8 |           12 |                 12 |    96 |          266 |                 51.0–153.0 |
| wrapped-10k | AG Grid Community |              7.2 |                3.7 |           329.7 |              46.9 |                           4.6 |                      1.9 |            9 |                  9 |    72 |          331 |                 50.0–152.0 |

Memory is measured after forced garbage collection. Deltas use the loaded-library and generated-dataset baseline; absolute snapshots are in JSON. RSS sums browser-process resident memory and may double-count shared pages. CPU uses cumulative browser process times for processes present at both boundaries; renderer task duration is reported separately. Wall time includes two animation frames and successful rendered-state assertions per operation or jump. Results are hardware-dependent diagnostics, not fixed performance gates.
