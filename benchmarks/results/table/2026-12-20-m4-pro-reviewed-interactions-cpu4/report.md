# Table interaction smoothness

Run at 2026-12-20T20:17:39.892Z · commit `69f516b73e1212d3804dd3c1085a87454d54597c`

Status: complete

darwin 25.6.0 arm64, Apple M4 Pro, Chromium 153.0.8010.12. 1080 × 600 viewport, 4× CPU slowdown. 3 measured repetitions and 1 discarded warmups per grid and scenario.

Each operation has 12 interactions per measured repetition. All interactions use trusted browser wheel, mouse or keyboard events. Latency runs from the event timestamp until the next animation callback after the requested visual state is verified. P95 is calculated from the pooled individual interactions.

## Responsiveness by interaction type

| Scenario    | Operation                    | C2N p50 ms | AG p50 ms | C2N p95 ms | AG p95 ms | C2N worst ms | AG worst ms | C2N late % | AG late % | C2N long-task % | AG long-task % |
| ----------- | ---------------------------- | ---------: | --------: | ---------: | --------: | -----------: | ----------: | ---------: | --------: | --------------: | -------------: |
| flat-250k   | Vertical wheel               |       49.2 |      65.5 |       82.1 |      97.7 |         82.7 |        97.7 |        8.3 |      11.1 |             8.3 |            0.0 |
| flat-250k   | Sort header click            |      149.2 |     647.3 |      166.2 |     815.8 |        166.2 |       913.8 |       66.7 |     100.0 |            66.7 |          100.0 |
| flat-250k   | Apply/change/clear filter    |       32.1 |      65.0 |       32.7 |      93.5 |         32.8 |        97.0 |        0.0 |      66.7 |             0.0 |           66.7 |
| flat-250k   | Hide/show column             |       32.3 |      31.0 |       32.8 |      32.3 |         32.9 |        32.3 |        0.0 |       0.0 |             0.0 |            0.0 |
| flat-250k   | Remove/add column definition |       32.1 |      31.7 |       32.7 |      32.6 |         32.8 |        32.6 |        0.0 |       0.0 |             0.0 |            0.0 |
| flat-250k   | Resize column                |       32.0 |      28.9 |       32.7 |      32.1 |         32.8 |        32.4 |        0.0 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Vertical wheel               |       48.5 |      65.6 |       81.5 |      98.5 |         82.1 |        99.4 |        8.3 |      25.0 |             8.3 |            0.0 |
| wide-10k    | Horizontal wheel             |       48.4 |      65.5 |       49.4 |      82.9 |         49.6 |        83.0 |        0.0 |      16.7 |             0.0 |            0.0 |
| wide-10k    | Sort header click            |       32.0 |      32.8 |       32.9 |      48.9 |         33.0 |        49.1 |        0.0 |      44.4 |             0.0 |           25.0 |
| wide-10k    | Apply/change/clear filter    |       31.3 |      31.9 |       32.8 |      32.8 |         45.3 |        32.9 |        2.8 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Hide/show column             |       31.2 |      29.6 |       32.8 |      31.9 |         33.0 |        32.3 |        0.0 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Remove/add column definition |       31.4 |      32.0 |       32.9 |      32.8 |         47.4 |        32.9 |        2.8 |       0.0 |             0.0 |            0.0 |
| wide-10k    | Resize column                |       31.2 |      27.4 |       32.8 |      31.8 |         32.9 |        31.9 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Vertical wheel               |       48.5 |      64.4 |       64.3 |      66.1 |         66.0 |        80.9 |        8.3 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Sort header click            |       32.0 |      31.6 |       32.7 |      33.0 |         32.8 |        49.5 |        0.0 |       2.8 |             0.0 |            0.0 |
| wrapped-10k | Apply/change/clear filter    |       32.1 |      31.3 |       32.7 |      32.8 |         32.7 |        32.9 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Hide/show column             |       32.0 |      30.6 |       32.8 |      32.0 |         32.9 |        32.1 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Remove/add column definition |       32.0 |      31.3 |       32.7 |      32.5 |         32.9 |        32.8 |        0.0 |       0.0 |             0.0 |            0.0 |
| wrapped-10k | Resize column                |       32.0 |      29.2 |       32.7 |      31.2 |         32.8 |        31.3 |        0.0 |       0.0 |             0.0 |            0.0 |

Late % is the share of interactions containing a callback gap greater than 1.5× idle cadence. Long-task % is the share overlapping a main-thread long task (at least 50 ms).

## Frame pacing and recorded Event Timing

| Scenario    | Operation                    | C2N p95 max frame gap ms | AG p95 max frame gap ms | C2N observed Event Timing p95 ms | AG observed Event Timing p95 ms | C2N observed count | AG observed count |
| ----------- | ---------------------------- | -----------------------: | ----------------------: | -------------------------------: | ------------------------------: | -----------------: | ----------------: |
| flat-250k   | Vertical wheel               |                     50.0 |                    33.4 |                                — |                               — |               0/36 |              0/36 |
| flat-250k   | Sort header click            |                    150.0 |                   800.0 |                             24.0 |                               — |              12/36 |              0/36 |
| flat-250k   | Apply/change/clear filter    |                     16.8 |                    83.3 |                             24.0 |                            32.0 |              36/36 |              1/36 |
| flat-250k   | Hide/show column             |                     16.8 |                    16.8 |                             24.0 |                            16.0 |              36/36 |             36/36 |
| flat-250k   | Remove/add column definition |                     16.8 |                    16.8 |                             24.0 |                            32.0 |              36/36 |             33/36 |
| flat-250k   | Resize column                |                     16.8 |                    16.8 |                             24.0 |                            24.0 |              36/36 |             29/36 |
| wide-10k    | Vertical wheel               |                     50.0 |                    33.4 |                                — |                               — |               0/36 |              0/36 |
| wide-10k    | Horizontal wheel             |                     16.8 |                    33.4 |                                — |                               — |               0/36 |              0/36 |
| wide-10k    | Sort header click            |                     16.8 |                    33.4 |                             32.0 |                            32.0 |              12/36 |             12/36 |
| wide-10k    | Apply/change/clear filter    |                     16.8 |                    16.8 |                             32.0 |                            32.0 |              36/36 |             33/36 |
| wide-10k    | Hide/show column             |                     16.8 |                    16.7 |                             32.0 |                            24.0 |              36/36 |             36/36 |
| wide-10k    | Remove/add column definition |                     16.8 |                    16.8 |                             32.0 |                            24.0 |              33/36 |             36/36 |
| wide-10k    | Resize column                |                     16.8 |                    16.7 |                             32.0 |                            32.0 |              35/36 |              3/36 |
| wrapped-10k | Vertical wheel               |                     33.3 |                    16.8 |                                — |                               — |               0/36 |              0/36 |
| wrapped-10k | Sort header click            |                     16.8 |                    16.8 |                             32.0 |                            32.0 |              36/36 |             30/36 |
| wrapped-10k | Apply/change/clear filter    |                     16.8 |                    16.8 |                             24.0 |                            24.0 |              36/36 |             36/36 |
| wrapped-10k | Hide/show column             |                     16.7 |                    16.8 |                             24.0 |                            16.0 |              36/36 |             36/36 |
| wrapped-10k | Remove/add column definition |                     16.8 |                    16.8 |                             24.0 |                            24.0 |              36/36 |             36/36 |
| wrapped-10k | Resize column                |                     16.8 |                    16.8 |                             24.0 |                            16.0 |              36/36 |             36/36 |

Event Timing observations are thresholded by Chromium at 16 ms. Missing entries, including wheel events, remain absent, so the recorded-only p95 describes observed events. The verified-frame latency is the primary comparison across every interaction.

## Individual action latency (ms)

| Scenario    | Action             | C2N p50 | AG p50 | C2N p95 | AG p95 |
| ----------- | ------------------ | ------: | -----: | ------: | -----: |
| flat-250k   | Scroll down        |    49.2 |   65.2 |    82.7 |   80.9 |
| flat-250k   | Scroll up          |    49.2 |   65.7 |    49.7 |   97.7 |
| flat-250k   | Sort asc           |   149.3 |  647.3 |   149.5 |  731.6 |
| flat-250k   | Sort desc          |   165.8 |  799.2 |   166.2 |  913.8 |
| flat-250k   | Clear sort         |    32.3 |   47.7 |    32.9 |   49.3 |
| flat-250k   | Filter score ≥ 25% |    32.1 |   80.7 |    32.7 |   97.0 |
| flat-250k   | Filter score ≥ 75% |    32.3 |   65.0 |    32.8 |   93.5 |
| flat-250k   | Clear filter       |    32.0 |   31.9 |    32.5 |   32.6 |
| flat-250k   | Hide column        |    32.2 |   31.1 |    32.9 |   32.3 |
| flat-250k   | Show column        |    32.3 |   30.8 |    32.7 |   31.9 |
| flat-250k   | Remove column      |    32.2 |   31.6 |    32.7 |   32.4 |
| flat-250k   | Add column         |    32.0 |   32.1 |    32.8 |   32.6 |
| flat-250k   | Expand column      |    32.0 |   29.1 |    32.7 |   32.4 |
| flat-250k   | Restore width      |    32.1 |   27.9 |    32.8 |   29.7 |
| wide-10k    | Scroll down        |    48.8 |   65.6 |    82.1 |   82.6 |
| wide-10k    | Scroll up          |    48.0 |   65.6 |    49.1 |   99.4 |
| wide-10k    | Scroll right       |    48.4 |   65.7 |    49.6 |   83.0 |
| wide-10k    | Scroll left        |    48.4 |   65.5 |    49.4 |   81.0 |
| wide-10k    | Sort asc           |    31.8 |   47.6 |    32.8 |   48.8 |
| wide-10k    | Sort desc          |    32.2 |   47.5 |    33.0 |   49.1 |
| wide-10k    | Clear sort         |    31.8 |   32.3 |    32.9 |   33.0 |
| wide-10k    | Filter score ≥ 25% |    31.4 |   32.1 |    32.8 |   32.6 |
| wide-10k    | Filter score ≥ 75% |    31.2 |   31.6 |    45.3 |   32.9 |
| wide-10k    | Clear filter       |    31.5 |   31.7 |    32.1 |   32.8 |
| wide-10k    | Hide column        |    31.2 |   29.5 |    32.2 |   32.3 |
| wide-10k    | Show column        |    31.2 |   29.8 |    33.0 |   30.5 |
| wide-10k    | Remove column      |    31.3 |   31.8 |    47.4 |   32.8 |
| wide-10k    | Add column         |    31.5 |   32.1 |    32.8 |   32.9 |
| wide-10k    | Expand column      |    31.3 |   27.3 |    32.8 |   31.9 |
| wide-10k    | Restore width      |    31.2 |   27.4 |    32.9 |   28.8 |
| wrapped-10k | Scroll down        |    48.3 |   64.3 |    66.0 |   65.7 |
| wrapped-10k | Scroll up          |    48.5 |   64.4 |    49.5 |   80.9 |
| wrapped-10k | Sort asc           |    32.1 |   31.4 |    32.6 |   49.5 |
| wrapped-10k | Sort desc          |    31.1 |   32.0 |    32.7 |   33.0 |
| wrapped-10k | Clear sort         |    32.0 |   31.6 |    32.8 |   32.7 |
| wrapped-10k | Filter score ≥ 25% |    32.0 |   31.7 |    32.3 |   32.9 |
| wrapped-10k | Filter score ≥ 75% |    31.8 |   31.2 |    32.7 |   32.8 |
| wrapped-10k | Clear filter       |    32.3 |   31.6 |    32.7 |   32.7 |
| wrapped-10k | Hide column        |    31.9 |   30.8 |    32.9 |   32.1 |
| wrapped-10k | Show column        |    32.1 |   30.4 |    32.6 |   32.0 |
| wrapped-10k | Remove column      |    31.7 |   31.2 |    32.7 |   32.3 |
| wrapped-10k | Add column         |    32.2 |   31.7 |    32.9 |   32.8 |
| wrapped-10k | Expand column      |    31.7 |   29.6 |    32.8 |   31.0 |
| wrapped-10k | Restore width      |    32.2 |   28.9 |    32.7 |   31.3 |

Scroll uses the physical viewport wheel events, sorting clicks each grid’s own score header, and the same trusted keyboard commands drive public filtering and column APIs. A visible-state assertion checks each update, including sorted cell text, filtered row count and first row, column presence and width. The filter and column commands measure the grid response following an application action. Popup opening, input debounce and external toolbar rendering are separate UI workloads. This is a controlled laboratory interaction comparison; field INP depends on real application usage and devices.
