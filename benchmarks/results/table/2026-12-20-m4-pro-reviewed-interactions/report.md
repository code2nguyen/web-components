# Table interaction smoothness

Run at 2026-12-20T20:20:50.730Z · commit `69f516b73e1212d3804dd3c1085a87454d54597c`

Status: complete

darwin 25.6.0 arm64, Apple M4 Pro, Chromium 153.0.8010.12. 1080 × 600 viewport, 1× CPU slowdown. 3 measured repetitions and 1 discarded warmups per grid and scenario.

Each operation has 12 interactions per measured repetition. All interactions use trusted browser wheel, mouse or keyboard events. Latency runs from the event timestamp until the next animation callback after the requested visual state is verified. P95 is calculated from the pooled individual interactions.

## Responsiveness by interaction type

| Scenario    | Operation                    | C2N p50 ms | AG p50 ms | C2N p95 ms | AG p95 ms | C2N worst ms | AG worst ms | C2N late % | AG late % | C2N long-task % | AG long-task % |
| ----------- | ---------------------------- | ---------: | --------: | ---------: | --------: | -----------: | ----------: | ---------: | --------: | --------------: | -------------: |
| flat-250k   | Vertical wheel               |       47.6 |      63.6 |       63.2 |      80.8 |         64.5 |        81.1 |        8.3 |       2.8 |             0.0 |            0.0 |
| flat-250k   | Sort header click            |       47.5 |     164.4 |       48.9 |     198.4 |         48.9 |       231.2 |       58.3 |      66.7 |            38.9 |           66.7 |
| flat-250k   | Apply/change/clear filter    |       31.7 |      31.0 |       32.3 |      32.3 |         32.3 |        32.3 |        0.0 |       0.0 |             0.0 |            0.0 |
| flat-250k   | Hide/show column             |       30.7 |      28.9 |       31.2 |      31.3 |         31.3 |        31.4 |        0.0 |       0.0 |             0.0 |            0.0 |
| flat-250k   | Remove/add column definition |       30.7 |      30.8 |       31.3 |      31.0 |         31.4 |        32.0 |        0.0 |       0.0 |             0.0 |            0.0 |
| flat-250k   | Resize column                |       30.8 |      29.4 |       31.9 |      31.3 |         32.1 |        31.7 |        0.0 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Vertical wheel               |       47.7 |      64.2 |       80.5 |      82.7 |         82.1 |        98.0 |        8.3 |       5.6 |             8.3 |            0.0 |
| wide-10k    | Horizontal wheel             |       47.6 |      63.6 |       49.2 |      82.5 |         49.3 |        82.7 |        0.0 |      16.7 |             0.0 |            0.0 |
| wide-10k    | Sort header click            |       30.8 |      30.8 |       32.7 |      32.6 |         32.8 |        32.6 |        0.0 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Apply/change/clear filter    |       31.6 |      30.8 |       32.8 |      32.5 |         32.9 |        32.7 |        0.0 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Hide/show column             |       31.4 |      29.8 |       32.7 |      31.3 |         32.7 |        31.3 |        0.0 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Remove/add column definition |       30.9 |      29.9 |       32.6 |      32.0 |         32.7 |        32.4 |        0.0 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Resize column                |       31.9 |      29.3 |       32.7 |      30.6 |         32.8 |        31.2 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Vertical wheel               |       48.1 |      63.6 |       79.6 |      65.8 |         81.6 |        79.3 |        8.3 |       0.0 |             5.6 |            0.0 |
| wrapped-10k | Sort header click            |       30.8 |      30.2 |       32.5 |      32.1 |         32.7 |        32.5 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Apply/change/clear filter    |       31.3 |      29.9 |       32.4 |      31.4 |         32.5 |        31.6 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Hide/show column             |       31.3 |      29.1 |       32.2 |      30.8 |         32.5 |        30.8 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Remove/add column definition |       30.9 |      29.9 |       32.4 |      31.7 |         32.5 |        31.9 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Resize column                |       30.8 |      29.9 |       32.3 |      30.8 |         32.4 |        30.9 |        0.0 |       0.0 |             0.0 |            0.0 |

Late % is the share of interactions containing a callback gap greater than 1.5× idle cadence. Long-task % is the share overlapping a main-thread long task (at least 50 ms).

## Frame pacing and recorded Event Timing

| Scenario    | Operation                    | C2N p95 max frame gap ms | AG p95 max frame gap ms | C2N observed Event Timing p95 ms | AG observed Event Timing p95 ms | C2N observed count | AG observed count |
| ----------- | ---------------------------- | -----------------------: | ----------------------: | -------------------------------: | ------------------------------: | -----------------: | ----------------: |
| flat-250k   | Vertical wheel               |                     33.3 |                    16.8 |                                — |                               — |               0/36 |              0/36 |
| flat-250k   | Sort header click            |                     33.4 |                   183.4 |                             24.0 |                            16.0 |              12/36 |             12/36 |
| flat-250k   | Apply/change/clear filter    |                     16.8 |                    16.7 |                             24.0 |                            32.0 |              36/36 |             30/36 |
| flat-250k   | Hide/show column             |                     16.8 |                    16.7 |                             24.0 |                            16.0 |              36/36 |             36/36 |
| flat-250k   | Remove/add column definition |                     16.8 |                    16.8 |                             24.0 |                            16.0 |              36/36 |             36/36 |
| flat-250k   | Resize column                |                     16.8 |                    16.8 |                             24.0 |                            24.0 |              36/36 |             36/36 |
| wide-10k    | Vertical wheel               |                     50.0 |                    33.3 |                                — |                               — |               0/36 |              0/36 |
| wide-10k    | Horizontal wheel             |                     16.8 |                    33.4 |                                — |                               — |               0/36 |              0/36 |
| wide-10k    | Sort header click            |                     16.8 |                    16.8 |                             24.0 |                            24.0 |              36/36 |             34/36 |
| wide-10k    | Apply/change/clear filter    |                     16.8 |                    16.8 |                             24.0 |                            24.0 |              36/36 |             36/36 |
| wide-10k    | Hide/show column             |                     16.8 |                    16.7 |                             24.0 |                            24.0 |              36/36 |             36/36 |
| wide-10k    | Remove/add column definition |                     16.8 |                    16.7 |                             24.0 |                            24.0 |              36/36 |             36/36 |
| wide-10k    | Resize column                |                     16.8 |                    16.7 |                             24.0 |                            24.0 |              36/36 |             36/36 |
| wrapped-10k | Vertical wheel               |                     50.0 |                    16.8 |                                — |                               — |               0/36 |              0/36 |
| wrapped-10k | Sort header click            |                     16.8 |                    16.8 |                             24.0 |                            32.0 |              36/36 |             36/36 |
| wrapped-10k | Apply/change/clear filter    |                     16.8 |                    16.8 |                             24.0 |                            24.0 |              36/36 |             36/36 |
| wrapped-10k | Hide/show column             |                     16.8 |                    16.8 |                             24.0 |                            16.0 |              36/36 |             36/36 |
| wrapped-10k | Remove/add column definition |                     16.8 |                    16.8 |                             24.0 |                            24.0 |              36/36 |             36/36 |
| wrapped-10k | Resize column                |                     16.8 |                    16.7 |                             24.0 |                            16.0 |              36/36 |             36/36 |

Event Timing observations are thresholded by Chromium at 16 ms. Missing entries, including wheel events, remain absent, so the recorded-only p95 describes observed events. The verified-frame latency is the primary comparison across every interaction.

## Individual action latency (ms)

| Scenario    | Action             | C2N p50 | AG p50 | C2N p95 | AG p95 |
| ----------- | ------------------ | ------: | -----: | ------: | -----: |
| flat-250k   | Scroll down        |    48.0 |   63.4 |    64.5 |   79.5 |
| flat-250k   | Scroll up          |    47.3 |   64.0 |    48.5 |   81.1 |
| flat-250k   | Sort asc           |    48.1 |  164.4 |    48.9 |  197.1 |
| flat-250k   | Sort desc          |    48.0 |  181.1 |    48.9 |  231.2 |
| flat-250k   | Clear sort         |    31.8 |   31.1 |    32.5 |   32.0 |
| flat-250k   | Filter score ≥ 25% |    31.2 |   31.0 |    32.3 |   32.3 |
| flat-250k   | Filter score ≥ 75% |    32.1 |   31.1 |    32.3 |   32.3 |
| flat-250k   | Clear filter       |    31.9 |   30.9 |    32.3 |   32.0 |
| flat-250k   | Hide column        |    30.7 |   28.9 |    31.2 |   31.4 |
| flat-250k   | Show column        |    30.6 |   29.0 |    31.3 |   30.7 |
| flat-250k   | Remove column      |    30.7 |   30.8 |    31.4 |   32.0 |
| flat-250k   | Add column         |    30.7 |   30.6 |    31.3 |   31.0 |
| flat-250k   | Expand column      |    30.6 |   29.5 |    31.5 |   31.7 |
| flat-250k   | Restore width      |    30.9 |   29.4 |    32.1 |   30.0 |
| wide-10k    | Scroll down        |    48.4 |   64.1 |    82.1 |   82.7 |
| wide-10k    | Scroll up          |    47.6 |   64.7 |    49.3 |   98.0 |
| wide-10k    | Scroll right       |    47.6 |   64.3 |    49.2 |   82.5 |
| wide-10k    | Scroll left        |    47.8 |   62.8 |    49.3 |   82.7 |
| wide-10k    | Sort asc           |    30.8 |   30.7 |    32.7 |   32.6 |
| wide-10k    | Sort desc          |    30.8 |   30.8 |    32.8 |   32.5 |
| wide-10k    | Clear sort         |    31.6 |   30.8 |    32.6 |   32.6 |
| wide-10k    | Filter score ≥ 25% |    30.9 |   30.8 |    32.8 |   32.7 |
| wide-10k    | Filter score ≥ 75% |    31.7 |   30.8 |    32.9 |   31.9 |
| wide-10k    | Clear filter       |    31.9 |   30.8 |    32.8 |   32.5 |
| wide-10k    | Hide column        |    31.3 |   29.9 |    32.7 |   31.3 |
| wide-10k    | Show column        |    31.4 |   29.8 |    32.7 |   31.3 |
| wide-10k    | Remove column      |    31.4 |   29.7 |    32.6 |   30.9 |
| wide-10k    | Add column         |    30.9 |   30.5 |    32.7 |   32.4 |
| wide-10k    | Expand column      |    31.6 |   29.3 |    32.7 |   30.6 |
| wide-10k    | Restore width      |    32.1 |   29.2 |    32.8 |   31.2 |
| wrapped-10k | Scroll down        |    48.4 |   63.8 |    81.6 |   65.8 |
| wrapped-10k | Scroll up          |    47.6 |   63.5 |    48.6 |   79.3 |
| wrapped-10k | Sort asc           |    31.0 |   30.0 |    32.1 |   32.5 |
| wrapped-10k | Sort desc          |    31.0 |   30.7 |    32.5 |   31.0 |
| wrapped-10k | Clear sort         |    30.8 |   30.2 |    32.7 |   32.1 |
| wrapped-10k | Filter score ≥ 25% |    31.7 |   29.9 |    32.3 |   31.6 |
| wrapped-10k | Filter score ≥ 75% |    31.6 |   30.0 |    32.5 |   31.4 |
| wrapped-10k | Clear filter       |    31.0 |   29.7 |    32.1 |   30.9 |
| wrapped-10k | Hide column        |    31.4 |   29.2 |    32.5 |   30.8 |
| wrapped-10k | Show column        |    31.2 |   29.1 |    32.2 |   30.8 |
| wrapped-10k | Remove column      |    31.0 |   30.0 |    32.4 |   31.7 |
| wrapped-10k | Add column         |    30.8 |   29.9 |    32.5 |   31.9 |
| wrapped-10k | Expand column      |    30.9 |   29.9 |    32.1 |   30.9 |
| wrapped-10k | Restore width      |    30.8 |   29.8 |    32.4 |   30.2 |

Scroll uses the physical viewport wheel events, sorting clicks each grid’s own score header, and the same trusted keyboard commands drive public filtering and column APIs. A visible-state assertion checks each update, including sorted cell text, filtered row count and first row, column presence and width. The filter and column commands measure the grid response following an application action. Popup opening, input debounce and external toolbar rendering are separate UI workloads. This is a controlled laboratory interaction comparison; field INP depends on real application usage and devices.
