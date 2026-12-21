# Table interaction smoothness

Run at 2026-12-20T17:11:20.397Z · commit `f5b471d70ac36f29524421d5a1199b646a8d379a` (working tree has changes)

Status: complete

darwin 25.6.0 arm64, Apple M4 Pro, Chromium 153.0.8010.12. 1080 × 600 viewport, 4× CPU slowdown. 3 measured repetitions and 1 discarded warmups per grid and scenario.

Each operation has 12 interactions per measured repetition. All interactions use trusted browser wheel, mouse or keyboard events. Latency runs from the event timestamp until the next animation callback after the requested visual state is verified. P95 is calculated from the pooled individual interactions.

## Responsiveness by interaction type

| Scenario    | Operation                    | C2N p50 ms | AG p50 ms | C2N p95 ms | AG p95 ms | C2N worst ms | AG worst ms | C2N late % | AG late % | C2N long-task % | AG long-task % |
| ----------- | ---------------------------- | ---------: | --------: | ---------: | --------: | -----------: | ----------: | ---------: | --------: | --------------: | -------------: |
| flat-250k   | Vertical wheel               |       48.8 |      65.2 |       81.0 |      82.5 |         82.2 |        82.6 |        8.3 |       8.3 |             5.6 |            0.0 |
| flat-250k   | Sort header click            |      148.8 |     647.4 |      166.0 |     946.9 |        166.0 |       949.2 |       66.7 |     100.0 |            66.7 |          100.0 |
| flat-250k   | Apply/change/clear filter    |       32.1 |      65.0 |       49.3 |      82.3 |         49.5 |        96.9 |       19.4 |      69.4 |             0.0 |           66.7 |
| flat-250k   | Hide/show column             |       31.8 |      30.0 |       32.6 |      31.6 |         32.9 |        31.9 |        0.0 |       0.0 |             0.0 |            0.0 |
| flat-250k   | Remove/add column definition |       32.0 |      31.6 |       32.8 |      32.8 |         32.9 |        32.9 |        0.0 |       0.0 |             0.0 |            0.0 |
| flat-250k   | Resize column                |       31.9 |      28.0 |       32.8 |      31.0 |         33.0 |        31.9 |        0.0 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Vertical wheel               |       48.8 |      65.4 |       80.6 |      97.6 |         82.6 |        99.3 |        8.3 |      25.0 |             5.6 |            0.0 |
| wide-10k    | Horizontal wheel             |       48.7 |      65.3 |       49.6 |      81.0 |         49.6 |        81.7 |        0.0 |      11.1 |             0.0 |            0.0 |
| wide-10k    | Sort header click            |       32.0 |      32.3 |       47.7 |      49.3 |         49.3 |        49.4 |       11.1 |      36.1 |             0.0 |           13.9 |
| wide-10k    | Apply/change/clear filter    |       32.0 |      31.1 |       32.8 |      32.5 |         32.9 |        47.3 |        0.0 |       2.8 |             0.0 |            0.0 |
| wide-10k    | Hide/show column             |       32.1 |      29.1 |       48.4 |      30.6 |         49.2 |        31.5 |        5.6 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Remove/add column definition |       32.1 |      31.2 |       46.8 |      32.7 |         48.8 |        32.8 |        5.6 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Resize column                |       31.6 |      26.5 |       48.5 |      30.7 |         49.2 |        31.3 |        8.3 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Vertical wheel               |       48.9 |      65.1 |       64.6 |      66.2 |         64.7 |        81.7 |        8.3 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Sort header click            |       32.1 |      31.7 |       32.7 |      32.8 |         32.8 |        48.4 |        0.0 |       2.8 |             0.0 |            2.8 |
| wrapped-10k | Apply/change/clear filter    |       32.0 |      32.3 |       32.7 |      33.0 |         32.8 |        33.1 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Hide/show column             |       31.8 |      31.1 |       32.6 |      32.6 |         32.9 |        32.6 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Remove/add column definition |       31.6 |      31.3 |       32.6 |      32.8 |         32.8 |        32.9 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Resize column                |       32.0 |      30.2 |       32.6 |      31.7 |         32.7 |        32.6 |        0.0 |       0.0 |             0.0 |            0.0 |

Late % is the share of interactions containing a callback gap greater than 1.5× idle cadence. Long-task % is the share overlapping a main-thread long task (at least 50 ms).

## Frame pacing and recorded Event Timing

| Scenario    | Operation                    | C2N p95 max frame gap ms | AG p95 max frame gap ms | C2N observed Event Timing p95 ms | AG observed Event Timing p95 ms | C2N observed count | AG observed count |
| ----------- | ---------------------------- | -----------------------: | ----------------------: | -------------------------------: | ------------------------------: | -----------------: | ----------------: |
| flat-250k   | Vertical wheel               |                     50.0 |                    33.3 |                                — |                               — |               0/36 |              0/36 |
| flat-250k   | Sort header click            |                    150.0 |                   933.2 |                             24.0 |                               — |              12/36 |              0/36 |
| flat-250k   | Apply/change/clear filter    |                     33.4 |                    66.8 |                             24.0 |                            32.0 |              12/36 |              1/36 |
| flat-250k   | Hide/show column             |                     16.8 |                    16.8 |                             24.0 |                            16.0 |              36/36 |             36/36 |
| flat-250k   | Remove/add column definition |                     16.8 |                    16.8 |                             24.0 |                            32.0 |              36/36 |             32/36 |
| flat-250k   | Resize column                |                     16.8 |                    16.8 |                             24.0 |                            24.0 |              36/36 |             28/36 |
| wide-10k    | Vertical wheel               |                     50.0 |                    33.4 |                                — |                               — |               0/36 |              0/36 |
| wide-10k    | Horizontal wheel             |                     16.8 |                    33.4 |                                — |                               — |               0/36 |              0/36 |
| wide-10k    | Sort header click            |                     33.4 |                    33.4 |                                — |                            32.0 |               0/36 |             12/36 |
| wide-10k    | Apply/change/clear filter    |                     16.8 |                    16.8 |                             32.0 |                            32.0 |              30/36 |             31/36 |
| wide-10k    | Hide/show column             |                     33.4 |                    16.7 |                             32.0 |                            24.0 |              30/36 |             32/36 |
| wide-10k    | Remove/add column definition |                     33.3 |                    16.8 |                             32.0 |                            24.0 |              27/36 |             35/36 |
| wide-10k    | Resize column                |                     33.3 |                    16.7 |                             32.0 |                            32.0 |              12/36 |              3/36 |
| wrapped-10k | Vertical wheel               |                     33.4 |                    16.8 |                                — |                               — |               0/36 |              0/36 |
| wrapped-10k | Sort header click            |                     16.8 |                    16.8 |                             32.0 |                            32.0 |              36/36 |             29/36 |
| wrapped-10k | Apply/change/clear filter    |                     16.8 |                    16.8 |                             24.0 |                            24.0 |              36/36 |             36/36 |
| wrapped-10k | Hide/show column             |                     16.7 |                    16.7 |                             24.0 |                            16.0 |              36/36 |             36/36 |
| wrapped-10k | Remove/add column definition |                     16.8 |                    16.8 |                             24.0 |                            16.0 |              36/36 |             36/36 |
| wrapped-10k | Resize column                |                     16.8 |                    16.8 |                             24.0 |                            16.0 |              36/36 |             36/36 |

Event Timing observations are thresholded by Chromium at 16 ms. Missing entries, including wheel events, remain absent, so the recorded-only p95 describes observed events. The verified-frame latency is the primary comparison across every interaction.

## Individual action latency (ms)

| Scenario    | Action             | C2N p50 | AG p50 | C2N p95 | AG p95 |
| ----------- | ------------------ | ------: | -----: | ------: | -----: |
| flat-250k   | Scroll down        |    48.0 |   64.9 |    82.2 |   82.5 |
| flat-250k   | Scroll up          |    48.8 |   65.5 |    49.3 |   82.6 |
| flat-250k   | Sort asc           |   148.8 |  647.4 |   165.8 |  764.0 |
| flat-250k   | Sort desc          |   164.7 |  806.0 |   166.0 |  949.2 |
| flat-250k   | Clear sort         |    32.5 |   47.5 |    33.0 |   62.4 |
| flat-250k   | Filter score ≥ 25% |    31.9 |   80.5 |    49.5 |   82.3 |
| flat-250k   | Filter score ≥ 75% |    32.4 |   65.2 |    49.3 |   96.9 |
| flat-250k   | Clear filter       |    32.0 |   31.6 |    32.7 |   41.4 |
| flat-250k   | Hide column        |    31.9 |   30.0 |    32.9 |   31.9 |
| flat-250k   | Show column        |    31.3 |   30.0 |    32.6 |   31.6 |
| flat-250k   | Remove column      |    32.2 |   31.2 |    32.8 |   32.9 |
| flat-250k   | Add column         |    31.9 |   31.9 |    32.9 |   32.8 |
| flat-250k   | Expand column      |    31.9 |   28.3 |    33.0 |   31.9 |
| flat-250k   | Restore width      |    31.9 |   27.8 |    32.8 |   29.9 |
| wide-10k    | Scroll down        |    49.0 |   65.3 |    82.6 |   82.5 |
| wide-10k    | Scroll up          |    48.4 |   65.4 |    49.6 |   99.3 |
| wide-10k    | Scroll right       |    48.7 |   65.4 |    49.6 |   81.7 |
| wide-10k    | Scroll left        |    48.6 |   65.2 |    49.6 |   66.1 |
| wide-10k    | Sort asc           |    32.3 |   39.8 |    49.3 |   49.1 |
| wide-10k    | Sort desc          |    31.8 |   47.3 |    32.9 |   49.4 |
| wide-10k    | Clear sort         |    32.1 |   31.1 |    32.7 |   32.8 |
| wide-10k    | Filter score ≥ 25% |    32.0 |   31.3 |    32.8 |   32.5 |
| wide-10k    | Filter score ≥ 75% |    31.8 |   31.3 |    32.9 |   47.3 |
| wide-10k    | Clear filter       |    32.0 |   31.1 |    32.7 |   32.1 |
| wide-10k    | Hide column        |    32.0 |   28.9 |    32.9 |   31.5 |
| wide-10k    | Show column        |    32.3 |   29.4 |    49.2 |   30.1 |
| wide-10k    | Remove column      |    32.1 |   31.4 |    32.9 |   32.7 |
| wide-10k    | Add column         |    31.9 |   31.2 |    48.8 |   32.8 |
| wide-10k    | Expand column      |    31.7 |   26.5 |    47.6 |   31.3 |
| wide-10k    | Restore width      |    31.6 |   26.4 |    49.2 |   27.9 |
| wrapped-10k | Scroll down        |    49.0 |   64.5 |    64.7 |   66.2 |
| wrapped-10k | Scroll up          |    48.7 |   65.2 |    49.5 |   81.7 |
| wrapped-10k | Sort asc           |    31.8 |   31.2 |    32.8 |   48.4 |
| wrapped-10k | Sort desc          |    32.3 |   32.0 |    32.6 |   32.7 |
| wrapped-10k | Clear sort         |    31.8 |   31.5 |    32.7 |   32.8 |
| wrapped-10k | Filter score ≥ 25% |    32.3 |   32.2 |    32.8 |   33.0 |
| wrapped-10k | Filter score ≥ 75% |    31.9 |   32.6 |    32.3 |   33.1 |
| wrapped-10k | Clear filter       |    32.0 |   32.1 |    32.5 |   32.7 |
| wrapped-10k | Hide column        |    31.8 |   31.3 |    32.9 |   32.6 |
| wrapped-10k | Show column        |    31.7 |   31.0 |    32.6 |   32.5 |
| wrapped-10k | Remove column      |    31.2 |   31.7 |    32.3 |   32.9 |
| wrapped-10k | Add column         |    31.8 |   31.2 |    32.8 |   32.8 |
| wrapped-10k | Expand column      |    32.2 |   30.4 |    32.7 |   32.6 |
| wrapped-10k | Restore width      |    31.7 |   30.1 |    32.6 |   31.5 |

Scroll uses the physical viewport wheel events, sorting clicks each grid’s own score header, and the same trusted keyboard commands drive public filtering and column APIs. A visible-state assertion checks each update, including sorted cell text, filtered row count and first row, column presence and width. The filter and column commands measure the grid response following an application action. Popup opening, input debounce and external toolbar rendering are separate UI workloads. This is a controlled laboratory interaction comparison; field INP depends on real application usage and devices.
