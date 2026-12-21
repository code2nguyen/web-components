# Table interaction smoothness

Run at 2026-12-20T18:14:37.445Z · commit `f5b471d70ac36f29524421d5a1199b646a8d379a` (working tree has changes)

Status: complete

darwin 25.6.0 arm64, Apple M4 Pro, Chromium 153.0.8010.12. 1080 × 600 viewport, 4× CPU slowdown. 3 measured repetitions and 1 discarded warmups per grid and scenario.

Each operation has 12 interactions per measured repetition. All interactions use trusted browser wheel, mouse or keyboard events. Latency runs from the event timestamp until the next animation callback after the requested visual state is verified. P95 is calculated from the pooled individual interactions.

## Responsiveness by interaction type

| Scenario    | Operation                    | C2N p50 ms | AG p50 ms | C2N p95 ms | AG p95 ms | C2N worst ms | AG worst ms | C2N late % | AG late % | C2N long-task % | AG long-task % |
| ----------- | ---------------------------- | ---------: | --------: | ---------: | --------: | -----------: | ----------: | ---------: | --------: | --------------: | -------------: |
| flat-250k   | Vertical wheel               |       48.4 |      65.6 |       80.9 |      99.3 |         81.7 |        99.5 |        8.3 |      11.1 |             5.6 |            0.0 |
| flat-250k   | Sort header click            |      148.9 |     664.7 |      213.9 |     848.6 |        214.0 |       848.7 |       66.7 |     100.0 |            66.7 |          100.0 |
| flat-250k   | Apply/change/clear filter    |       31.5 |      65.2 |       48.3 |      82.4 |         48.3 |        82.4 |       13.9 |      66.7 |             2.8 |           66.7 |
| flat-250k   | Hide/show column             |       31.6 |      31.0 |       32.7 |      32.1 |         32.8 |        32.8 |        0.0 |       0.0 |             0.0 |            0.0 |
| flat-250k   | Remove/add column definition |       31.9 |      32.2 |       32.6 |      32.7 |         32.8 |        32.8 |        0.0 |       0.0 |             0.0 |            0.0 |
| flat-250k   | Resize column                |       32.0 |      29.3 |       32.5 |      31.5 |         33.0 |        32.7 |        0.0 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Vertical wheel               |       47.7 |      65.3 |       80.5 |      98.7 |         80.5 |        99.6 |        8.3 |      25.0 |             5.6 |            0.0 |
| wide-10k    | Horizontal wheel             |       47.7 |      65.4 |       49.6 |      82.8 |         49.7 |        82.9 |        0.0 |      13.9 |             0.0 |            0.0 |
| wide-10k    | Sort header click            |       32.0 |      32.8 |       49.0 |      63.3 |         49.0 |        63.9 |        5.6 |      47.2 |             0.0 |           22.2 |
| wide-10k    | Apply/change/clear filter    |       31.1 |      31.1 |       47.3 |      32.8 |         47.6 |        32.9 |        5.6 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Hide/show column             |       31.2 |      29.1 |       32.6 |      31.8 |         47.1 |        32.1 |        2.8 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Remove/add column definition |       31.0 |      31.0 |       32.8 |      32.6 |         33.0 |        32.9 |        0.0 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Resize column                |       31.4 |      27.0 |       33.0 |      31.5 |         33.0 |        32.6 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Vertical wheel               |       48.1 |      64.4 |       64.2 |      65.7 |         80.6 |        66.0 |        8.3 |       0.0 |             2.8 |            0.0 |
| wrapped-10k | Sort header click            |       31.2 |      31.5 |       32.6 |      32.7 |         47.3 |        32.7 |        2.8 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Apply/change/clear filter    |       31.1 |      31.6 |       32.6 |      33.1 |         32.8 |        33.1 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Hide/show column             |       31.1 |      31.3 |       32.6 |      32.7 |         32.8 |        32.7 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Remove/add column definition |       31.1 |      31.9 |       32.5 |      33.0 |         32.7 |        33.1 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Resize column                |       31.1 |      30.0 |       32.5 |      31.6 |         32.8 |        32.7 |        0.0 |       0.0 |             0.0 |            0.0 |

Late % is the share of interactions containing a callback gap greater than 1.5× idle cadence. Long-task % is the share overlapping a main-thread long task (at least 50 ms).

## Frame pacing and recorded Event Timing

| Scenario    | Operation                    | C2N p95 max frame gap ms | AG p95 max frame gap ms | C2N observed Event Timing p95 ms | AG observed Event Timing p95 ms | C2N observed count | AG observed count |
| ----------- | ---------------------------- | -----------------------: | ----------------------: | -------------------------------: | ------------------------------: | -----------------: | ----------------: |
| flat-250k   | Vertical wheel               |                     50.0 |                    33.3 |                                — |                               — |               0/36 |              0/36 |
| flat-250k   | Sort header click            |                    200.0 |                   833.3 |                             24.0 |                               — |              12/36 |              0/36 |
| flat-250k   | Apply/change/clear filter    |                     33.4 |                    66.7 |                             24.0 |                            32.0 |              12/36 |              1/36 |
| flat-250k   | Hide/show column             |                     16.8 |                    16.8 |                             24.0 |                            16.0 |              36/36 |             36/36 |
| flat-250k   | Remove/add column definition |                     16.8 |                    16.8 |                             24.0 |                            32.0 |              36/36 |             32/36 |
| flat-250k   | Resize column                |                     16.8 |                    16.8 |                             24.0 |                            24.0 |              36/36 |             27/36 |
| wide-10k    | Vertical wheel               |                     50.0 |                    33.4 |                                — |                               — |               0/36 |              0/36 |
| wide-10k    | Horizontal wheel             |                     16.8 |                    33.4 |                                — |                               — |               0/36 |              0/36 |
| wide-10k    | Sort header click            |                     33.3 |                    50.0 |                             32.0 |                            32.0 |               1/36 |             11/36 |
| wide-10k    | Apply/change/clear filter    |                     33.3 |                    16.8 |                             32.0 |                            32.0 |              32/36 |             33/36 |
| wide-10k    | Hide/show column             |                     16.8 |                    16.8 |                             32.0 |                            24.0 |              31/36 |             36/36 |
| wide-10k    | Remove/add column definition |                     16.8 |                    16.8 |                             32.0 |                            24.0 |              30/36 |             36/36 |
| wide-10k    | Resize column                |                     16.8 |                    16.7 |                             32.0 |                            32.0 |              36/36 |              2/36 |
| wrapped-10k | Vertical wheel               |                     33.4 |                    16.8 |                                — |                               — |               0/36 |              0/36 |
| wrapped-10k | Sort header click            |                     16.8 |                    16.8 |                             32.0 |                            32.0 |              35/36 |             30/36 |
| wrapped-10k | Apply/change/clear filter    |                     16.7 |                    16.8 |                             24.0 |                            24.0 |              36/36 |             36/36 |
| wrapped-10k | Hide/show column             |                     16.8 |                    16.8 |                             24.0 |                            16.0 |              36/36 |             36/36 |
| wrapped-10k | Remove/add column definition |                     16.8 |                    16.8 |                             24.0 |                            24.0 |              36/36 |             36/36 |
| wrapped-10k | Resize column                |                     16.8 |                    16.8 |                             24.0 |                            16.0 |              36/36 |             36/36 |

Event Timing observations are thresholded by Chromium at 16 ms. Missing entries, including wheel events, remain absent, so the recorded-only p95 describes observed events. The verified-frame latency is the primary comparison across every interaction.

## Individual action latency (ms)

| Scenario    | Action             | C2N p50 | AG p50 | C2N p95 | AG p95 |
| ----------- | ------------------ | ------: | -----: | ------: | -----: |
| flat-250k   | Scroll down        |    48.3 |   65.1 |    81.7 |   82.4 |
| flat-250k   | Scroll up          |    48.4 |   65.8 |    49.6 |   99.5 |
| flat-250k   | Sort asc           |   148.9 |  664.7 |   198.5 |  698.8 |
| flat-250k   | Sort desc          |   181.6 |  815.6 |   214.0 |  848.7 |
| flat-250k   | Clear sort         |    31.7 |   48.7 |    32.6 |   49.4 |
| flat-250k   | Filter score ≥ 25% |    31.8 |   82.1 |    48.3 |   82.4 |
| flat-250k   | Filter score ≥ 75% |    31.7 |   65.2 |    48.3 |   66.1 |
| flat-250k   | Clear filter       |    31.2 |   32.2 |    32.6 |   32.8 |
| flat-250k   | Hide column        |    31.6 |   31.0 |    32.6 |   32.8 |
| flat-250k   | Show column        |    31.6 |   31.1 |    32.8 |   32.0 |
| flat-250k   | Remove column      |    31.7 |   32.1 |    32.8 |   32.7 |
| flat-250k   | Add column         |    31.9 |   32.2 |    32.6 |   32.8 |
| flat-250k   | Expand column      |    32.1 |   29.6 |    32.5 |   32.7 |
| flat-250k   | Restore width      |    31.8 |   28.6 |    33.0 |   30.3 |
| wide-10k    | Scroll down        |    47.5 |   65.1 |    80.5 |   82.3 |
| wide-10k    | Scroll up          |    47.8 |   65.6 |    49.1 |   99.6 |
| wide-10k    | Scroll right       |    47.8 |   65.5 |    49.0 |   82.9 |
| wide-10k    | Scroll left        |    47.7 |   65.2 |    49.7 |   81.2 |
| wide-10k    | Sort asc           |    31.8 |   47.3 |    49.0 |   63.9 |
| wide-10k    | Sort desc          |    32.0 |   47.3 |    32.7 |   63.3 |
| wide-10k    | Clear sort         |    32.4 |   31.5 |    32.8 |   32.4 |
| wide-10k    | Filter score ≥ 25% |    31.2 |   31.5 |    32.3 |   32.9 |
| wide-10k    | Filter score ≥ 75% |    31.4 |   31.4 |    47.6 |   32.8 |
| wide-10k    | Clear filter       |    30.9 |   31.0 |    32.4 |   32.4 |
| wide-10k    | Hide column        |    31.2 |   29.0 |    32.6 |   32.1 |
| wide-10k    | Show column        |    31.3 |   29.2 |    47.1 |   31.2 |
| wide-10k    | Remove column      |    31.1 |   31.0 |    32.8 |   32.9 |
| wide-10k    | Add column         |    30.8 |   31.1 |    33.0 |   32.6 |
| wide-10k    | Expand column      |    31.8 |   27.0 |    33.0 |   32.6 |
| wide-10k    | Restore width      |    31.0 |   26.9 |    33.0 |   28.1 |
| wrapped-10k | Scroll down        |    48.0 |   64.3 |    80.6 |   66.0 |
| wrapped-10k | Scroll up          |    48.2 |   64.5 |    49.0 |   65.6 |
| wrapped-10k | Sort asc           |    31.3 |   31.6 |    47.3 |   32.7 |
| wrapped-10k | Sort desc          |    31.1 |   31.3 |    32.2 |   32.4 |
| wrapped-10k | Clear sort         |    31.3 |   31.4 |    32.6 |   32.7 |
| wrapped-10k | Filter score ≥ 25% |    31.1 |   31.9 |    32.8 |   33.0 |
| wrapped-10k | Filter score ≥ 75% |    31.0 |   31.5 |    32.3 |   33.1 |
| wrapped-10k | Clear filter       |    31.3 |   31.8 |    32.6 |   33.1 |
| wrapped-10k | Hide column        |    31.1 |   31.1 |    32.8 |   32.6 |
| wrapped-10k | Show column        |    31.0 |   31.3 |    32.5 |   32.7 |
| wrapped-10k | Remove column      |    31.1 |   31.8 |    32.5 |   33.0 |
| wrapped-10k | Add column         |    31.2 |   32.5 |    32.7 |   33.1 |
| wrapped-10k | Expand column      |    31.1 |   30.5 |    32.2 |   32.7 |
| wrapped-10k | Restore width      |    31.1 |   29.5 |    32.8 |   31.2 |

Scroll uses the physical viewport wheel events, sorting clicks each grid’s own score header, and the same trusted keyboard commands drive public filtering and column APIs. A visible-state assertion checks each update, including sorted cell text, filtered row count and first row, column presence and width. The filter and column commands measure the grid response following an application action. Popup opening, input debounce and external toolbar rendering are separate UI workloads. This is a controlled laboratory interaction comparison; field INP depends on real application usage and devices.
