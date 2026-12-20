# table benchmark

Run at 2026-12-20T16:21:33.184Z · commit `f5b471d70ac36f29524421d5a1199b646a8d379a` (working tree has changes)

Status: complete

darwin 25.6.0 arm64, Apple M4 Pro, 14 logical CPUs, 49152.0 MiB RAM. Chromium 153.0.8010.12, Node v24.24.0.

3 measured samples per implementation and scenario, 1 discarded warmups, 1080 × 600 viewport. Values are medians. Raw samples, min/max and p95 are in the JSON report.

## Production bundle size (KiB)

| Implementation           | Initial JS raw | Initial CSS raw | Initial JS gzip | Initial CSS gzip | Initial JS+CSS gzip | Initial JS+CSS Brotli | All reachable JS+CSS gzip |
| ------------------------ | -------------: | --------------: | --------------: | ---------------: | ------------------: | --------------------: | ------------------------: |
| C2N Table 1.0.42         |          195.5 |           345.5 |            57.5 |             28.1 |                85.6 |                  71.6 |                     115.5 |
| AG Grid Community 37.0.0 |          973.5 |             0.2 |           275.1 |              0.2 |               275.3 |                 222.7 |                     275.3 |

Production assets are deduplicated through the Vite manifest. The initial footprint includes runtime dependencies, theme and the same benchmark harness. The total includes reachable lazy chunks. Compression is calculated per file.

## Operation performance (ms)

| Scenario    | Operation                     | C2N wall | AG wall | C2N browser CPU | AG browser CPU | C2N renderer task | AG renderer task |
| ----------- | ----------------------------- | -------: | ------: | --------------: | -------------: | ----------------: | ---------------: |
| flat-1k     | Cold page startup             |     42.4 |    53.1 |               — |              — |                 — |                — |
| flat-1k     | Mount                         |     21.7 |    28.5 |            30.0 |           40.8 |              16.1 |             29.7 |
| flat-1k     | 5 vertical jumps              |    151.3 |   163.3 |            74.6 |           83.8 |              32.0 |             34.8 |
| flat-1k     | Sort                          |     30.9 |    31.5 |            17.1 |           17.7 |               8.1 |              9.7 |
| flat-1k     | Filter                        |     31.3 |    31.3 |            10.0 |           11.4 |               3.9 |              4.6 |
| flat-1k     | 25 individual transactions    |     31.3 |    32.2 |            14.0 |           54.8 |               7.6 |             24.8 |
| flat-1k     | 25 updates in one transaction |     11.7 |    30.9 |            11.5 |           12.7 |               6.1 |              6.5 |
| flat-1k     | Destroy                       |     16.6 |    31.8 |             1.6 |            5.3 |               0.8 |              2.7 |
| flat-10k    | Cold page startup             |     39.4 |    49.4 |               — |              — |                 — |                — |
| flat-10k    | Mount                         |     19.8 |    31.6 |            30.0 |           49.8 |              16.1 |             33.1 |
| flat-10k    | 5 vertical jumps              |    151.3 |   156.4 |            78.0 |           87.9 |              31.6 |             35.2 |
| flat-10k    | Sort                          |     31.1 |    31.3 |            22.3 |           34.1 |              10.4 |             15.9 |
| flat-10k    | Filter                        |     30.8 |    31.5 |            12.0 |           17.8 |               5.7 |              8.6 |
| flat-10k    | 25 individual transactions    |     32.0 |    91.3 |            19.4 |          146.3 |              10.8 |             91.7 |
| flat-10k    | 25 updates in one transaction |     12.4 |    21.2 |            11.1 |           15.8 |               6.0 |              9.6 |
| flat-10k    | Destroy                       |     16.4 |    32.2 |             1.6 |            5.5 |               0.9 |              2.8 |
| flat-100k   | Cold page startup             |     40.3 |    52.3 |               — |              — |                 — |                — |
| flat-100k   | Mount                         |     15.3 |    46.1 |            24.6 |           85.5 |              16.1 |             47.0 |
| flat-100k   | 5 vertical jumps              |    136.7 |   153.3 |            97.8 |          113.5 |              32.9 |             37.8 |
| flat-100k   | Sort                          |     31.4 |    76.5 |            36.1 |           96.8 |              25.1 |             77.4 |
| flat-100k   | Filter                        |     31.8 |    37.5 |            31.3 |           57.6 |              16.1 |             38.0 |
| flat-100k   | 25 individual transactions    |     65.0 |   838.0 |            54.7 |          922.6 |              43.2 |            838.6 |
| flat-100k   | 25 updates in one transaction |      8.7 |    51.5 |            11.3 |           68.3 |               6.4 |             52.0 |
| flat-100k   | Destroy                       |     10.5 |     3.0 |             1.5 |            5.0 |               0.8 |              2.5 |
| flat-250k   | Cold page startup             |     41.5 |    52.6 |               — |              — |                 — |                — |
| flat-250k   | Mount                         |     16.9 |    66.3 |            26.5 |          191.9 |              16.2 |             78.2 |
| flat-250k   | 5 vertical jumps              |    137.9 |   154.9 |           128.0 |          159.3 |              38.8 |             44.2 |
| flat-250k   | Sort                          |     64.6 |   201.9 |            61.9 |          223.0 |              50.3 |            202.3 |
| flat-250k   | Filter                        |     32.0 |   105.3 |            46.0 |          125.9 |              32.2 |            105.7 |
| flat-250k   | 25 individual transactions    |     97.6 |  2575.3 |           106.0 |         2676.1 |              93.5 |           2576.0 |
| flat-250k   | 25 updates in one transaction |     30.5 |   131.8 |            14.1 |          152.5 |               8.4 |            133.1 |
| flat-250k   | Destroy                       |     31.9 |    17.4 |             1.8 |            5.1 |               0.9 |              2.6 |
| wide-10k    | Cold page startup             |     47.4 |    51.0 |               — |              — |                 — |                — |
| wide-10k    | Mount                         |     24.0 |    36.1 |            38.5 |           53.3 |              25.4 |             37.2 |
| wide-10k    | 5 vertical jumps              |    151.5 |   162.0 |           104.1 |          112.3 |              52.1 |             48.4 |
| wide-10k    | 4 horizontal jumps            |    131.5 |   131.3 |           111.3 |           80.6 |              52.4 |             35.9 |
| wide-10k    | Sort                          |     30.8 |    31.0 |            26.1 |           38.0 |              14.3 |             21.3 |
| wide-10k    | Filter                        |     30.9 |    31.5 |            17.3 |           24.1 |               8.7 |             10.4 |
| wide-10k    | 25 individual transactions    |     31.3 |   104.8 |            24.7 |          157.6 |              15.6 |            105.4 |
| wide-10k    | 25 updates in one transaction |      8.5 |    18.6 |            13.4 |           21.1 |               9.0 |             13.5 |
| wide-10k    | Destroy                       |     13.0 |    15.1 |             2.1 |            4.7 |               1.2 |              2.6 |
| wrapped-10k | Cold page startup             |     40.1 |    54.4 |               — |              — |                 — |                — |
| wrapped-10k | Mount                         |     19.3 |    57.5 |            27.2 |           71.4 |              14.4 |             38.6 |
| wrapped-10k | 5 vertical jumps              |    151.0 |   148.6 |            72.0 |          111.2 |              29.2 |             42.3 |
| wrapped-10k | Sort                          |     31.3 |    31.3 |            19.3 |           37.7 |               9.4 |             17.6 |
| wrapped-10k | Filter                        |     30.7 |    31.3 |            10.7 |           16.6 |               5.7 |              7.8 |
| wrapped-10k | 25 individual transactions    |     31.1 |    86.2 |            19.1 |          132.6 |              10.8 |             86.5 |
| wrapped-10k | 25 updates in one transaction |     13.6 |    25.0 |            11.1 |           16.4 |               6.0 |             10.3 |
| wrapped-10k | Destroy                       |     16.5 |    32.3 |             1.5 |            3.4 |               0.7 |              2.0 |

## Memory and DOM

| Scenario    | Implementation    | Mounted heap MiB | Mounted heap Δ MiB | Mounted RSS MiB | Mounted RSS Δ MiB | After transactions heap Δ MiB | After destroy heap Δ MiB | Logical rows | Physical row nodes | Cells | DOM elements | Actual row height range px |
| ----------- | ----------------- | ---------------: | -----------------: | --------------: | ----------------: | ----------------------------: | -----------------------: | -----------: | -----------------: | ----: | -----------: | -------------------------: |
| flat-1k     | C2N Table         |              2.7 |                1.1 |           306.6 |              31.2 |                           1.4 |                      0.7 |           30 |                 30 |   240 |          572 |                  36.0–36.0 |
| flat-1k     | AG Grid Community |              4.8 |                2.3 |           316.2 |              34.9 |                           3.2 |                      1.8 |           22 |                 22 |   176 |          443 |                  36.0–36.0 |
| flat-10k    | C2N Table         |              3.6 |                1.1 |           307.6 |              31.1 |                           1.7 |                      0.7 |           30 |                 30 |   240 |          572 |                  36.0–36.0 |
| flat-10k    | AG Grid Community |              7.3 |                3.9 |           320.8 |              38.2 |                           4.8 |                      1.8 |           22 |                 22 |   176 |          443 |                  36.0–36.0 |
| flat-100k   | C2N Table         |             14.5 |                1.1 |           322.4 |              30.3 |                           3.7 |                      0.7 |           30 |                 30 |   240 |          572 |                  36.0–36.0 |
| flat-100k   | AG Grid Community |             34.1 |               19.8 |           352.9 |              55.0 |                          20.5 |                      1.8 |           22 |                 22 |   176 |          443 |                  36.0–36.0 |
| flat-250k   | C2N Table         |             32.7 |                1.1 |           343.3 |              30.4 |                           6.5 |                      0.7 |           30 |                 30 |   240 |          572 |                  36.0–36.0 |
| flat-250k   | AG Grid Community |             78.5 |               46.1 |           405.2 |              86.2 |                          46.7 |                      1.8 |           22 |                 22 |   176 |          443 |                  36.0–36.0 |
| wide-10k    | C2N Table         |             19.0 |                1.8 |           336.6 |              41.5 |                           2.5 |                      0.7 |           30 |                 30 |   420 |         1364 |                  36.0–36.0 |
| wide-10k    | AG Grid Community |             22.6 |                4.5 |           345.1 |              44.1 |                           5.5 |                      2.1 |           22 |                 22 |   264 |          707 |                  36.0–36.0 |
| wrapped-10k | C2N Table         |              3.3 |                0.8 |           305.7 |              28.8 |                           1.4 |                      0.7 |           12 |                 12 |    96 |          266 |                 51.0–153.0 |
| wrapped-10k | AG Grid Community |              7.2 |                3.7 |           329.7 |              46.9 |                           4.4 |                      1.8 |            9 |                  9 |    72 |          331 |                 50.0–152.0 |

Memory is measured after forced garbage collection. Deltas use the loaded-library and generated-dataset baseline; absolute snapshots are in JSON. RSS sums browser-process resident memory and may double-count shared pages. CPU uses cumulative browser process times for processes present at both boundaries; renderer task duration is reported separately. Wall time includes two animation frames and successful rendered-state assertions per operation or jump. Results are hardware-dependent diagnostics, not fixed performance gates.
