# table benchmark

Run at 2026-12-20T18:17:49.881Z · commit `f5b471d70ac36f29524421d5a1199b646a8d379a` (working tree has changes)

Status: complete

darwin 25.6.0 arm64, Apple M4 Pro, 14 logical CPUs, 49152.0 MiB RAM. Chromium 153.0.8010.12, Node v24.24.0.

3 measured samples per implementation and scenario, 1 discarded warmups, 1080 × 600 viewport, CPU slowdown 4×. Values are medians. Raw samples, min/max and p95 are in the JSON report.

## Production bundle size (KiB)

| Implementation           | Initial JS raw | Initial CSS raw | Initial JS gzip | Initial CSS gzip | Initial JS+CSS gzip | Initial JS+CSS Brotli | All reachable JS+CSS gzip |
| ------------------------ | -------------: | --------------: | --------------: | ---------------: | ------------------: | --------------------: | ------------------------: |
| C2N Table 1.0.42         |          201.3 |           345.5 |            60.1 |             28.1 |                88.2 |                  74.1 |                     118.1 |
| AG Grid Community 37.0.0 |          976.7 |             0.2 |           276.7 |              0.2 |               276.8 |                 223.9 |                     276.8 |

Production assets are deduplicated through the Vite manifest. The initial footprint includes runtime dependencies, theme and the same benchmark harness. The total includes reachable lazy chunks. Compression is calculated per file.

## Operation performance (ms)

| Scenario    | Operation                     | C2N wall | AG wall | C2N browser CPU | AG browser CPU | C2N renderer task | AG renderer task |
| ----------- | ----------------------------- | -------: | ------: | --------------: | -------------: | ----------------: | ---------------: |
| flat-250k   | Cold page startup             |     76.4 |    82.2 |               — |              — |                 — |                — |
| flat-250k   | Mount                         |     63.2 |   224.0 |            80.6 |          279.6 |              65.7 |            226.8 |
| flat-250k   | 5 vertical jumps              |    156.7 |   167.5 |           275.2 |          314.6 |             116.8 |            142.7 |
| flat-250k   | Continuous vertical scroll    |   2094.8 |  2111.1 |          2130.5 |         1885.3 |             625.3 |            257.7 |
| flat-250k   | Traced vertical jumps         |    149.3 |   147.4 |           164.5 |          172.8 |              92.4 |            101.9 |
| flat-250k   | Sort                          |    163.4 |   812.9 |           175.1 |          846.0 |             165.0 |            814.2 |
| flat-250k   | Filter                        |    115.6 |   485.9 |           132.7 |          509.8 |             115.7 |            485.9 |
| flat-250k   | 25 individual transactions    |    374.2 | 11111.2 |           393.8 |        11344.3 |             375.3 |          11112.6 |
| flat-250k   | 25 updates in one transaction |     33.0 |   485.4 |            41.6 |          509.3 |              34.5 |            488.1 |
| flat-250k   | Destroy                       |     13.4 |    10.2 |            12.9 |           15.1 |               2.9 |             10.9 |
| wide-10k    | Cold page startup             |     79.0 |    60.9 |               — |              — |                 — |                — |
| wide-10k    | Mount                         |    100.5 |   148.5 |           127.0 |          184.5 |             104.2 |            153.4 |
| wide-10k    | 5 vertical jumps              |    232.5 |   193.4 |           271.0 |          258.3 |             176.5 |            171.8 |
| wide-10k    | Continuous vertical scroll    |   2125.8 |  2113.5 |          1953.2 |         1917.5 |             350.2 |            395.4 |
| wide-10k    | Traced vertical jumps         |    196.8 |   213.2 |           230.9 |          250.2 |             166.6 |            169.2 |
| wide-10k    | 4 horizontal jumps            |    182.5 |   136.7 |           227.4 |          169.5 |             166.1 |            116.9 |
| wide-10k    | Continuous horizontal scroll  |   2101.5 |  2113.0 |          1905.8 |         1940.3 |             387.6 |            438.5 |
| wide-10k    | Traced horizontal jumps       |    184.6 |   128.2 |           223.7 |          166.6 |             170.0 |            111.0 |
| wide-10k    | Sort                          |     45.6 |    65.9 |            56.1 |           85.7 |              48.1 |             67.0 |
| wide-10k    | Filter                        |     27.1 |    31.2 |            36.1 |           44.0 |              26.5 |             31.9 |
| wide-10k    | 25 individual transactions    |     53.0 |   426.2 |            69.9 |          482.3 |              55.5 |            428.4 |
| wide-10k    | 25 updates in one transaction |     32.8 |    48.2 |            42.4 |           62.4 |              34.9 |             50.5 |
| wide-10k    | Destroy                       |     18.6 |    20.8 |            17.7 |           23.2 |               3.8 |              9.7 |
| wrapped-10k | Cold page startup             |     77.7 |    78.0 |               — |              — |                 — |                — |
| wrapped-10k | Mount                         |     55.0 |   157.3 |            71.0 |          194.5 |              58.0 |            152.2 |
| wrapped-10k | 5 vertical jumps              |    159.0 |   167.5 |           198.4 |          235.8 |             101.6 |            146.8 |
| wrapped-10k | Continuous vertical scroll    |   2113.6 |  2112.1 |          1853.7 |         1874.0 |             225.0 |            188.3 |
| wrapped-10k | Traced vertical jumps         |    147.0 |   147.3 |           152.3 |          159.3 |              61.2 |             75.8 |
| wrapped-10k | Sort                          |     35.1 |    46.4 |            58.0 |           63.7 |              36.8 |             48.5 |
| wrapped-10k | Filter                        |     29.2 |    26.3 |            31.9 |           47.3 |              13.2 |             33.3 |
| wrapped-10k | 25 individual transactions    |     33.1 |   344.3 |            44.5 |          383.2 |              30.5 |            346.7 |
| wrapped-10k | 25 updates in one transaction |     34.3 |    32.2 |            37.0 |           50.4 |              19.8 |             33.9 |
| wrapped-10k | Destroy                       |      8.1 |    19.8 |             9.2 |           19.8 |               2.1 |              7.8 |

## Rendering pipeline (ms)

| Scenario    | Operation                    | C2N script | AG script | C2N style | AG style | C2N layout | AG layout |
| ----------- | ---------------------------- | ---------: | --------: | --------: | -------: | ---------: | --------: |
| flat-250k   | Mount                        |        6.0 |       2.7 |       3.2 |     15.2 |       14.2 |      13.6 |
| flat-250k   | 5 vertical jumps             |        0.6 |       3.0 |       8.7 |     14.7 |       20.9 |      11.3 |
| flat-250k   | Continuous vertical scroll   |        4.2 |      66.0 |      23.8 |     25.4 |       42.2 |      25.9 |
| wide-10k    | Mount                        |        5.2 |       2.4 |       6.3 |     20.6 |       19.7 |      13.6 |
| wide-10k    | 5 vertical jumps             |        0.4 |       3.4 |      14.9 |     27.4 |       32.9 |      16.1 |
| wide-10k    | 4 horizontal jumps           |        1.4 |       2.8 |      13.5 |     14.5 |       25.7 |      11.8 |
| wide-10k    | Continuous vertical scroll   |        3.0 |      92.2 |      16.6 |     54.7 |       34.3 |      33.9 |
| wide-10k    | Continuous horizontal scroll |        5.2 |      88.7 |      27.3 |     42.1 |       50.7 |      68.2 |
| wrapped-10k | Mount                        |        6.6 |      14.3 |       3.4 |     18.1 |       13.1 |      14.2 |
| wrapped-10k | 5 vertical jumps             |        1.5 |      28.7 |       5.9 |     16.9 |       19.9 |      19.0 |
| wrapped-10k | Continuous vertical scroll   |       11.6 |      69.4 |      12.2 |     22.4 |       24.7 |      22.4 |

Renderer main-thread durations are Chromium CDP counters. Style and layout are browser work; script includes grid JavaScript and the shared workload driver.

## Continuous scrolling frame pacing

| Scenario    | Axis       | C2N callbacks/s | AG callbacks/s | C2N p95 gap ms | AG p95 gap ms | C2N max gap ms | AG max gap ms | C2N late frames % | AG late frames % |
| ----------- | ---------- | --------------: | -------------: | -------------: | ------------: | -------------: | ------------: | ----------------: | ---------------: |
| flat-250k   | Vertical   |            60.0 |           60.0 |           16.8 |          16.8 |           16.8 |          16.8 |               0.0 |              0.0 |
| wide-10k    | Vertical   |            60.0 |           60.0 |           16.8 |          16.7 |           16.8 |          16.8 |               0.0 |              0.0 |
| wide-10k    | Horizontal |            60.0 |           60.0 |           16.7 |          16.7 |           16.8 |          16.8 |               0.0 |              0.0 |
| wrapped-10k | Vertical   |            60.0 |           60.0 |           16.8 |          16.8 |           16.8 |          16.8 |               0.0 |              0.0 |

Each untraced scroll moves 3,600 CSS pixels over 1.8 seconds. Callback intervals are measured using requestAnimationFrame, with a late gap defined as more than 1.5 times the page’s measured idle cadence. These are frame-pacing observations, not compositor presentation FPS.

## Separate paint and raster traces

| Scenario    | Operation               | C2N paint ms | AG paint ms | C2N paint events | AG paint events | C2N raster ms | AG raster ms | C2N raster events | AG raster events |
| ----------- | ----------------------- | -----------: | ----------: | ---------------: | --------------: | ------------: | -----------: | ----------------: | ---------------: |
| flat-250k   | Traced vertical jumps   |         19.3 |        14.7 |               20 |              36 |          14.3 |         16.2 |               115 |              110 |
| wide-10k    | Traced vertical jumps   |         38.6 |        26.4 |              324 |             303 |          15.7 |         13.8 |               378 |              660 |
| wide-10k    | Traced horizontal jumps |         30.5 |        18.2 |               26 |             123 |          15.8 |         10.9 |               173 |              435 |
| wrapped-10k | Traced vertical jumps   |          8.1 |         9.8 |               12 |              42 |          12.2 |         11.6 |               150 |              120 |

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
| flat-250k   | C2N Table         |             32.7 |                1.1 |           342.7 |              29.5 |                           6.7 |                      0.8 |           30 |                 30 |   240 |          572 |                  36.0–36.0 |
| flat-250k   | AG Grid Community |             78.5 |               46.1 |           405.0 |              84.6 |                          47.0 |                      1.8 |           22 |                 22 |   176 |          443 |                  36.0–36.0 |
| wide-10k    | C2N Table         |             19.0 |                1.9 |           336.2 |              41.4 |                           2.5 |                      0.8 |           30 |                 30 |   420 |         1364 |                  36.0–36.0 |
| wide-10k    | AG Grid Community |             22.6 |                4.5 |           345.2 |              43.8 |                           5.8 |                      2.1 |           22 |                 22 |   264 |          707 |                  36.0–36.0 |
| wrapped-10k | C2N Table         |              3.4 |                0.8 |           304.3 |              28.4 |                           1.6 |                      0.8 |           12 |                 12 |    96 |          266 |                 51.0–153.0 |
| wrapped-10k | AG Grid Community |              7.2 |                3.7 |           329.3 |              46.2 |                           4.6 |                      1.9 |            9 |                  9 |    72 |          331 |                 50.0–152.0 |

Memory is measured after forced garbage collection. Deltas use the loaded-library and generated-dataset baseline; absolute snapshots are in JSON. RSS sums browser-process resident memory and may double-count shared pages. CPU uses cumulative browser process times for processes present at both boundaries; renderer task duration is reported separately. Wall time includes two animation frames and successful rendered-state assertions per operation or jump. Results are hardware-dependent diagnostics, not fixed performance gates.
