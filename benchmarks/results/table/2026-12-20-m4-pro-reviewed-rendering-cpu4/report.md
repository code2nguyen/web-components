# table benchmark

Run at 2026-12-20T20:15:00.879Z · commit `69f516b73e1212d3804dd3c1085a87454d54597c`

Status: complete

darwin 25.6.0 arm64, Apple M4 Pro, 14 logical CPUs, 49152.0 MiB RAM. Chromium 153.0.8010.12, Node v24.24.0.

3 measured samples per implementation and scenario, 1 discarded warmups, 1080 × 600 viewport, CPU slowdown 4×. Values are medians. Raw samples, min/max and p95 are in the JSON report.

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
| flat-250k   | Cold page startup             |     77.4 |    79.0 |               — |              — |                 — |                — |
| flat-250k   | Mount                         |     59.1 |   221.8 |            72.9 |          277.9 |              61.2 |            224.8 |
| flat-250k   | 5 vertical jumps              |    158.0 |   165.3 |           263.7 |          311.3 |             122.8 |            138.4 |
| flat-250k   | Continuous vertical scroll    |   2108.4 |  2111.8 |          2071.5 |         1878.1 |             508.2 |            224.1 |
| flat-250k   | Traced vertical jumps         |    147.3 |   147.6 |           163.9 |          172.5 |              92.2 |            104.6 |
| flat-250k   | Sort                          |    161.4 |   790.4 |           173.5 |          821.9 |             161.4 |            790.7 |
| flat-250k   | Filter                        |    101.3 |   478.3 |           107.3 |          500.9 |              92.3 |            479.3 |
| flat-250k   | 25 individual transactions    |    350.3 | 11107.1 |           374.5 |        11341.1 |             351.7 |          11108.5 |
| flat-250k   | 25 updates in one transaction |     32.1 |   471.0 |            38.2 |          487.5 |              31.8 |            472.1 |
| flat-250k   | Destroy                       |      8.8 |    17.7 |             9.4 |           20.8 |               2.6 |             10.9 |
| wide-10k    | Cold page startup             |     76.5 |    78.9 |               — |              — |                 — |                — |
| wide-10k    | Mount                         |     93.7 |   147.5 |           115.0 |          180.4 |              97.0 |            150.4 |
| wide-10k    | 5 vertical jumps              |    228.2 |   194.8 |           265.1 |          261.6 |             170.1 |            171.6 |
| wide-10k    | Continuous vertical scroll    |   2107.6 |  2111.6 |          1943.0 |         1891.3 |             393.1 |            341.6 |
| wide-10k    | Traced vertical jumps         |    181.6 |   213.3 |           218.9 |          242.7 |             164.7 |            162.9 |
| wide-10k    | 4 horizontal jumps            |    132.2 |   141.0 |           173.7 |          172.2 |             122.4 |            116.9 |
| wide-10k    | Continuous horizontal scroll  |   2083.4 |  2114.1 |          1871.8 |         1947.8 |             343.4 |            441.7 |
| wide-10k    | Traced horizontal jumps       |    147.3 |   127.8 |           175.5 |          164.0 |             133.8 |            109.7 |
| wide-10k    | Sort                          |     44.5 |    66.7 |            72.4 |           83.6 |              46.2 |             67.5 |
| wide-10k    | Filter                        |     36.2 |    31.1 |            45.1 |           43.5 |              26.8 |             31.4 |
| wide-10k    | 25 individual transactions    |     46.4 |   425.6 |            53.6 |          479.6 |              47.4 |            427.5 |
| wide-10k    | 25 updates in one transaction |     30.5 |    48.9 |            36.6 |           59.7 |              31.0 |             50.9 |
| wide-10k    | Destroy                       |     23.9 |    24.3 |            21.4 |           25.2 |               3.5 |             10.0 |
| wrapped-10k | Cold page startup             |     77.0 |    79.1 |               — |              — |                 — |                — |
| wrapped-10k | Mount                         |     56.2 |   159.6 |            71.5 |          195.0 |              57.9 |            151.4 |
| wrapped-10k | 5 vertical jumps              |    160.5 |   186.9 |           195.7 |          253.0 |             101.2 |            158.2 |
| wrapped-10k | Continuous vertical scroll    |   2112.2 |  2112.6 |          1844.3 |         1858.5 |             217.7 |            186.7 |
| wrapped-10k | Traced vertical jumps         |    148.1 |   145.2 |           164.3 |          151.6 |              65.4 |             58.9 |
| wrapped-10k | Sort                          |     29.8 |    45.4 |            36.6 |           57.9 |              22.8 |             46.0 |
| wrapped-10k | Filter                        |     29.9 |    32.0 |            30.7 |           43.5 |               9.5 |             25.7 |
| wrapped-10k | 25 individual transactions    |     29.6 |   313.4 |            35.4 |          359.3 |              26.5 |            314.4 |
| wrapped-10k | 25 updates in one transaction |     19.0 |    37.0 |            25.7 |           56.5 |              18.9 |             38.2 |
| wrapped-10k | Destroy                       |      7.5 |    20.9 |             8.3 |           20.7 |               2.1 |              7.8 |

## Rendering pipeline (ms)

| Scenario    | Operation                    | C2N script | AG script | C2N style | AG style | C2N layout | AG layout |
| ----------- | ---------------------------- | ---------: | --------: | --------: | -------: | ---------: | --------: |
| flat-250k   | Mount                        |        7.2 |       3.1 |       3.4 |     18.3 |       13.9 |      13.6 |
| flat-250k   | 5 vertical jumps             |        0.4 |       2.4 |       8.5 |     13.5 |       20.8 |      10.1 |
| flat-250k   | Continuous vertical scroll   |        7.0 |      49.7 |      15.7 |     22.1 |       72.5 |      27.1 |
| wide-10k    | Mount                        |        5.8 |       2.0 |       5.5 |     19.9 |       19.5 |      14.4 |
| wide-10k    | 5 vertical jumps             |        1.0 |       5.3 |      13.4 |     26.1 |       33.3 |      16.3 |
| wide-10k    | 4 horizontal jumps           |        0.9 |       1.9 |       9.7 |     14.3 |       21.8 |      12.5 |
| wide-10k    | Continuous vertical scroll   |        3.5 |      75.3 |      16.5 |     48.5 |       59.0 |      32.9 |
| wide-10k    | Continuous horizontal scroll |        7.2 |      96.8 |      22.5 |     41.2 |       48.6 |      70.2 |
| wrapped-10k | Mount                        |        7.2 |      16.4 |       2.6 |     17.8 |       13.7 |      16.3 |
| wrapped-10k | 5 vertical jumps             |        1.7 |      29.9 |       6.5 |     19.3 |       22.5 |      22.5 |
| wrapped-10k | Continuous vertical scroll   |       12.1 |      70.1 |       8.5 |     22.2 |       38.7 |      20.7 |

Renderer main-thread durations are Chromium CDP counters. Style and layout are browser work; script includes grid JavaScript and the shared workload driver.

## Continuous scrolling frame pacing

| Scenario    | Axis       | C2N callbacks/s | AG callbacks/s | C2N p95 gap ms | AG p95 gap ms | C2N max gap ms | AG max gap ms | C2N late frames % | AG late frames % |
| ----------- | ---------- | --------------: | -------------: | -------------: | ------------: | -------------: | ------------: | ----------------: | ---------------: |
| flat-250k   | Vertical   |            60.0 |           60.0 |           16.7 |          16.8 |           16.8 |          16.8 |               0.0 |              0.0 |
| wide-10k    | Vertical   |            60.0 |           60.0 |           16.7 |          16.8 |           16.8 |          16.8 |               0.0 |              0.0 |
| wide-10k    | Horizontal |            60.0 |           60.0 |           16.7 |          16.8 |           16.8 |          16.8 |               0.0 |              0.0 |
| wrapped-10k | Vertical   |            60.0 |           60.0 |           16.7 |          16.7 |           16.8 |          16.8 |               0.0 |              0.0 |

Each untraced scroll moves 3,600 CSS pixels over 1.8 seconds. Callback intervals are measured using requestAnimationFrame, with a late gap defined as more than 1.5 times the page’s measured idle cadence. These are frame-pacing observations, not compositor presentation FPS.

## Separate paint and raster traces

| Scenario    | Operation               | C2N paint ms | AG paint ms | C2N paint events | AG paint events | C2N raster ms | AG raster ms | C2N raster events | AG raster events |
| ----------- | ----------------------- | -----------: | ----------: | ---------------: | --------------: | ------------: | -----------: | ----------------: | ---------------: |
| flat-250k   | Traced vertical jumps   |         16.7 |        11.9 |               20 |              36 |          15.7 |         16.0 |               107 |              110 |
| wide-10k    | Traced vertical jumps   |         36.9 |        23.9 |              312 |             303 |          19.1 |         13.2 |               378 |              660 |
| wide-10k    | Traced horizontal jumps |         27.7 |        18.2 |               26 |             123 |          16.9 |         10.8 |               173 |              446 |
| wrapped-10k | Traced vertical jumps   |          9.6 |         6.6 |               12 |              35 |          11.0 |          8.1 |               150 |              115 |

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
| flat-250k   | C2N Table         |             32.5 |                1.0 |           341.6 |              28.9 |                           6.6 |                      0.8 |           24 |                 24 |   192 |          470 |                  36.0–36.0 |
| flat-250k   | AG Grid Community |             78.5 |               46.1 |           404.4 |              84.7 |                          47.0 |                      1.8 |           22 |                 22 |   176 |          443 |                  36.0–36.0 |
| wide-10k    | C2N Table         |             18.8 |                1.7 |           334.3 |              39.7 |                           2.4 |                      0.8 |           24 |                 24 |   336 |         1190 |                  36.0–36.0 |
| wide-10k    | AG Grid Community |             22.6 |                4.5 |           345.0 |              43.4 |                           5.8 |                      2.1 |           22 |                 22 |   264 |          707 |                  36.0–36.0 |
| wrapped-10k | C2N Table         |              3.4 |                0.8 |           304.7 |              28.5 |                           1.6 |                      0.8 |           12 |                 12 |    96 |          266 |                 51.0–153.0 |
| wrapped-10k | AG Grid Community |              7.2 |                3.7 |           329.0 |              46.2 |                           4.6 |                      1.9 |            9 |                  9 |    72 |          331 |                 50.0–152.0 |

Memory is measured after forced garbage collection. Deltas use the loaded-library and generated-dataset baseline; absolute snapshots are in JSON. RSS sums browser-process resident memory and may double-count shared pages. CPU uses cumulative browser process times for processes present at both boundaries; renderer task duration is reported separately. Wall time includes two animation frames and successful rendered-state assertions per operation or jump. Results are hardware-dependent diagnostics, not fixed performance gates.
