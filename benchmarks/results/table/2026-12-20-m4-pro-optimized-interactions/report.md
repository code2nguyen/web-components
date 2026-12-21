# Table interaction smoothness

Run at 2026-12-20T18:20:30.227Z · commit `f5b471d70ac36f29524421d5a1199b646a8d379a` (working tree has changes)

Status: complete

darwin 25.6.0 arm64, Apple M4 Pro, Chromium 153.0.8010.12. 1080 × 600 viewport, 1× CPU slowdown. 3 measured repetitions and 1 discarded warmups per grid and scenario.

Each operation has 12 interactions per measured repetition. All interactions use trusted browser wheel, mouse or keyboard events. Latency runs from the event timestamp until the next animation callback after the requested visual state is verified. P95 is calculated from the pooled individual interactions.

## Responsiveness by interaction type

| Scenario    | Operation                    | C2N p50 ms | AG p50 ms | C2N p95 ms | AG p95 ms | C2N worst ms | AG worst ms | C2N late % | AG late % | C2N long-task % | AG long-task % |
| ----------- | ---------------------------- | ---------: | --------: | ---------: | --------: | -----------: | ----------: | ---------: | --------: | --------------: | -------------: |
| flat-250k   | Vertical wheel               |       47.4 |      64.3 |       79.8 |      82.3 |         82.3 |        97.5 |        8.3 |       2.8 |             8.3 |            0.0 |
| flat-250k   | Sort header click            |       46.9 |     164.5 |       48.0 |     197.1 |         48.1 |       198.1 |       55.6 |      66.7 |            33.3 |           66.7 |
| flat-250k   | Apply/change/clear filter    |       30.9 |      31.3 |       31.9 |      32.0 |         32.1 |        48.9 |        0.0 |       2.8 |             0.0 |            0.0 |
| flat-250k   | Hide/show column             |       29.8 |      29.4 |       31.1 |      32.0 |         31.7 |        32.3 |        0.0 |       0.0 |             0.0 |            0.0 |
| flat-250k   | Remove/add column definition |       30.2 |      30.8 |       31.1 |      31.8 |         31.3 |        32.7 |        0.0 |       0.0 |             0.0 |            0.0 |
| flat-250k   | Resize column                |       29.9 |      29.8 |       31.4 |      30.8 |         32.1 |        31.0 |        0.0 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Vertical wheel               |       47.6 |      63.4 |       80.7 |      96.0 |         81.2 |        97.3 |        8.3 |       5.6 |             8.3 |            0.0 |
| wide-10k    | Horizontal wheel             |       47.5 |      63.4 |       48.8 |      80.0 |         48.9 |        81.4 |        0.0 |       8.3 |             0.0 |            0.0 |
| wide-10k    | Sort header click            |       31.4 |      31.0 |       32.1 |      32.1 |         32.3 |        32.2 |        0.0 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Apply/change/clear filter    |       31.4 |      31.1 |       32.5 |      31.8 |         32.5 |        32.3 |        0.0 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Hide/show column             |       31.4 |      30.2 |       32.8 |      31.2 |         32.8 |        31.5 |        0.0 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Remove/add column definition |       31.4 |      29.9 |       32.0 |      31.2 |         32.0 |        31.7 |        0.0 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Resize column                |       31.3 |      29.7 |       32.3 |      30.2 |         32.5 |        30.2 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Vertical wheel               |       47.4 |      63.8 |       79.6 |      65.8 |         81.4 |        81.9 |        8.3 |       0.0 |             8.3 |            0.0 |
| wrapped-10k | Sort header click            |       29.7 |      30.8 |       32.3 |      32.5 |         32.5 |        32.8 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Apply/change/clear filter    |       29.7 |      29.7 |       31.2 |      31.4 |         32.0 |        31.9 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Hide/show column             |       29.9 |      29.0 |       32.1 |      31.2 |         32.5 |        31.5 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Remove/add column definition |       29.9 |      29.9 |       30.8 |      31.5 |         31.0 |        31.6 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Resize column                |       29.7 |      29.9 |       31.3 |      31.4 |         31.9 |        31.6 |        0.0 |       0.0 |             0.0 |            0.0 |

Late % is the share of interactions containing a callback gap greater than 1.5× idle cadence. Long-task % is the share overlapping a main-thread long task (at least 50 ms).

## Frame pacing and recorded Event Timing

| Scenario    | Operation                    | C2N p95 max frame gap ms | AG p95 max frame gap ms | C2N observed Event Timing p95 ms | AG observed Event Timing p95 ms | C2N observed count | AG observed count |
| ----------- | ---------------------------- | -----------------------: | ----------------------: | -------------------------------: | ------------------------------: | -----------------: | ----------------: |
| flat-250k   | Vertical wheel               |                     50.0 |                    16.8 |                                — |                               — |               0/36 |              0/36 |
| flat-250k   | Sort header click            |                     33.4 |                   183.4 |                             24.0 |                            24.0 |              12/36 |             12/36 |
| flat-250k   | Apply/change/clear filter    |                     16.8 |                    16.8 |                             24.0 |                            32.0 |              36/36 |             32/36 |
| flat-250k   | Hide/show column             |                     16.8 |                    16.7 |                             24.0 |                            16.0 |              36/36 |             36/36 |
| flat-250k   | Remove/add column definition |                     16.8 |                    16.8 |                             24.0 |                            16.0 |              36/36 |             36/36 |
| flat-250k   | Resize column                |                     16.8 |                    16.8 |                             24.0 |                            16.0 |              36/36 |             36/36 |
| wide-10k    | Vertical wheel               |                     50.0 |                    33.3 |                                — |                               — |               0/36 |              0/36 |
| wide-10k    | Horizontal wheel             |                     16.7 |                    33.3 |                                — |                               — |               0/36 |              0/36 |
| wide-10k    | Sort header click            |                     16.7 |                    16.8 |                             32.0 |                            24.0 |              36/36 |             33/36 |
| wide-10k    | Apply/change/clear filter    |                     16.8 |                    16.7 |                             24.0 |                            24.0 |              36/36 |             36/36 |
| wide-10k    | Hide/show column             |                     16.8 |                    16.8 |                             24.0 |                            24.0 |              36/36 |             36/36 |
| wide-10k    | Remove/add column definition |                     16.8 |                    16.8 |                             24.0 |                            24.0 |              36/36 |             36/36 |
| wide-10k    | Resize column                |                     16.8 |                    16.8 |                             24.0 |                            16.0 |              36/36 |             36/36 |
| wrapped-10k | Vertical wheel               |                     50.0 |                    16.8 |                                — |                               — |               0/36 |              0/36 |
| wrapped-10k | Sort header click            |                     16.8 |                    16.8 |                             24.0 |                            32.0 |              36/36 |             36/36 |
| wrapped-10k | Apply/change/clear filter    |                     16.8 |                    16.8 |                             24.0 |                            24.0 |              36/36 |             36/36 |
| wrapped-10k | Hide/show column             |                     16.8 |                    16.7 |                             24.0 |                            16.0 |              36/36 |             36/36 |
| wrapped-10k | Remove/add column definition |                     16.8 |                    16.8 |                             16.0 |                            24.0 |              36/36 |             36/36 |
| wrapped-10k | Resize column                |                     16.8 |                    16.7 |                             24.0 |                            16.0 |              36/36 |             36/36 |

Event Timing observations are thresholded by Chromium at 16 ms. Missing entries, including wheel events, remain absent, so the recorded-only p95 describes observed events. The verified-frame latency is the primary comparison across every interaction.

## Individual action latency (ms)

| Scenario    | Action             | C2N p50 | AG p50 | C2N p95 | AG p95 |
| ----------- | ------------------ | ------: | -----: | ------: | -----: |
| flat-250k   | Scroll down        |    47.3 |   64.3 |    82.3 |   66.4 |
| flat-250k   | Scroll up          |    47.6 |   64.3 |    49.4 |   97.5 |
| flat-250k   | Sort asc           |    47.6 |  164.5 |    48.0 |  197.1 |
| flat-250k   | Sort desc          |    47.6 |  182.0 |    48.1 |  198.1 |
| flat-250k   | Clear sort         |    31.1 |   32.0 |    32.0 |   32.7 |
| flat-250k   | Filter score ≥ 25% |    30.9 |   31.1 |    31.9 |   48.9 |
| flat-250k   | Filter score ≥ 75% |    30.9 |   31.2 |    31.3 |   31.9 |
| flat-250k   | Clear filter       |    30.9 |   31.3 |    32.1 |   32.0 |
| flat-250k   | Hide column        |    30.0 |   29.7 |    31.7 |   32.3 |
| flat-250k   | Show column        |    29.6 |   29.1 |    30.6 |   31.3 |
| flat-250k   | Remove column      |    30.2 |   30.8 |    31.1 |   32.7 |
| flat-250k   | Add column         |    29.8 |   30.8 |    31.3 |   31.8 |
| flat-250k   | Expand column      |    29.8 |   29.8 |    31.4 |   30.8 |
| flat-250k   | Restore width      |    30.0 |   29.7 |    32.1 |   31.0 |
| wide-10k    | Scroll down        |    47.6 |   63.4 |    81.2 |   65.0 |
| wide-10k    | Scroll up          |    47.6 |   63.4 |    48.9 |   97.3 |
| wide-10k    | Scroll right       |    47.5 |   63.4 |    48.8 |   81.4 |
| wide-10k    | Scroll left        |    47.6 |   62.9 |    48.9 |   64.8 |
| wide-10k    | Sort asc           |    31.3 |   30.9 |    32.0 |   32.1 |
| wide-10k    | Sort desc          |    31.4 |   30.9 |    32.3 |   31.9 |
| wide-10k    | Clear sort         |    31.3 |   31.4 |    32.1 |   32.2 |
| wide-10k    | Filter score ≥ 25% |    31.5 |   31.0 |    32.5 |   32.3 |
| wide-10k    | Filter score ≥ 75% |    31.4 |   31.1 |    32.1 |   31.8 |
| wide-10k    | Clear filter       |    31.4 |   31.1 |    32.5 |   31.7 |
| wide-10k    | Hide column        |    31.4 |   30.3 |    32.8 |   31.2 |
| wide-10k    | Show column        |    31.3 |   30.2 |    31.9 |   31.5 |
| wide-10k    | Remove column      |    31.4 |   29.8 |    32.0 |   31.0 |
| wide-10k    | Add column         |    31.3 |   30.2 |    31.9 |   31.7 |
| wide-10k    | Expand column      |    31.4 |   29.7 |    32.5 |   30.2 |
| wide-10k    | Restore width      |    31.2 |   29.6 |    32.3 |   30.2 |
| wrapped-10k | Scroll down        |    48.1 |   64.1 |    81.4 |   65.8 |
| wrapped-10k | Scroll up          |    47.1 |   63.4 |    48.6 |   81.9 |
| wrapped-10k | Sort asc           |    29.7 |   29.8 |    31.7 |   31.5 |
| wrapped-10k | Sort desc          |    29.7 |   30.8 |    32.3 |   32.5 |
| wrapped-10k | Clear sort         |    29.5 |   30.9 |    32.5 |   32.8 |
| wrapped-10k | Filter score ≥ 25% |    30.0 |   29.7 |    32.0 |   31.9 |
| wrapped-10k | Filter score ≥ 75% |    29.7 |   29.8 |    31.2 |   31.0 |
| wrapped-10k | Clear filter       |    29.6 |   29.7 |    30.9 |   31.4 |
| wrapped-10k | Hide column        |    29.8 |   29.7 |    32.5 |   31.2 |
| wrapped-10k | Show column        |    30.0 |   28.8 |    32.1 |   31.5 |
| wrapped-10k | Remove column      |    29.9 |   30.1 |    31.0 |   31.6 |
| wrapped-10k | Add column         |    29.9 |   29.8 |    30.7 |   31.5 |
| wrapped-10k | Expand column      |    29.7 |   29.9 |    30.2 |   31.6 |
| wrapped-10k | Restore width      |    29.9 |   29.9 |    31.9 |   31.4 |

Scroll uses the physical viewport wheel events, sorting clicks each grid’s own score header, and the same trusted keyboard commands drive public filtering and column APIs. A visible-state assertion checks each update, including sorted cell text, filtered row count and first row, column presence and width. The filter and column commands measure the grid response following an application action. Popup opening, input debounce and external toolbar rendering are separate UI workloads. This is a controlled laboratory interaction comparison; field INP depends on real application usage and devices.
