# Table interaction smoothness

Run at 2026-12-20T18:54:50.086Z · commit `f5b471d70ac36f29524421d5a1199b646a8d379a` (working tree has changes)

Status: complete

darwin 25.6.0 arm64, Apple M4 Pro, Chromium 153.0.8010.12. 1080 × 600 viewport, 4× CPU slowdown. 3 measured repetitions and 1 discarded warmups per grid and scenario.

Each operation has 12 interactions per measured repetition. All interactions use trusted browser wheel, mouse or keyboard events. Latency runs from the event timestamp until the next animation callback after the requested visual state is verified. P95 is calculated from the pooled individual interactions.

## Responsiveness by interaction type

| Scenario    | Operation                    | C2N p50 ms | AG p50 ms | C2N p95 ms | AG p95 ms | C2N worst ms | AG worst ms | C2N late % | AG late % | C2N long-task % | AG long-task % |
| ----------- | ---------------------------- | ---------: | --------: | ---------: | --------: | -----------: | ----------: | ---------: | --------: | --------------: | -------------: |
| flat-250k   | Vertical wheel               |       47.8 |      64.5 |       81.9 |      82.1 |         82.3 |        97.7 |        8.3 |      11.1 |             8.3 |            0.0 |
| flat-250k   | Sort header click            |      148.7 |     648.1 |      197.9 |     829.9 |        215.6 |       830.4 |       66.7 |     100.0 |            66.7 |          100.0 |
| flat-250k   | Apply/change/clear filter    |       31.0 |      64.5 |       32.6 |      89.7 |         32.9 |       114.9 |        0.0 |      66.7 |             0.0 |           66.7 |
| flat-250k   | Hide/show column             |       31.9 |      30.2 |       32.8 |      32.2 |         32.9 |        32.4 |        0.0 |       0.0 |             0.0 |            0.0 |
| flat-250k   | Remove/add column definition |       31.6 |      31.4 |       33.0 |      32.9 |         33.1 |        33.0 |        0.0 |       0.0 |             0.0 |            0.0 |
| flat-250k   | Resize column                |       32.1 |      28.2 |       33.0 |      31.7 |         33.0 |        31.9 |        0.0 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Vertical wheel               |       48.5 |      64.6 |       80.8 |      98.5 |         81.6 |        99.0 |        8.3 |      25.0 |             5.6 |            0.0 |
| wide-10k    | Horizontal wheel             |       48.2 |      65.3 |       49.1 |      82.3 |         49.2 |        82.6 |        0.0 |      22.2 |             0.0 |            0.0 |
| wide-10k    | Sort header click            |       31.8 |      32.8 |       32.9 |      49.0 |         48.8 |        49.1 |        2.8 |      44.4 |             0.0 |           16.7 |
| wide-10k    | Apply/change/clear filter    |       31.5 |      31.7 |       32.8 |      32.6 |         32.9 |        32.9 |        0.0 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Hide/show column             |       31.6 |      29.3 |       32.8 |      32.5 |         32.9 |        32.7 |        0.0 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Remove/add column definition |       31.8 |      31.2 |       32.8 |      32.7 |         32.9 |        32.8 |        0.0 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Resize column                |       31.6 |      27.1 |       32.7 |      31.9 |         32.7 |        32.4 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Vertical wheel               |       48.0 |      64.9 |       64.2 |      66.2 |         66.0 |        81.3 |        8.3 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Sort header click            |       31.1 |      31.5 |       32.8 |      32.2 |         33.0 |        32.5 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Apply/change/clear filter    |       31.4 |      31.4 |       32.9 |      32.4 |         32.9 |        32.7 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Hide/show column             |       31.5 |      31.0 |       32.8 |      32.1 |         32.9 |        32.5 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Remove/add column definition |       31.3 |      31.4 |       32.6 |      32.2 |         32.8 |        32.4 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Resize column                |       31.1 |      29.7 |       32.8 |      31.6 |         32.8 |        31.9 |        0.0 |       0.0 |             0.0 |            0.0 |

Late % is the share of interactions containing a callback gap greater than 1.5× idle cadence. Long-task % is the share overlapping a main-thread long task (at least 50 ms).

## Frame pacing and recorded Event Timing

| Scenario    | Operation                    | C2N p95 max frame gap ms | AG p95 max frame gap ms | C2N observed Event Timing p95 ms | AG observed Event Timing p95 ms | C2N observed count | AG observed count |
| ----------- | ---------------------------- | -----------------------: | ----------------------: | -------------------------------: | ------------------------------: | -----------------: | ----------------: |
| flat-250k   | Vertical wheel               |                     50.1 |                    33.3 |                                — |                               — |               0/36 |              0/36 |
| flat-250k   | Sort header click            |                    183.3 |                   816.6 |                             24.0 |                               — |              12/36 |              0/36 |
| flat-250k   | Apply/change/clear filter    |                     16.8 |                    83.4 |                             24.0 |                               — |              36/36 |              0/36 |
| flat-250k   | Hide/show column             |                     16.8 |                    16.8 |                             24.0 |                            24.0 |              36/36 |             36/36 |
| flat-250k   | Remove/add column definition |                     16.8 |                    16.7 |                             24.0 |                            32.0 |              36/36 |             33/36 |
| flat-250k   | Resize column                |                     16.8 |                    16.8 |                             24.0 |                            24.0 |              36/36 |             28/36 |
| wide-10k    | Vertical wheel               |                     50.0 |                    33.4 |                                — |                               — |               0/36 |              0/36 |
| wide-10k    | Horizontal wheel             |                     16.8 |                    33.4 |                                — |                               — |               0/36 |              0/36 |
| wide-10k    | Sort header click            |                     16.8 |                    33.4 |                             32.0 |                            32.0 |              12/36 |             12/36 |
| wide-10k    | Apply/change/clear filter    |                     16.8 |                    16.8 |                             32.0 |                            32.0 |              35/36 |             33/36 |
| wide-10k    | Hide/show column             |                     16.7 |                    16.8 |                             32.0 |                            24.0 |              36/36 |             36/36 |
| wide-10k    | Remove/add column definition |                     16.7 |                    16.8 |                             32.0 |                            24.0 |              36/36 |             36/36 |
| wide-10k    | Resize column                |                     16.8 |                    16.8 |                             24.0 |                            32.0 |              36/36 |              3/36 |
| wrapped-10k | Vertical wheel               |                     33.3 |                    16.8 |                                — |                               — |               0/36 |              0/36 |
| wrapped-10k | Sort header click            |                     16.8 |                    16.8 |                             32.0 |                            32.0 |              36/36 |             30/36 |
| wrapped-10k | Apply/change/clear filter    |                     16.8 |                    16.8 |                             24.0 |                            24.0 |              36/36 |             36/36 |
| wrapped-10k | Hide/show column             |                     16.8 |                    16.8 |                             24.0 |                            16.0 |              36/36 |             36/36 |
| wrapped-10k | Remove/add column definition |                     16.8 |                    16.7 |                             24.0 |                            24.0 |              36/36 |             36/36 |
| wrapped-10k | Resize column                |                     16.7 |                    16.8 |                             24.0 |                            16.0 |              36/36 |             36/36 |

Event Timing observations are thresholded by Chromium at 16 ms. Missing entries, including wheel events, remain absent, so the recorded-only p95 describes observed events. The verified-frame latency is the primary comparison across every interaction.

## Individual action latency (ms)

| Scenario    | Action             | C2N p50 | AG p50 | C2N p95 | AG p95 |
| ----------- | ------------------ | ------: | -----: | ------: | -----: |
| flat-250k   | Scroll down        |    47.8 |   64.5 |    82.3 |   81.2 |
| flat-250k   | Scroll up          |    47.8 |   64.5 |    49.5 |   97.7 |
| flat-250k   | Sort asc           |   148.7 |  648.1 |   182.4 |  664.9 |
| flat-250k   | Sort desc          |   164.9 |  814.3 |   215.6 |  830.4 |
| flat-250k   | Clear sort         |    31.5 |   48.1 |    32.9 |   49.0 |
| flat-250k   | Filter score ≥ 25% |    31.0 |   80.7 |    32.6 |   81.8 |
| flat-250k   | Filter score ≥ 75% |    31.2 |   64.5 |    32.9 |  114.9 |
| flat-250k   | Clear filter       |    30.7 |   30.8 |    32.0 |   32.7 |
| flat-250k   | Hide column        |    31.9 |   30.1 |    32.9 |   32.4 |
| flat-250k   | Show column        |    31.8 |   30.9 |    32.8 |   32.2 |
| flat-250k   | Remove column      |    31.2 |   31.3 |    33.1 |   32.7 |
| flat-250k   | Add column         |    32.1 |   31.9 |    32.9 |   33.0 |
| flat-250k   | Expand column      |    32.1 |   28.4 |    33.0 |   31.9 |
| flat-250k   | Restore width      |    32.2 |   27.8 |    32.8 |   29.9 |
| wide-10k    | Scroll down        |    48.6 |   64.5 |    81.6 |   82.7 |
| wide-10k    | Scroll up          |    48.5 |   65.2 |    49.1 |   99.0 |
| wide-10k    | Scroll right       |    48.1 |   65.6 |    49.2 |   82.6 |
| wide-10k    | Scroll left        |    48.4 |   64.3 |    49.1 |   82.3 |
| wide-10k    | Sort asc           |    32.0 |   47.5 |    48.8 |   49.1 |
| wide-10k    | Sort desc          |    32.0 |   47.5 |    32.9 |   48.9 |
| wide-10k    | Clear sort         |    31.6 |   31.3 |    32.2 |   32.9 |
| wide-10k    | Filter score ≥ 25% |    31.5 |   31.9 |    32.1 |   32.6 |
| wide-10k    | Filter score ≥ 75% |    31.7 |   31.3 |    32.8 |   32.5 |
| wide-10k    | Clear filter       |    31.2 |   31.6 |    32.9 |   32.9 |
| wide-10k    | Hide column        |    31.4 |   29.5 |    32.8 |   32.7 |
| wide-10k    | Show column        |    31.9 |   29.1 |    32.9 |   31.4 |
| wide-10k    | Remove column      |    31.8 |   31.0 |    32.9 |   32.7 |
| wide-10k    | Add column         |    31.7 |   31.8 |    32.7 |   32.8 |
| wide-10k    | Expand column      |    31.6 |   26.9 |    32.7 |   32.4 |
| wide-10k    | Restore width      |    31.7 |   27.1 |    32.7 |   29.0 |
| wrapped-10k | Scroll down        |    49.0 |   64.8 |    66.0 |   66.1 |
| wrapped-10k | Scroll up          |    47.8 |   65.1 |    49.7 |   81.3 |
| wrapped-10k | Sort asc           |    31.1 |   31.5 |    32.8 |   32.0 |
| wrapped-10k | Sort desc          |    31.2 |   31.6 |    33.0 |   32.5 |
| wrapped-10k | Clear sort         |    30.9 |   31.6 |    32.7 |   32.2 |
| wrapped-10k | Filter score ≥ 25% |    31.7 |   31.2 |    32.9 |   31.8 |
| wrapped-10k | Filter score ≥ 75% |    31.8 |   31.4 |    32.8 |   32.7 |
| wrapped-10k | Clear filter       |    31.1 |   31.7 |    32.9 |   32.4 |
| wrapped-10k | Hide column        |    31.6 |   31.1 |    32.9 |   32.1 |
| wrapped-10k | Show column        |    31.4 |   30.9 |    32.8 |   32.5 |
| wrapped-10k | Remove column      |    31.2 |   31.3 |    32.6 |   31.9 |
| wrapped-10k | Add column         |    31.7 |   31.4 |    32.8 |   32.4 |
| wrapped-10k | Expand column      |    31.2 |   29.8 |    32.8 |   31.9 |
| wrapped-10k | Restore width      |    31.1 |   29.5 |    32.8 |   30.7 |

Scroll uses the physical viewport wheel events, sorting clicks each grid’s own score header, and the same trusted keyboard commands drive public filtering and column APIs. A visible-state assertion checks each update, including sorted cell text, filtered row count and first row, column presence and width. The filter and column commands measure the grid response following an application action. Popup opening, input debounce and external toolbar rendering are separate UI workloads. This is a controlled laboratory interaction comparison; field INP depends on real application usage and devices.
