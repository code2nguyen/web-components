# Table interaction smoothness

Run at 2026-12-20T17:08:36.512Z · commit `f5b471d70ac36f29524421d5a1199b646a8d379a` (working tree has changes)

Status: complete

darwin 25.6.0 arm64, Apple M4 Pro, Chromium 153.0.8010.12. 1080 × 600 viewport, 1× CPU slowdown. 3 measured repetitions and 1 discarded warmups per grid and scenario.

Each operation has 12 interactions per measured repetition. All interactions use trusted browser wheel, mouse or keyboard events. Latency runs from the event timestamp until the next animation callback after the requested visual state is verified. P95 is calculated from the pooled individual interactions.

## Responsiveness by interaction type

| Scenario    | Operation                    | C2N p50 ms | AG p50 ms | C2N p95 ms | AG p95 ms | C2N worst ms | AG worst ms | C2N late % | AG late % | C2N long-task % | AG long-task % |
| ----------- | ---------------------------- | ---------: | --------: | ---------: | --------: | -----------: | ----------: | ---------: | --------: | --------------: | -------------: |
| flat-250k   | Vertical wheel               |       48.0 |      64.7 |       80.3 |      80.6 |         81.2 |        81.0 |        8.3 |       0.0 |             8.3 |            0.0 |
| flat-250k   | Sort header click            |       47.2 |     165.4 |       48.3 |     198.4 |         48.4 |       198.4 |       52.8 |      66.7 |            36.1 |           66.7 |
| flat-250k   | Apply/change/clear filter    |       31.4 |      31.2 |       32.6 |      32.1 |         32.9 |        32.1 |        0.0 |       0.0 |             0.0 |            0.0 |
| flat-250k   | Hide/show column             |       30.0 |      30.2 |       31.1 |      31.3 |         31.5 |        32.0 |        0.0 |       0.0 |             0.0 |            0.0 |
| flat-250k   | Remove/add column definition |       30.0 |      31.0 |       31.4 |      31.9 |         31.8 |        31.9 |        0.0 |       0.0 |             0.0 |            0.0 |
| flat-250k   | Resize column                |       30.0 |      29.7 |       31.0 |      30.9 |         31.2 |        31.8 |        0.0 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Vertical wheel               |       47.6 |      63.9 |       80.4 |      80.0 |         80.7 |        80.9 |        8.3 |       0.0 |             8.3 |            0.0 |
| wide-10k    | Horizontal wheel             |       47.6 |      63.4 |       48.1 |      79.6 |         48.8 |        81.3 |        0.0 |       2.8 |             0.0 |            0.0 |
| wide-10k    | Sort header click            |       30.9 |      30.9 |       31.8 |      31.5 |         32.6 |        31.6 |        0.0 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Apply/change/clear filter    |       30.9 |      30.8 |       31.2 |      31.4 |         32.6 |        31.4 |        0.0 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Hide/show column             |       30.9 |      29.9 |       32.2 |      31.1 |         32.5 |        31.2 |        0.0 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Remove/add column definition |       30.9 |      30.1 |       31.0 |      32.1 |         31.4 |        32.2 |        0.0 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Resize column                |       30.9 |      29.4 |       31.1 |      30.5 |         31.5 |        31.0 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Vertical wheel               |       46.6 |      63.7 |       79.4 |      79.5 |         79.6 |        79.8 |        8.3 |       0.0 |             5.6 |            0.0 |
| wrapped-10k | Sort header click            |       29.7 |      30.7 |       31.5 |      32.4 |         31.8 |        32.6 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Apply/change/clear filter    |       29.9 |      30.0 |       30.9 |      32.3 |         32.0 |        32.3 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Hide/show column             |       30.0 |      29.6 |       31.1 |      31.5 |         32.6 |        31.6 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Remove/add column definition |       30.0 |      30.0 |       31.4 |      31.6 |         32.0 |        32.2 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Resize column                |       30.0 |      29.9 |       31.9 |      31.4 |         32.6 |        32.0 |        0.0 |       0.0 |             0.0 |            0.0 |

Late % is the share of interactions containing a callback gap greater than 1.5× idle cadence. Long-task % is the share overlapping a main-thread long task (at least 50 ms).

## Frame pacing and recorded Event Timing

| Scenario    | Operation                    | C2N p95 max frame gap ms | AG p95 max frame gap ms | C2N observed Event Timing p95 ms | AG observed Event Timing p95 ms | C2N observed count | AG observed count |
| ----------- | ---------------------------- | -----------------------: | ----------------------: | -------------------------------: | ------------------------------: | -----------------: | ----------------: |
| flat-250k   | Vertical wheel               |                     50.0 |                    16.8 |                                — |                               — |               0/36 |              0/36 |
| flat-250k   | Sort header click            |                     33.4 |                   183.4 |                             16.0 |                            16.0 |              12/36 |             12/36 |
| flat-250k   | Apply/change/clear filter    |                     16.8 |                    16.8 |                             24.0 |                            32.0 |              36/36 |             32/36 |
| flat-250k   | Hide/show column             |                     16.8 |                    16.7 |                             24.0 |                            16.0 |              36/36 |             36/36 |
| flat-250k   | Remove/add column definition |                     16.8 |                    16.8 |                             24.0 |                            16.0 |              36/36 |             36/36 |
| flat-250k   | Resize column                |                     16.8 |                    16.8 |                             24.0 |                            24.0 |              36/36 |             36/36 |
| wide-10k    | Vertical wheel               |                     50.0 |                    16.8 |                                — |                               — |               0/36 |              0/36 |
| wide-10k    | Horizontal wheel             |                     16.8 |                    16.8 |                                — |                               — |               0/36 |              0/36 |
| wide-10k    | Sort header click            |                     16.8 |                    16.8 |                             32.0 |                            32.0 |              36/36 |             34/36 |
| wide-10k    | Apply/change/clear filter    |                     16.8 |                    16.8 |                             24.0 |                            24.0 |              36/36 |             36/36 |
| wide-10k    | Hide/show column             |                     16.8 |                    16.7 |                             24.0 |                            24.0 |              36/36 |             36/36 |
| wide-10k    | Remove/add column definition |                     16.8 |                    16.7 |                             24.0 |                            24.0 |              36/36 |             36/36 |
| wide-10k    | Resize column                |                     16.8 |                    16.8 |                             24.0 |                            24.0 |              36/36 |             36/36 |
| wrapped-10k | Vertical wheel               |                     49.9 |                    16.8 |                                — |                               — |               0/36 |              0/36 |
| wrapped-10k | Sort header click            |                     16.8 |                    16.8 |                             24.0 |                            32.0 |              36/36 |             36/36 |
| wrapped-10k | Apply/change/clear filter    |                     16.8 |                    16.7 |                             24.0 |                            24.0 |              36/36 |             36/36 |
| wrapped-10k | Hide/show column             |                     16.8 |                    16.7 |                             24.0 |                            16.0 |              36/36 |             36/36 |
| wrapped-10k | Remove/add column definition |                     16.8 |                    16.8 |                             24.0 |                            24.0 |              36/36 |             36/36 |
| wrapped-10k | Resize column                |                     16.8 |                    16.8 |                             24.0 |                            24.0 |              36/36 |             36/36 |

Event Timing observations are thresholded by Chromium at 16 ms. Missing entries, including wheel events, remain absent, so the recorded-only p95 describes observed events. The verified-frame latency is the primary comparison across every interaction.

## Individual action latency (ms)

| Scenario    | Action             | C2N p50 | AG p50 | C2N p95 | AG p95 |
| ----------- | ------------------ | ------: | -----: | ------: | -----: |
| flat-250k   | Scroll down        |    48.1 |   64.5 |    81.2 |   65.9 |
| flat-250k   | Scroll up          |    47.6 |   65.0 |    49.2 |   81.0 |
| flat-250k   | Sort asc           |    47.8 |  165.4 |    48.3 |  197.9 |
| flat-250k   | Sort desc          |    47.5 |  181.8 |    48.4 |  198.4 |
| flat-250k   | Clear sort         |    31.3 |   31.7 |    31.7 |   32.2 |
| flat-250k   | Filter score ≥ 25% |    31.4 |   31.2 |    32.5 |   32.1 |
| flat-250k   | Filter score ≥ 75% |    31.5 |   31.2 |    32.6 |   32.1 |
| flat-250k   | Clear filter       |    31.2 |   31.2 |    32.9 |   32.1 |
| flat-250k   | Hide column        |    30.0 |   30.2 |    31.5 |   32.0 |
| flat-250k   | Show column        |    30.1 |   30.2 |    31.1 |   31.3 |
| flat-250k   | Remove column      |    30.1 |   30.9 |    31.8 |   31.9 |
| flat-250k   | Add column         |    29.9 |   31.0 |    31.4 |   31.9 |
| flat-250k   | Expand column      |    30.1 |   29.8 |    31.2 |   31.8 |
| flat-250k   | Restore width      |    30.0 |   29.7 |    31.0 |   30.8 |
| wide-10k    | Scroll down        |    47.7 |   63.8 |    80.7 |   65.4 |
| wide-10k    | Scroll up          |    47.5 |   63.9 |    48.7 |   80.9 |
| wide-10k    | Scroll right       |    47.4 |   63.7 |    48.1 |   81.3 |
| wide-10k    | Scroll left        |    47.6 |   63.4 |    48.8 |   79.6 |
| wide-10k    | Sort asc           |    30.9 |   30.7 |    31.4 |   31.6 |
| wide-10k    | Sort desc          |    30.9 |   30.9 |    32.6 |   31.5 |
| wide-10k    | Clear sort         |    31.0 |   30.9 |    31.8 |   31.3 |
| wide-10k    | Filter score ≥ 25% |    30.9 |   30.8 |    32.6 |   31.4 |
| wide-10k    | Filter score ≥ 75% |    30.8 |   30.8 |    31.0 |   31.4 |
| wide-10k    | Clear filter       |    30.9 |   30.9 |    31.0 |   31.3 |
| wide-10k    | Hide column        |    30.9 |   29.9 |    32.5 |   31.2 |
| wide-10k    | Show column        |    31.0 |   29.8 |    32.2 |   31.1 |
| wide-10k    | Remove column      |    30.9 |   30.0 |    31.4 |   32.2 |
| wide-10k    | Add column         |    30.9 |   30.6 |    31.0 |   31.5 |
| wide-10k    | Expand column      |    30.9 |   29.5 |    31.5 |   30.5 |
| wide-10k    | Restore width      |    30.9 |   29.4 |    31.1 |   31.0 |
| wrapped-10k | Scroll down        |    47.1 |   63.8 |    79.6 |   65.3 |
| wrapped-10k | Scroll up          |    46.3 |   63.6 |    48.3 |   79.8 |
| wrapped-10k | Sort asc           |    29.7 |   29.8 |    31.5 |   32.2 |
| wrapped-10k | Sort desc          |    29.7 |   30.7 |    31.8 |   32.6 |
| wrapped-10k | Clear sort         |    29.5 |   30.8 |    30.7 |   31.3 |
| wrapped-10k | Filter score ≥ 25% |    29.9 |   29.8 |    30.9 |   32.3 |
| wrapped-10k | Filter score ≥ 75% |    30.5 |   30.7 |    32.0 |   32.3 |
| wrapped-10k | Clear filter       |    29.6 |   30.5 |    30.9 |   32.1 |
| wrapped-10k | Hide column        |    30.2 |   29.8 |    30.9 |   31.1 |
| wrapped-10k | Show column        |    29.9 |   29.0 |    32.6 |   31.6 |
| wrapped-10k | Remove column      |    30.1 |   29.9 |    30.8 |   31.6 |
| wrapped-10k | Add column         |    30.0 |   30.0 |    32.0 |   32.2 |
| wrapped-10k | Expand column      |    29.9 |   30.0 |    31.9 |   31.4 |
| wrapped-10k | Restore width      |    30.1 |   29.8 |    32.6 |   32.0 |

Scroll uses the physical viewport wheel events, sorting clicks each grid’s own score header, and the same trusted keyboard commands drive public filtering and column APIs. A visible-state assertion checks each update, including sorted cell text, filtered row count and first row, column presence and width. The filter and column commands measure the grid response following an application action. Popup opening, input debounce and external toolbar rendering are separate UI workloads. This is a controlled laboratory interaction comparison; field INP depends on real application usage and devices.
