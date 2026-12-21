# Scaled scrolling, filtering and column visibility optimization

December 20, 2026 · Apple M4 Pro · Chromium 153 · AG Grid Community 37.0.0 · C2N 1.0.42 (optimized working tree). These are the same workloads and profiles as the [previous optimization](optimization.md), with three measured repetitions per library and one discarded warmup. The [reference index](README.md) contains the original, previous and current raw reports.

## Changes

- Scaled uniform row virtualization retains its mounted row window while the overscan buffer covers the viewport and updates the two internal spacer heights directly when only the padding changes.
- Table virtualization clips the preceding overscan at the start of the dataset. For the wide benchmark this cuts the initial mounted rows from 30 to 24 and body cells from 420 to 336.
- Filtering prepares the first virtual window before resetting the scroll position. Simple field predicates use a compiled field reader, and comparison operands are normalized once per predicate.
- Column state changes reuse an indexed lookup when applying state and resolving widths, eliminating repeated searches through the state array.

## 250,000-row scrolling

Values are medians over the 3,600-pixel, 1.8-second continuous scroll, in milliseconds. Trusted vertical wheel latency is reported separately at p95. Lower is better.

| Measurement        | C2N previous 1× | C2N current 1× | AG Grid 1× | C2N previous 4× | C2N current 4× | AG Grid 4× |
| ------------------ | --------------: | -------------: | ---------: | --------------: | -------------: | ---------: |
| Renderer task time |           273.2 |          227.3 |      217.9 |           625.3 |          468.1 |      255.4 |
| Layout time        |            15.5 |           15.6 |       23.5 |            42.2 |           32.6 |       27.3 |
| Browser CPU        |           813.9 |          743.1 |      632.9 |         2,130.5 |        2,061.3 |    1,881.4 |
| Vertical wheel p95 |            79.8 |           81.4 |       80.4 |            80.9 |           81.9 |       82.1 |

At normal CPU, renderer task time fell 17%, from 273.2 ms to 227.3 ms, close to AG Grid at 217.9 ms. At 4× it fell 25%, from 625.3 ms to 468.1 ms. The original, pre-optimization 4× result was 650.1 ms. AG Grid still uses less renderer task time at 4× (255.4 ms). Both libraries maintained a median 60 animation callbacks per second in the continuous scroll. The wheel-event p95 remained around 81–82 ms for C2N.

## Filter and column-show interaction latency

Values are p95 milliseconds from the same trusted application keyboard commands and header clicks. Each interaction group has 36 measured actions per library, and show-column alone has 18.

| Operation        | C2N previous 1× | C2N current 1× | AG Grid 1× | C2N previous 4× | C2N current 4× | AG Grid 4× |
| ---------------- | --------------: | -------------: | ---------: | --------------: | -------------: | ---------: |
| 250k filter      |            31.9 |           31.6 |       31.8 |            48.3 |           32.6 |       89.7 |
| Wide filter      |            32.5 |           32.1 |       32.2 |            47.3 |           32.8 |       32.6 |
| Wide show column |            31.9 |           32.2 |       31.0 |            47.1 |           32.9 |       31.4 |
| Wide add column  |            31.9 |           31.6 |       32.1 |            33.0 |           32.7 |       32.8 |
| Wide resize      |            32.3 |           31.6 |       31.1 |            33.0 |           32.7 |       31.9 |
| Wide sort        |            32.1 |           32.4 |       46.7 |            49.0 |           32.9 |       49.0 |

The 4× filter p95 at 250,000 rows fell by 33%, while wide filter and show-column p95 fell by 31% and 30%, respectively. The 250k filter recorded no late actions in the current run (13.9% previously, 66.7% in AG Grid). Wide filter and wide show-column also recorded zero late actions. The median verified-state time for the wide show-column operation fell from 22.1 to 19.2 ms, comparable to AG Grid at 18.8 ms. At normal CPU all three targeted operations remained around 31–32 ms.

The independent 250k filter operation, which runs with sort applied, improved at 4× from 115.6 to 104.5 ms (AG Grid 475.3 ms).

## Wider regression comparison

| Continuous renderer task time (ms) | C2N previous 1× | C2N current 1× | AG Grid 1× |
| ---------------------------------- | --------------: | -------------: | ---------: |
| flat-1k vertical                   |           176.9 |          198.7 |      230.6 |
| flat-10k vertical                  |           192.3 |          199.6 |      226.7 |
| flat-100k vertical                 |           183.9 |          195.2 |      225.8 |
| flat-250k vertical                 |           273.2 |          227.3 |      217.9 |
| wide-10k vertical                  |           231.1 |          221.2 |      291.4 |
| wrapped-10k vertical               |           187.0 |          196.1 |      197.2 |
| wide-10k horizontal                |           248.3 |          228.9 |      280.5 |

The smallest flat workloads used slightly more renderer time in this rerun and still used less than AG Grid. Wide horizontal renderer time improved at both CPU rates (4× from 387.6 to 358.5 ms). Wide vertical renderer time at 4× increased from 350.2 to 371.7 ms, compared with AG Grid at 346.6 ms. Measured-height mount at normal CPU returned to 18.0 ms from 35.0 ms, with a similar 4× mount time.

## Memory and bundle size

| Normal CPU metric                            | C2N previous | C2N current | AG Grid |
| -------------------------------------------- | -----------: | ----------: | ------: |
| 250,000 rows mount (ms)                      |         19.4 |        18.6 |    64.4 |
| 250,000 rows mounted JS heap (MiB)           |         32.7 |        32.5 |    78.5 |
| Wide table mount (ms)                        |         27.4 |        22.5 |    37.6 |
| Wide table mounted JS heap (MiB)             |         19.0 |        18.8 |    22.6 |
| Measured height mount (ms)                   |         35.0 |        18.0 |    57.2 |
| Measured height mounted JS heap (MiB)        |          3.4 |         3.4 |     7.2 |
| Initial production bundle (gzip KiB)         |         88.2 |        88.6 |   276.8 |
| Total reachable production bundle (gzip KiB) |        118.1 |       118.5 |   276.8 |

See the [benchmark methodology](../../README.md) for what the timing, memory and bundle measurements include.
