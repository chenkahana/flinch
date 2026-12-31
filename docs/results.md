# All the results

The tables on this page are written by `npm run docs` from the raw files in `demos/*/results`, so they can't drift from the data. Times are in milliseconds and are medians, unless a line says otherwise. Everything was measured on 29 and 30 December 2026 (UTC) with Blood 0.0.26 and React 19.3.

## Read this first

- **The cloud computer has no browser.** Its times are each version's own work on a stand-in page. Layout and drawing are left out, and in a browser they hide much of a lead.
- **The phone is one iPhone**, in the browser view of the Claude app. Its clock counts whole milliseconds.
- **Both GitHub versions are our rebuilds** from [GitHub's article](https://github.blog/engineering/architecture-optimization/the-uphill-climb-of-making-diff-lines-performant/), not GitHub's code. Our times can't be compared with GitHub's own, because the machine, the page and the clock differ.
- **Two other Blood projects haven't been measured:** [HEM](https://github.com/codeffe/hem), a small experiment that keeps its lists of readers in JavaScript, and [Vessel](https://github.com/handotdev/vessel), which uses Blood on the server and React for the pages.
- **The numbers in [Next to other frameworks](compare.md) are the newest runs**: race 4 on the phone and round 3 in the lab. Round 2's are below too, and differ a little.
- **Only medians count.** Averages and slowest times from a phone catch whatever else the phone was doing. The reason is [below](#a-few-slow-moments).

## Where Flinch loses

- **Plain JavaScript is faster.** Hand-written code without a framework opened the review in 89 ms in the lab, against 136 for Flinch and 182 for Solid ([the table demo](../demos/table/README.md#the-code-review-page-with-two-more-rivals)).
- **It's a bigger download than small JavaScript frameworks:** 26 KB compressed in the table demo, against 6 KB for Solid.
- **In js-framework-benchmark, plain JavaScript is faster**, by 6% by the benchmark's own score, and Solid and Svelte are level with Flinch when every tenth row changes. Solid and Svelte are smaller downloads. [The table](../README.md#benchmark), and [how it was measured](../demos/table/public-benchmark/README.md).
- **blood-web's `slots` posts a comment with less work**, and ties with Flinch on most other clicks.
- **It takes more code than React here:** 206 lines for the page, against 107.
- **With every row on the page, its median for selecting a line on the iPhone was the slowest of the five.** Compared line by line, there was [no steady winner](#on-an-iphone-race-4-every-row-in-a-fair-order) against `slots`.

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
  <img src="../charts/open-review-phone-light.svg" width="560" alt="Bar chart. Time until the review is on an iPhone's screen: GitHub's old design 356 ms, GitHub's rewrite 320 ms, Flinch 217 ms.">
</picture>
<!-- end -->

- **On clicks, Flinch and the rewrite tie.** The gaps are smaller than the spread between tries.
- **Opening is the one clear win**, and it rests on three tries of each.
- **Part of the old design's gap may be the page itself**, since it has 13% more elements.
- **Most of a click comes after the framework is done.** That the number of page elements causes it is our reading. The test for it is the "only visible rows" mode, which hasn't been run on a phone.

### On the cloud computer, the whole review on the page

Node 22, five runs of each version. No layout, no drawing, no slowdown. Each run clicks 12 times, so "slowest" is the slowest of 12.

<!-- table:review-cloud -->
|  | GitHub's old design (rebuilt) | GitHub's rewrite (rebuilt) | Flinch |
| --- | --- | --- | --- |
| Components | 191,176 | 44,409 | 15,041 |
| Page elements, colour spans not counted | 220,978 | 191,610 | 191,610 |
| Memory, MB | 236 | 131 | 76 |
| Components re-run to select a line | 12,716 | 7 | 2 |
| Select a line, ms | 13 | 0.67 | 0.031 |
| Select a line, slowest of 12, ms | 99 | 1.5 | 0.091 |
| Drag the selection one row, ms | 11 | 0.59 | 0.019 |
| Open a comment box, ms | 0.7 | 0.77 | 0.039 |
| Post a comment, ms | 11 | 0.59 | 0.064 |
| Fold a file, ms | 16 | 7 | 0.18 |
| Unfold it, ms | 18 | 5.3 | 3.6 |
| Open the review, ms | 334 | 223 | 118 |
<!-- end -->

### On the cloud computer, only the visible rows of the review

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

## Round 3: against Anomaly's blood-web

The same review page, built twice on [blood-web](https://github.com/anomalyco/blood-web), at commit `84b98590` of 29 December 2026, and raced against the others.

- **blood-web** is its main way, `View`: the page is drawn again after every event, and `View.memo` skips each row whose revision number is unchanged.
- **blood-web, updated by hand** is its `slots`: nothing is drawn again or compared, and the developer writes every change to the page.

Both run on blood-web's own browser code, unchanged, and are compiled with the same compiler and settings as Flinch. After random clicks, all five versions show the same page.

**Don't compare these opening times with round 2's.** How a module starts was changed: each Blood module now starts once and is used again, as an app would do it. Before that, a second start made blood-web's opening far slower, for a reason we didn't find.

### On an iPhone, round 3

The same phone and the same quarter of the review as in round 2. In each cell, the first median is until the page has changed and is laid out, and the second is until the next frame is drawn too.

<!-- table:race3-phone -->
| Page changed / next frame drawn, ms | GitHub's old design (rebuilt) | GitHub's rewrite (rebuilt) | blood-web | blood-web, updated by hand | Flinch |
| --- | --- | --- | --- | --- | --- |
| Select a line | 3.5 / 91 | 2 / 78 | 5 / 74 | 4 / 75 | 1.5 / 75 |
| Drag the selection one row | 4 / 93 | 2 / 81 | 2 / 77 | 2 / 78 | 2 / 77 |
| Open a comment box | 3 / 60 | 3 / 57 | 4 / 56 | 4 / 57 | 3 / 52 |
| Post a comment | 4 / 93.5 | 3 / 83 | 3 / 78 | 3 / 78 | 2 / 79 |
| Fold a file | 13 / 82.5 | 12 / 74 | 13 / 70.5 | 13 / 69 | 12 / 69.5 |
| Unfold it | 32 / 106 | 29.5 / 95 | 33.5 / 81.5 | 32.5 / 83 | 24.5 / 87 |
| Open the review | 287 / 356 | 254 / 320 | 222 / 288 | 203 / 274 | 155 / 217 |
| Nothing happens | 0 / 17 | 0 / 17 | 0 / 17 | 0 / 17 | 0 / 17 |
| Page elements | 64,152 | 56,558 | 56,558 | 56,558 | 56,558 |
<!-- end -->

<!-- chart:blood-web-open-phone -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../charts/blood-web-open-phone-dark.svg">
  <img src="../charts/blood-web-open-phone-light.svg" width="560" alt="Bar chart. Time until the review is on an iPhone's screen: React, GitHub's old design 356 ms, React, GitHub's rewrite 320 ms, blood-web 288 ms, blood-web, updated by hand 274 ms, Flinch 217 ms.">
</picture>
<!-- end -->

<!-- chart:blood-web-clicks-phone -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../charts/blood-web-clicks-phone-dark.svg">
  <img src="../charts/blood-web-clicks-phone-light.svg" width="560" alt="Bar chart of four actions on an iPhone, until the next picture is drawn, in milliseconds, for blood-web, blood-web updated by hand and Flinch. Select a line: 74, 75, 75. Open a comment box: 56, 57, 52. Post a comment: 78, 78, 79. Unfold a file: 81.5, 83, 87.">
</picture>
<!-- end -->

- **Flinch wins at opening**, as it did in round 2.
- **On clicks, Flinch and both blood-web pages tie**, within 6 ms on every action. Flinch is ahead on some and behind on others.
- **GitHub's rewrite is 3 to 8 ms behind Flinch on clicks.** That's too small a gap, from one run, to call a win. In round 2 it was 0 to 3 ms.
- **Flinch's big lead over blood-web's main way in the lab can't be felt here.** Drawing takes nearly all of the time.

#### A few slow moments

Four of Flinch's 54 drags took 124 to 207 ms, and one of its 18 selections took 144, where about 76 is usual. We looked into it, because it would matter:

- **It wasn't Flinch's own work.** Each of those steps had changed the page within 2 ms, and after a drag or a selection Flinch leaves nothing to run later (`test/after-shown.mjs`). 20,000 drags in a row, in the lab, don't grow its memory or slow it down (`bench/long.mjs`).
- **They came in two short bursts**, about 33 and 59 seconds into the race. One of them also hit an empty wait, when nothing had been asked of any version.
- **The likely cause is the phone or Safari being busy with something else.** That's a guess, and we can't test it without Safari.

That's why we publish only medians, which these moments don't move, and make no claim about how steady any version is.

#### The order wasn't even

There were three rounds, and Flinch ran fifth, fourth and third in them. It never ran first or second. Running late could have helped it or hurt it.

### On an iPhone, race 4: every row, in a fair order

This run had all 14,894 rows on the page, so don't compare it with the one above. There were five rounds in a random order, with every version once in every place. The clock is the same.

<!-- table:race4-phone -->
| Page changed / next frame drawn, ms | GitHub's old design (rebuilt) | GitHub's rewrite (rebuilt) | blood-web | blood-web, updated by hand | Flinch |
| --- | --- | --- | --- | --- | --- |
| Select a line | 15 / 424.5 | 17.5 / 458.5 | 53 / 405 | 49 / 339.5 | 12.5 / 474 |
| Drag the selection one row | 13 / 435 | 11 / 395.5 | 10 / 359 | 9.5 / 354.5 | 16 / 380 |
| Open a comment box | 15 / 247 | 18 / 276.5 | 19 / 301.5 | 19.5 / 288 | 18 / 268.5 |
| Post a comment | 27 / 531.5 | 23 / 465 | 14 / 425.5 | 24.5 / 463 | 21 / 423 |
| Fold a file | 72.5 / 527 | 66.5 / 473.5 | 71 / 449 | 74.5 / 470.5 | 71 / 430 |
| Unfold it | 81 / 565 | 75 / 511 | 76.5 / 493.5 | 79 / 526 | 70.5 / 476.5 |
| Open the review | 697 / 1144 | 604 / 965 | 623 / 979 | 577 / 943 | 562 / 907 |
| Nothing happens | 0 / 17 | 0 / 17 | 0 / 17 | 0 / 16.5 | 0 / 17 |
| Page elements | 246,069 | 216,701 | 216,701 | 216,701 | 216,701 |
<!-- end -->

- **Flinch opens first, by a little.** Its five tries overlap with those of every version but the old design.
- **Clicks are a tie.** With this many rows, the phone takes 250 to 570 ms to draw after a click, and that time swings a lot from one click to the next.
- **Selecting a line looks slower in Flinch, and this run doesn't show that it is.** On the same line in the same round, Flinch was drawn sooner than blood-web by hand 10 times and later 9 times, with one tie (`bench/pairs.mjs`). Every version had a fast and a slow stretch, and half of Flinch's 20 tries fell in its slow one. Flinch did lose all 6 of the late ones in rounds 4 and 5, so this part isn't settled.
- **It isn't extra work.** Replaying the race's exact steps, all five versions change the same two rows for a selection (`test/race-order.mjs`). Why Safari's drawing gets slower partway through, we don't know.

### On the cloud computer, the whole review on the page

Node 22, five runs of each version, no layout and no drawing. Each run clicks 12 times.

<!-- table:race3-cloud -->
|  | GitHub's old design (rebuilt) | GitHub's rewrite (rebuilt) | blood-web | blood-web, updated by hand | Flinch |
| --- | --- | --- | --- | --- | --- |
| Select a line, ms | 13 | 0.85 | 1.4 | 0.031 | 0.04 |
| Select a line, slowest of 12, ms | 50 | 2.3 | 2.2 | 0.21 | 0.09 |
| Drag the selection one row, ms | 11 | 0.63 | 0.93 | 0.019 | 0.018 |
| Open a comment box, ms | 0.76 | 0.83 | 0.94 | 0.069 | 0.04 |
| Post a comment, ms | 12 | 0.74 | 0.93 | 0.034 | 0.061 |
| Fold a file, ms | 14 | 7.3 | 3.7 | 1.5 | 0.18 |
| Unfold it, ms | 17 | 10 | 7.9 | 5.6 | 1.7 |
| Open the review the first time, ms | 503 | 292 | 394 | 253 | 182 |
| Open it again, ms | 363 | 234 | 286 | 192 | 121 |
| Memory, MB | 236 | 131 | 174 | 82 | 76 |
<!-- end -->

<!-- chart:blood-web-open -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../charts/blood-web-open-dark.svg">
  <img src="../charts/blood-web-open-light.svg" width="560" alt="Bar chart of opening the whole review for the first time: GitHub's old design 503 ms, GitHub's rewrite 292 ms, blood-web 394 ms, blood-web updated by hand 253 ms, Flinch 182 ms.">
</picture>
<!-- end -->

<!-- chart:blood-web-by-hand -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../charts/blood-web-by-hand-dark.svg">
  <img src="../charts/blood-web-by-hand-light.svg" width="560" alt="Bar chart in microseconds, blood-web updated by hand against Flinch. Select a line: 31 µs against 40 µs. Drag the selection one row: 19 µs against 18 µs. Open a comment box: 69 µs against 40 µs. Post a comment: 34 µs against 61 µs.">
</picture>
<!-- end -->

- Flinch and the hand-written version pay only for what changed. blood-web's main way pays for every row on every click.
- **The hand-written version ties Flinch on clicks and is faster at posting a comment.** Flinch is faster at opening a comment box, folding, unfolding and opening the page.
- GitHub's rewrite is faster than blood-web's main way at selecting, dragging and commenting on this page, and slower at folding.

### As the page grows

Selecting a line, in ms. The rows are a quarter and a half of the review's files, the whole review, and the review four times over. Three runs each, and five for the whole review.

<!-- table:race3-growth -->
| Rows on the page | GitHub's rewrite (rebuilt) | blood-web | blood-web, updated by hand | Flinch |
| --- | --- | --- | --- | --- |
| 2,862 | 0.47 | 0.2 | 0.028 | 0.035 |
| 6,711 | 0.61 | 0.53 | 0.032 | 0.018 |
| 14,894 | 0.85 | 1.4 | 0.031 | 0.04 |
| 59,576 | 0.67 | 5.7 | 0.028 | 0.022 |
<!-- end -->

<!-- chart:blood-web-growth -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../charts/blood-web-growth-dark.svg">
  <img src="../charts/blood-web-growth-light.svg" width="560" alt="Line chart of the time to select one line on pages of 2,862, 6,711, 14,894, 59,576 rows, in milliseconds. blood-web: 0.2, 0.53, 1.4, 5.7. React, GitHub's rewrite: 0.47, 0.61, 0.85, 0.67. blood-web, updated by hand: 0.028, 0.032, 0.031, 0.028. Flinch: 0.035, 0.018, 0.04, 0.022.">
</picture>
<!-- end -->

### Only the visible rows of the review, round 3

<!-- table:race3-visible -->
|  | GitHub's rewrite with TanStack Virtual (rebuilt) | blood-web | blood-web, updated by hand | Flinch |
| --- | --- | --- | --- | --- |
| Select a line, ms | 0.11 | 0.044 | 0.017 | 0.011 |
| Drag the selection one row, ms | 0.12 | 0.035 | 0.018 | 0.014 |
| Open a comment box, ms | 1.1 | 0.16 | 0.14 | 0.16 |
| Post a comment, ms | 0.94 | 0.18 | 0.14 | 0.18 |
| Scroll by three rows, ms | 0.12 | 0.053 | 0.045 | 0.02 |
| Jump somewhere else, ms | 1.1 | 0.65 | 0.55 | 0.16 |
| Open the review the first time, ms | 32 | 54 | 41 | 21 |
| Memory, MB | 3.9 | 13 | 11 | 8.4 |
<!-- end -->

All the Blood versions are far below what a person can notice here. blood-web is about even with Flinch on comments. Flinch is well ahead on jumping, and uses less memory than blood-web but more than React.

### In Bun, which runs Safari's engine

The whole review, three runs each. The order is mostly the same. Memory is left out, because Bun probably counts the Blood modules twice.

<!-- table:race3-safari-engine -->
|  | GitHub's old design (rebuilt) | GitHub's rewrite (rebuilt) | blood-web | blood-web, updated by hand | Flinch |
| --- | --- | --- | --- | --- | --- |
| Select a line, ms | 9.1 | 0.56 | 1.4 | 0.022 | 0.022 |
| Drag the selection one row, ms | 7.3 | 0.51 | 0.96 | 0.02 | 0.019 |
| Open a comment box, ms | 0.58 | 0.51 | 0.98 | 0.14 | 0.083 |
| Post a comment, ms | 7.3 | 0.67 | 0.93 | 0.068 | 0.09 |
| Fold a file, ms | 2.8 | 1.9 | 3 | 1.1 | 0.3 |
| Unfold it, ms | 11 | 6.2 | 13 | 5.2 | 4.5 |
| Open the review the first time, ms | 340 | 210 | 265 | 138 | 121 |
<!-- end -->

### Download size and code

Every Blood module is built for size here. The speeds above use the normal build.

<!-- table:race3-size -->
|  | GitHub's rewrite (rebuilt) | blood-web | blood-web, updated by hand | Flinch |
| --- | --- | --- | --- | --- |
| Download, compressed | 70 KB (84 KB with only the visible rows) | 90 KB | 54 KB | 41 KB |
| Lines of code | 113, plus 63 for only the visible rows | 279 | 394 | 264 |
<!-- end -->

Lines leave out blanks and comments, and count the HTML, the data types and what the browser calls. The Blood counts cover both modes.

### Notes on fairness

- Each version gets the events that it listens to: the mouse for React and Flinch, the pointer for blood-web. Typing the comment happens before the clock starts.
- Folding a file with an open comment box is left out of the check that all pages match. GitHub's old design loses the box, and the others keep it.
- blood-web has no scroll event, so its page reports scrolling as an `input` event.
- In this version of blood-web, `View.memo` can't be placed inside another `View.memo`, so its page remembers rows but not whole files. A test in `demos/review/rival/review_view` shows it.
- The price list of round 1 wasn't built in blood-web.

## The run that doesn't count

[`iphone-2026-12-29-race1-UNFAIR-CLOCK.json`](../demos/review/results/iphone-2026-12-29-race1-UNFAIR-CLOCK.json) is the first phone run of round 2. Don't use any number from it.

- **Clicks:** the race waited for React in a later task, and something of about 60 ms could land in that gap. Flinch finishes inside the event, so it never paid for it.
- **Opening:** each version was also charged for closing the one before it.

`demos/review/test/clock.mjs` runs a race page in a simulated browser and counts the steps that get charged for a drawing. In race 1 that was all 360 of React's clicks and none of Flinch's 180. In races 2, 3 and 4 it's nobody, on a machine that isn't busy. With four other tests running beside it, we once saw 1 React step charged.

What the 60 ms was isn't known. The guess was that Safari was drawing the step before. Race 2 tested that on the phone with an empty wait right after an unfold, and it took 0 or 1 ms in all 54 tries, so the guess wasn't confirmed. Race 3 timed an empty wait right after a change of its own. It took 50 to 72 ms in 4 of 18 tries for GitHub's rewrite, 2 for blood-web by hand and 2 for Flinch, and 0 or 1 ms otherwise. So a wait of about that size can turn up while nothing is being asked of any version. That would fit race 1, though here it happened far less often.

The cloud numbers were measured again with the fairer clock. The first set is in `demos/review/results/clock-1`.

## The raw files

| Folder | What's in it |
|---|---|
| `demos/market/results` | `node-thin`, `bun-thin`, `node-happy`, `node-all-10k`, `node-all-100k`: every cloud run, one per line. `iphone-2026-12-29.json`: the phone. `summary.json`: medians with the lowest and highest run |
| `demos/review/results/race-2-cloud` | `node-all`, `node-virtual`, `bun-all`, `bun-virtual`: every cloud run of round 2 |
| `demos/review/results/race-3-cloud` | The same for round 3, `size-*` for the growth table, `download.json`, and `mouse-move.txt`, a run of `bench/hover.mjs` |
| `demos/review/results` | `iphone-2026-12-29-race2.json`, `iphone-2026-12-30-race3.json` and `iphone-2026-12-30-race4.json`: the phone runs that count. `bench/slow-draws.mjs` puts a run's steps back in order and lists the slow ones |

In the raw files, `blood` is Flinch, `blood-web-view` and `blood-web-slots` are the two blood-web pages, `react-old` and `react-new` are GitHub's two designs, `react-memo` is everyday React, and `react-store` is React tuned by hand.
