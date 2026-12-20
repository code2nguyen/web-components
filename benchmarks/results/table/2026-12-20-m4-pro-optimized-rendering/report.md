# table benchmark

Run at 2026-12-20T18:23:14.335Z · commit `f5b471d70ac36f29524421d5a1199b646a8d379a` (working tree has changes)

Status: complete

darwin 25.6.0 arm64, Apple M4 Pro, 14 logical CPUs, 49152.0 MiB RAM. Chromium 153.0.8010.12, Node v24.24.0.

3 measured samples per implementation and scenario, 1 discarded warmups, 1080 × 600 viewport, CPU slowdown 1×. Values are medians. Raw samples, min/max and p95 are in the JSON report.

## Production bundle size (KiB)

| Implementation           | Initial JS raw | Initial CSS raw | Initial JS gzip | Initial CSS gzip | Initial JS+CSS gzip | Initial JS+CSS Brotli | All reachable JS+CSS gzip |
| ------------------------ | -------------: | --------------: | --------------: | ---------------: | ------------------: | --------------------: | ------------------------: |
| C2N Table 1.0.42         |          201.3 |           345.5 |            60.1 |             28.1 |                88.2 |                  74.1 |                     118.1 |
| AG Grid Community 37.0.0 |          976.7 |             0.2 |           276.7 |              0.2 |               276.8 |                 223.9 |                     276.8 |

Production assets are deduplicated through the Vite manifest. The initial footprint includes runtime dependencies, theme and the same benchmark harness. The total includes reachable lazy chunks. Compression is calculated per file.

## Operation performance (ms)

| Scenario    | Operation                     | C2N wall | AG wall | C2N browser CPU | AG browser CPU | C2N renderer task | AG renderer task |
| ----------- | ----------------------------- | -------: | ------: | --------------: | -------------: | ----------------: | ---------------: |
| flat-1k     | Cold page startup             |     44.0 |    53.9 |               — |              — |                 — |                — |
| flat-1k     | Mount                         |     19.4 |    29.8 |            29.5 |           41.5 |              16.6 |             30.7 |
| flat-1k     | 5 vertical jumps              |    152.2 |   161.3 |            71.8 |           83.3 |              31.1 |             34.7 |
| flat-1k     | Continuous vertical scroll    |   2114.1 |  2114.4 |           598.1 |          647.6 |             176.9 |            222.3 |
| flat-1k     | Traced vertical jumps         |    142.5 |   137.9 |            85.9 |           90.0 |              37.1 |             38.0 |
| flat-1k     | Sort                          |     23.7 |    15.9 |            10.9 |           13.3 |               6.0 |              7.5 |
| flat-1k     | Filter                        |     31.6 |    31.7 |             6.4 |            9.3 |               3.0 |              3.5 |
| flat-1k     | 25 individual transactions    |     31.6 |    31.9 |            10.0 |           64.7 |               5.6 |             24.8 |
| flat-1k     | 25 updates in one transaction |     12.0 |    13.8 |             9.7 |           12.5 |               5.7 |              6.1 |
| flat-1k     | Destroy                       |     17.4 |    17.7 |             1.7 |            5.2 |               0.9 |              2.5 |
| flat-10k    | Cold page startup             |     41.4 |    57.7 |               — |              — |                 — |                — |
| flat-10k    | Mount                         |     18.0 |    30.4 |            29.1 |           48.3 |              15.9 |             31.8 |
| flat-10k    | 5 vertical jumps              |    151.0 |   159.1 |            75.9 |           86.5 |              30.9 |             35.0 |
| flat-10k    | Continuous vertical scroll    |   2112.8 |  2114.5 |           648.3 |          640.8 |             192.3 |            222.3 |
| flat-10k    | Traced vertical jumps         |    142.3 |   138.4 |            92.1 |           90.9 |              39.1 |             37.5 |
| flat-10k    | Sort                          |     20.8 |    13.3 |            14.2 |           24.7 |               7.7 |             11.9 |
| flat-10k    | Filter                        |     31.4 |    31.7 |            10.3 |           16.3 |               5.0 |              6.9 |
| flat-10k    | 25 individual transactions    |     31.5 |    79.7 |            14.3 |          131.9 |               8.9 |             80.7 |
| flat-10k    | 25 updates in one transaction |     12.7 |    14.1 |            11.1 |           12.4 |               5.7 |              7.6 |
| flat-10k    | Destroy                       |     17.6 |    15.9 |             1.6 |            5.1 |               0.8 |              2.5 |
| flat-100k   | Cold page startup             |     40.8 |    52.0 |               — |              — |                 — |                — |
| flat-100k   | Mount                         |     14.9 |    45.6 |            24.2 |           84.8 |              15.7 |             46.5 |
| flat-100k   | 5 vertical jumps              |    135.4 |   154.6 |            97.3 |          111.9 |              32.5 |             38.4 |
| flat-100k   | Continuous vertical scroll    |   2114.2 |  2114.6 |           638.8 |          666.3 |             183.9 |            231.7 |
| flat-100k   | Traced vertical jumps         |    142.2 |   136.3 |            65.5 |           70.0 |              33.2 |             34.7 |
| flat-100k   | Sort                          |     28.7 |    66.9 |            30.9 |           86.8 |              21.4 |             68.1 |
| flat-100k   | Filter                        |     31.1 |    38.6 |            26.7 |           59.8 |              14.6 |             39.1 |
| flat-100k   | 25 individual transactions    |     65.0 |   829.1 |            91.6 |          885.1 |              51.3 |            829.5 |
| flat-100k   | 25 updates in one transaction |      8.8 |    41.5 |            11.1 |           46.0 |               6.2 |             38.8 |
| flat-100k   | Destroy                       |     11.9 |     6.8 |             1.6 |            5.1 |               0.9 |              2.6 |
| flat-250k   | Cold page startup             |     41.4 |    53.3 |               — |              — |                 — |                — |
| flat-250k   | Mount                         |     19.4 |    62.6 |            29.1 |          181.9 |              15.9 |             74.1 |
| flat-250k   | 5 vertical jumps              |    136.0 |   152.1 |           125.9 |          156.3 |              36.9 |             43.7 |
| flat-250k   | Continuous vertical scroll    |   2114.6 |  2114.5 |           813.9 |          630.4 |             273.2 |            215.2 |
| flat-250k   | Traced vertical jumps         |    140.5 |   138.1 |            64.3 |           70.6 |              33.2 |             34.3 |
| flat-250k   | Sort                          |     44.8 |   194.2 |            53.2 |          213.5 |              42.8 |            194.6 |
| flat-250k   | Filter                        |     31.6 |   105.1 |            39.4 |          126.3 |              29.4 |            105.4 |
| flat-250k   | 25 individual transactions    |     97.9 |  2493.7 |           105.8 |         2562.6 |              92.5 |           2494.2 |
| flat-250k   | 25 updates in one transaction |     23.8 |   107.6 |            13.6 |          130.8 |               8.3 |            108.7 |
| flat-250k   | Destroy                       |     32.0 |    11.8 |             1.9 |            5.4 |               0.9 |              2.6 |
| wide-10k    | Cold page startup             |     44.3 |    54.9 |               — |              — |                 — |                — |
| wide-10k    | Mount                         |     27.4 |    36.4 |            45.2 |           55.4 |              25.8 |             37.5 |
| wide-10k    | 5 vertical jumps              |    147.4 |   157.4 |            98.0 |          115.4 |              49.3 |             48.9 |
| wide-10k    | Continuous vertical scroll    |   2115.5 |  2112.9 |           698.3 |          681.5 |             231.1 |            313.6 |
| wide-10k    | Traced vertical jumps         |    140.4 |   141.6 |            96.5 |           89.6 |              54.0 |             50.6 |
| wide-10k    | 4 horizontal jumps            |    104.1 |   108.2 |           104.6 |           63.6 |              48.1 |             31.0 |
| wide-10k    | Continuous horizontal scroll  |   2113.1 |  2114.6 |           632.6 |          675.0 |             248.3 |            277.3 |
| wide-10k    | Traced horizontal jumps       |    129.3 |   127.5 |           129.4 |           87.1 |              63.8 |             41.4 |
| wide-10k    | Sort                          |     25.6 |    17.1 |            20.7 |           30.8 |              12.6 |             17.4 |
| wide-10k    | Filter                        |     31.4 |    29.0 |            12.5 |           16.4 |               7.5 |              8.1 |
| wide-10k    | 25 individual transactions    |     31.7 |    97.6 |            20.8 |          158.3 |              13.9 |             99.3 |
| wide-10k    | 25 updates in one transaction |      8.4 |    11.6 |            13.4 |           18.4 |               8.6 |             12.3 |
| wide-10k    | Destroy                       |     12.7 |     7.6 |             1.9 |            5.3 |               1.1 |              2.6 |
| wrapped-10k | Cold page startup             |     41.7 |    54.6 |               — |              — |                 — |                — |
| wrapped-10k | Mount                         |     35.0 |    57.0 |            27.6 |           71.6 |              14.7 |             39.0 |
| wrapped-10k | 5 vertical jumps              |    150.2 |   148.3 |            79.1 |          108.1 |              30.4 |             41.6 |
| wrapped-10k | Continuous vertical scroll    |   2098.2 |  2113.7 |           598.4 |          678.5 |             187.0 |            201.5 |
| wrapped-10k | Traced vertical jumps         |    135.0 |   137.7 |            49.3 |           67.1 |              22.1 |             24.5 |
| wrapped-10k | Sort                          |     23.9 |    11.8 |            30.9 |           20.8 |              11.2 |             12.1 |
| wrapped-10k | Filter                        |     31.5 |    24.7 |            10.0 |           16.4 |               4.4 |              6.9 |
| wrapped-10k | 25 individual transactions    |     31.6 |    76.6 |            19.0 |          128.1 |              10.4 |             78.0 |
| wrapped-10k | 25 updates in one transaction |     13.6 |    34.2 |            12.5 |           19.1 |               5.7 |              9.2 |
| wrapped-10k | Destroy                       |     16.3 |    15.8 |             1.4 |            3.7 |               0.7 |              2.2 |

## Rendering pipeline (ms)

| Scenario    | Operation                    | C2N script | AG script | C2N style | AG style | C2N layout | AG layout |
| ----------- | ---------------------------- | ---------: | --------: | --------: | -------: | ---------: | --------: |
| flat-1k     | Mount                        |        1.6 |       0.7 |       0.8 |      3.6 |        3.6 |       3.0 |
| flat-1k     | 5 vertical jumps             |        0.3 |       1.0 |       2.3 |      3.8 |        5.7 |       2.9 |
| flat-1k     | Continuous vertical scroll   |        5.4 |      64.2 |       8.7 |     20.9 |       18.5 |      24.0 |
| flat-10k    | Mount                        |        1.5 |       0.6 |       0.8 |      3.7 |        3.3 |       2.9 |
| flat-10k    | 5 vertical jumps             |        0.3 |       0.8 |       2.3 |      3.8 |        5.7 |       2.9 |
| flat-10k    | Continuous vertical scroll   |        6.2 |      66.3 |       9.2 |     20.1 |       19.6 |      23.7 |
| flat-100k   | Mount                        |        1.4 |       0.6 |       0.8 |      3.8 |        3.3 |       3.1 |
| flat-100k   | 5 vertical jumps             |        0.3 |       0.9 |       2.3 |      3.8 |        5.3 |       2.7 |
| flat-100k   | Continuous vertical scroll   |        6.3 |      69.2 |       9.1 |     21.1 |       18.9 |      25.0 |
| flat-250k   | Mount                        |        1.5 |       0.6 |       0.8 |      3.8 |        3.4 |       3.1 |
| flat-250k   | 5 vertical jumps             |        0.3 |       1.0 |       2.2 |      3.7 |        5.7 |       2.7 |
| flat-250k   | Continuous vertical scroll   |        3.5 |      68.6 |       8.1 |     20.1 |       15.5 |      23.1 |
| wide-10k    | Mount                        |        1.5 |       0.6 |       1.6 |      4.5 |        5.0 |       3.3 |
| wide-10k    | 5 vertical jumps             |        0.3 |       1.2 |       3.9 |      7.3 |        8.9 |       4.5 |
| wide-10k    | 4 horizontal jumps           |        0.3 |       0.5 |       3.5 |      3.6 |        6.5 |       3.2 |
| wide-10k    | Continuous vertical scroll   |        3.7 |      76.9 |       8.8 |     42.5 |       18.5 |      28.6 |
| wide-10k    | Continuous horizontal scroll |        6.6 |      62.4 |      18.1 |     24.4 |       29.3 |      43.7 |
| wrapped-10k | Mount                        |        1.5 |       4.2 |       0.6 |      4.3 |        3.2 |       3.7 |
| wrapped-10k | 5 vertical jumps             |        0.9 |       6.5 |       1.7 |      4.6 |        5.7 |       5.4 |
| wrapped-10k | Continuous vertical scroll   |       11.2 |      79.1 |       7.5 |     16.4 |       18.0 |      20.5 |

Renderer main-thread durations are Chromium CDP counters. Style and layout are browser work; script includes grid JavaScript and the shared workload driver.

## Continuous scrolling frame pacing

| Scenario    | Axis       | C2N callbacks/s | AG callbacks/s | C2N p95 gap ms | AG p95 gap ms | C2N max gap ms | AG max gap ms | C2N late frames % | AG late frames % |
| ----------- | ---------- | --------------: | -------------: | -------------: | ------------: | -------------: | ------------: | ----------------: | ---------------: |
| flat-1k     | Vertical   |            60.0 |           60.0 |           16.7 |          16.7 |           16.8 |          16.8 |               0.0 |              0.0 |
| flat-10k    | Vertical   |            60.0 |           60.0 |           16.7 |          16.7 |           16.8 |          16.8 |               0.0 |              0.0 |
| flat-100k   | Vertical   |            60.0 |           60.0 |           16.7 |          16.7 |           16.8 |          16.8 |               0.0 |              0.0 |
| flat-250k   | Vertical   |            60.0 |           60.0 |           16.8 |          16.8 |           16.8 |          16.8 |               0.0 |              0.0 |
| wide-10k    | Vertical   |            60.0 |           60.0 |           16.7 |          16.7 |           16.8 |          16.8 |               0.0 |              0.0 |
| wide-10k    | Horizontal |            60.0 |           60.0 |           16.7 |          16.7 |           16.8 |          16.8 |               0.0 |              0.0 |
| wrapped-10k | Vertical   |            60.0 |           60.0 |           16.8 |          16.7 |           16.8 |          16.8 |               0.0 |              0.0 |

Each untraced scroll moves 3,600 CSS pixels over 1.8 seconds. Callback intervals are measured using requestAnimationFrame, with a late gap defined as more than 1.5 times the page’s measured idle cadence. These are frame-pacing observations, not compositor presentation FPS.

## Separate paint and raster traces

| Scenario    | Operation               | C2N paint ms | AG paint ms | C2N paint events | AG paint events | C2N raster ms | AG raster ms | C2N raster events | AG raster events |
| ----------- | ----------------------- | -----------: | ----------: | ---------------: | --------------: | ------------: | -----------: | ----------------: | ---------------: |
| flat-1k     | Traced vertical jumps   |          6.0 |         4.1 |               22 |              38 |          22.6 |         17.8 |               115 |              115 |
| flat-10k    | Traced vertical jumps   |          5.9 |         3.9 |               20 |              36 |          25.2 |         15.3 |               120 |              115 |
| flat-100k   | Traced vertical jumps   |          6.1 |         3.9 |               20 |              36 |          22.6 |         17.1 |               115 |              110 |
| flat-250k   | Traced vertical jumps   |          6.3 |         4.0 |               20 |              36 |          19.9 |         18.2 |               115 |              105 |
| wide-10k    | Traced vertical jumps   |         11.6 |         7.0 |              324 |             303 |          20.6 |         13.1 |               362 |              660 |
| wide-10k    | Traced horizontal jumps |         10.1 |         6.3 |               26 |             123 |          21.8 |         15.3 |               173 |              435 |
| wrapped-10k | Traced vertical jumps   |          3.1 |         2.3 |               12 |              36 |          13.6 |          8.5 |               150 |              115 |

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
| flat-1k     | C2N Table         |              2.7 |                1.1 |           306.3 |              30.6 |                           1.5 |                      0.7 |           30 |                 30 |   240 |          572 |                  36.0–36.0 |
| flat-1k     | AG Grid Community |              4.8 |                2.3 |           316.2 |              34.6 |                           3.5 |                      1.8 |           22 |                 22 |   176 |          443 |                  36.0–36.0 |
| flat-10k    | C2N Table         |              3.6 |                1.1 |           307.5 |              30.7 |                           1.8 |                      0.7 |           30 |                 30 |   240 |          572 |                  36.0–36.0 |
| flat-10k    | AG Grid Community |              7.3 |                3.9 |           320.8 |              37.9 |                           5.0 |                      1.8 |           22 |                 22 |   176 |          443 |                  36.0–36.0 |
| flat-100k   | C2N Table         |             14.5 |                1.1 |           322.6 |              30.1 |                           3.8 |                      0.7 |           30 |                 30 |   240 |          572 |                  36.0–36.0 |
| flat-100k   | AG Grid Community |             34.1 |               19.8 |           352.6 |              54.4 |                          20.7 |                      1.8 |           22 |                 22 |   176 |          443 |                  36.0–36.0 |
| flat-250k   | C2N Table         |             32.7 |                1.1 |           343.4 |              29.9 |                           6.7 |                      0.8 |           30 |                 30 |   240 |          572 |                  36.0–36.0 |
| flat-250k   | AG Grid Community |             78.5 |               46.1 |           405.1 |              85.8 |                          47.0 |                      1.8 |           22 |                 22 |   176 |          443 |                  36.0–36.0 |
| wide-10k    | C2N Table         |             19.0 |                1.9 |           336.6 |              41.2 |                           2.5 |                      0.8 |           30 |                 30 |   420 |         1364 |                  36.0–36.0 |
| wide-10k    | AG Grid Community |             22.6 |                4.5 |           345.4 |              44.0 |                           5.8 |                      2.1 |           22 |                 22 |   264 |          707 |                  36.0–36.0 |
| wrapped-10k | C2N Table         |              3.4 |                0.8 |           305.5 |              28.8 |                           1.6 |                      0.8 |           12 |                 12 |    96 |          266 |                 51.0–153.0 |
| wrapped-10k | AG Grid Community |              7.2 |                3.7 |           330.2 |              47.2 |                           4.5 |                      1.9 |            9 |                  9 |    72 |          331 |                 50.0–152.0 |

Memory is measured after forced garbage collection. Deltas use the loaded-library and generated-dataset baseline; absolute snapshots are in JSON. RSS sums browser-process resident memory and may double-count shared pages. CPU uses cumulative browser process times for processes present at both boundaries; renderer task duration is reported separately. Wall time includes two animation frames and successful rendered-state assertions per operation or jump. Results are hardware-dependent diagnostics, not fixed performance gates.
