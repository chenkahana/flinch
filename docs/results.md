# All the results

The tables on this page are written by `npm run docs` from the raw files in `demos/*/results`, so they can't drift from the data. Times are in milliseconds and are medians, unless a line says otherwise. Everything was measured on 29 December 2026 (UTC) with Blood 0.0.26 and React 19.3.

## Read this first

- **The cloud computer has no browser.** Its times are each version's own work on a stand-in page. Layout and drawing are left out, and in a browser they hide much of a lead.
- **The phone is one iPhone**, in the browser view of the Claude app. Its clock counts whole milliseconds.
- **Both GitHub versions are our rebuilds** from [GitHub's article](https://github.blog/engineering/architecture-optimization/the-uphill-climb-of-making-diff-lines-performant/), not GitHub's code. Our times can't be compared with GitHub's own, because the machine, the page and the clock differ.
- **blood-web, HEM and Vessel haven't been measured.**

## Round 1: 100,000 live prices

Five versions of one list. They show the same page after each of 213 steps.

### On an iPhone

Only the visible rows are on the page. Layout is included and drawing isn't. Medians of five rounds.

<!-- table:prices-phone -->
|  | Flinch | React, tuned by hand | React, the usual way | React with its compiler | Plain JavaScript signals |
| --- | --- | --- | --- | --- | --- |
| One visible row changes | 0.024 | 0.025 | 0.51 | 0.48 | 0.023 |
| 100 random rows change | 0.018 | 0.019 | 0.55 | 0.48 | 0.02 |
| 1,000 random rows change | 0.026 | 0.031 | 0.71 | 0.58 | 0.057 |
| Scroll by one row | 0.021 | 0.024 | 0.035 | 0.037 | 0.021 |
<!-- end -->

<!-- chart:one-price-phone -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../charts/one-price-phone-dark.svg">
  <img src="../charts/one-price-phone-light.svg" width="560" alt="Bar chart, in milliseconds, for one changed price on an iPhone. Flinch: 0.024. Plain JavaScript, same idea: 0.023. React, tuned by hand: 0.025. React with its compiler: 0.476. React, the usual way: 0.505.">
</picture>
<!-- end -->

Flinch ties hand-tuned React and is about 20 to 30 times faster than everyday React when prices change. Half a millisecond is already instant, so nobody could feel it. Layout costs every version about 0.02 ms, which hides most of the gap that the cloud numbers show.

The phone's first-draw times are left out. That run also charged each version for closing the one before it. The raw file still holds them.

### On the cloud computer, visible rows only

Node 22, five runs of each version.

<!-- table:prices-cloud -->
|  | Flinch | React, tuned by hand | React, the usual way | React with its compiler | Plain JavaScript signals |
| --- | --- | --- | --- | --- | --- |
| One visible row changes | 0.0016 | 0.008 | 1.3 | 1.4 | 0.00051 |
| 100 random rows change | 0.003 | 0.019 | 2.7 | 3.2 | 0.025 |
| 1,000 random rows change | 0.018 | 0.14 | 2.5 | 3.1 | 0.25 |
| Scroll by one row | 0.0017 | 0.012 | 0.016 | 0.028 | 0.0007 |
| First draw, warmed up | 7.2 | 14 | 15 | 14 | 13 |
| Memory, MB | 6.4 | 14 | 14 | 14 | 22 |
<!-- end -->

<!-- chart:same-idea-lab -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../charts/same-idea-lab-dark.svg">
  <img src="../charts/same-idea-lab-light.svg" width="560" alt="Two bar charts, in microseconds. One price changes: Flinch 1.6, Plain JavaScript, same idea 0.5, React, tuned by hand 8.0. A thousand prices change: Flinch 18, Plain JavaScript, same idea 245, React, tuned by hand 140.">
</picture>
<!-- end -->

Plain JavaScript signals beat Flinch on one row and on scrolling, and lose when many rows change.

### The same in Bun, which runs Safari's engine

<!-- table:prices-safari-engine -->
|  | Flinch | React, tuned by hand | React, the usual way | React with its compiler | Plain JavaScript signals |
| --- | --- | --- | --- | --- | --- |
| One visible row changes | 0.0018 | 0.0072 | 0.61 | 0.61 | 0.00065 |
| 100 random rows change | 0.0033 | 0.0092 | 1.1 | 1.2 | 0.017 |
| 1,000 random rows change | 0.017 | 0.048 | 1.2 | 1.3 | 0.16 |
| Scroll by one row | 0.0019 | 0.01 | 0.011 | 0.02 | 0.00086 |
| First draw, warmed up | 7 | 4 | 4.1 | 3.8 | 5 |
<!-- end -->

Here Flinch **loses** the first draw to every other version. The memory figures from Bun are left out, because they probably count Flinch's memory twice.

### On the cloud computer, all 100,000 rows on the page

Three runs of each version.

<!-- table:prices-all-rows -->
|  | Flinch | React, tuned by hand | React, the usual way | React with its compiler | Plain JavaScript signals |
| --- | --- | --- | --- | --- | --- |
| One visible row changes | 0.0016 | 26 | 35 | 150 | 0.00063 |
| 100 random rows change | 0.14 | 31 | 54 | 192 | 0.32 |
| 1,000 random rows change | 1.5 | 48 | 64 | 178 | 3.5 |
| First draw, warmed up | 944 | 979 | 644 | 653 | 585 |
| Memory, MB | 260 | 519 | 391 | 450 | 322 |
<!-- end -->

React's delay on one change could be felt here. Drawing all the rows for the first time is mixed: Flinch takes longer than plain signals and two of the three React versions.

### Download size

Compressed with gzip, for the price list page.

<!-- table:prices-download -->
|  | Flinch | React, tuned by hand | React, the usual way | React with its compiler | Plain JavaScript signals |
| --- | --- | --- | --- | --- | --- |
| Download, compressed | 23 KB | 70 KB | 70 KB | 71 KB | 3 KB |
<!-- end -->

## Round 2: a huge code review

The page shows [React's pull request 38368](https://github.com/facebook/react/pull/38368): 73 files, 1,077 lines added, 12,823 removed, 14,894 rows in split view. A test clicks at random and checks that all versions show the same page after every action.

GitHub's published numbers, for a different pull request with 10,000 changed lines, on a laptop slowed down four times:

| GitHub's own numbers | Old design | Rewrite |
|---|---|---|
| Components | ~183,504 | ~50,004 |
| Page elements | ~200,000 | ~180,000 |
| Memory | ~150 to 250 MB | ~80 to 120 MB |
| Time to answer a click (INP) | ~450 ms | ~100 ms |

For its largest pull requests, GitHub also keeps only the visible lines on the page. That took a click from 275 to 700+ ms down to 40 to 80 ms.

### On an iPhone

A quarter of the review, 3,854 rows, all on the page. Each cell has two medians. The first is until the page has changed and is laid out. The second is until the next frame is drawn too, which is closer to what a person sees. There are 18 tries for each click, 54 for dragging and 3 for opening.

<!-- table:review-phone -->
|  | GitHub's old design (rebuilt) | GitHub's rewrite (rebuilt) | Flinch |
| --- | --- | --- | --- |
| Select a line | 4 / 100.5 | 2 / 87 | 2 / 86.5 |
| Drag the selection one row | 4.5 / 106 | 2 / 92 | 2 / 91 |
| Open a comment box | 4 / 69.5 | 4 / 64 | 4 / 62.5 |
| Post a comment | 7 / 117.5 | 4 / 99.5 | 3 / 96.5 |
| Fold a file | 16 / 96.5 | 12.5 / 82.5 | 13.5 / 82.5 |
| Unfold it | 34 / 134 | 30 / 109 | 29 / 106.5 |
| Open the review | 299 / 378 | 267 / 332 | 176 / 240 |
| Nothing happens | 0 / 17 | 0 / 17 | 0 / 17 |
| Page elements | 64,152 | 56,558 | 56,558 |
<!-- end -->

<!-- chart:open-review-phone -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../charts/open-review-phone-dark.svg">
  <img src="../charts/open-review-phone-light.svg" width="560" alt="Bar chart. Time until the review is on an iPhone's screen: GitHub's old design 378 ms, GitHub's rewrite 332 ms, Flinch 240 ms.">
</picture>
<!-- end -->

- **On clicks, Flinch and the rewrite tie.** The gaps are smaller than the spread between tries.
- **Opening is the one clear win**, and it rests on three tries of each.
- **Part of the old design's gap may be the page itself**, since it has 13% more elements.
- **Most of a click comes after the framework is done.** That the number of page elements causes it is our reading. The test for it is the "only visible rows" mode, which hasn't been run on a phone.

### On the cloud computer, the whole review on the page

Node 22, five runs of each version. No layout, no drawing, no slowdown.

<!-- table:review-cloud -->
|  | GitHub's old design (rebuilt) | GitHub's rewrite (rebuilt) | Flinch |
| --- | --- | --- | --- |
| Components | 191,176 | 44,409 | 15,041 |
| Page elements, colour spans not counted | 220,978 | 191,610 | 191,610 |
| Memory, MB | 236 | 131 | 76 |
| Components re-run to select a line | 12,716 | 7 | 2 |
| Select a line, ms | 13 | 0.67 | 0.031 |
| Select a line, slowest 5%, ms | 99 | 1.5 | 0.091 |
| Drag the selection one row, ms | 11 | 0.59 | 0.019 |
| Open a comment box, ms | 0.7 | 0.77 | 0.039 |
| Post a comment, ms | 11 | 0.59 | 0.064 |
| Fold a file, ms | 16 | 7 | 0.18 |
| Unfold it, ms | 18 | 5.3 | 3.6 |
| Open the review, ms | 334 | 223 | 118 |
<!-- end -->

### On the cloud computer, visible rows only

<!-- table:review-visible -->
|  | GitHub's rewrite with TanStack Virtual (rebuilt) | Flinch |
| --- | --- | --- |
| Select a line, ms | 0.1 | 0.012 |
| Drag the selection one row, ms | 0.11 | 0.014 |
| Open a comment box, ms | 1 | 0.16 |
| Post a comment, ms | 0.93 | 0.17 |
| Scroll by three rows, ms | 0.11 | 0.019 |
| Jump somewhere else, ms | 1.1 | 0.16 |
| Open the review, ms | 12 | 9.2 |
| Memory, MB | 3.9 | 8.4 |
<!-- end -->

Flinch uses more memory here, because it keeps its own copy of the diff.

### Lines of code

Without blank lines and comments.

<!-- table:code-length -->
|  | Lines |
| --- | --- |
| GitHub's old design (rebuilt) | 142 |
| GitHub's rewrite (rebuilt) | 107 |
| The same, only visible rows on the page: added lines | 63 |
| Flinch, both modes and the data types, HTML not counted | 206 |
| Flinch's core, shared by every page | 438 |
<!-- end -->

## The run that doesn't count

[`iphone-2026-12-29-race1-UNFAIR-CLOCK.json`](../demos/review/results/iphone-2026-12-29-race1-UNFAIR-CLOCK.json) is the first phone run of round 2. Don't use any number from it.

- **Clicks:** the race waited for React in a later task, and something of about 60 ms could land in that gap. Flinch finishes inside the event, so it never paid for it.
- **Opening:** each version was also charged for closing the one before it.

`demos/review/test/clock.mjs` runs a race page in a simulated browser and counts the steps that get charged for a drawing. In race 1 that was all 360 of React's clicks and none of Flinch's 180. In race 2 it's nobody, on a machine that isn't busy. With four other tests running beside it, we once saw 1 React step charged.

What the 60 ms was isn't known. The guess was that Safari was drawing the step before. Race 2 tested that on the phone with an empty wait right after an unfold, and it took 0 or 1 ms in all 54 tries, so the guess wasn't confirmed.

The cloud numbers were measured again with the fairer clock. The first set is in `demos/review/results/clock-1`.

## The raw files

| Folder | What's in it |
|---|---|
| `demos/market/results` | `node-thin`, `bun-thin`, `node-happy`, `node-all-10k`, `node-all-100k`: every cloud run, one per line. `iphone-2026-12-29.json`: the phone. `summary.json`: medians with the lowest and highest run |
| `demos/review/results` | `node-all`, `node-virtual`, `bun-all`, `bun-virtual`: every cloud run. `iphone-2026-12-29-race2.json`: the phone run that counts |

In the raw files, `blood` is Flinch, `react-old` and `react-new` are GitHub's two designs, `react-memo` is everyday React, and `react-store` is React tuned by hand.
