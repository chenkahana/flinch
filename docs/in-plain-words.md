# Flinch in plain words

**When you touch something hot, your hand moves and the rest of you doesn't.** Flinch is an experiment in building web pages that way: when one thing changes, only the parts of the page that depend on it move.

It is written in [Blood](https://github.com/anomalyco/blood), a new programming language. This repo holds the working prototype, two demo pages, the rivals we raced them against, every measurement we took, and a plain explanation of all of it. You don't need to be a programmer to read this page.

**Where it stands, in five lines:**

- The idea works. There is a small working core and two demo pages.
- It opened a huge page faster than the four other versions we raced on an iPhone. It took 217 ms, and the best of the other four needed 274. That says nothing about frameworks we haven't raced.
- It doesn't make clicks faster in a way you could feel. That was a tie.
- [blood-web](#the-race-against-anomaly), the framework by the makers of Blood itself, can do far more than Flinch.
- It's a prototype on a very young language. Nobody should build a product on it yet.

## Contents

1. [The problem](#the-problem)
2. [The idea](#the-idea)
3. [One change, step by step](#one-change-step-by-step)
4. [The test: a page that really struggled](#the-test-a-page-that-really-struggled)
5. [What we measured](#what-we-measured)
6. [The race against Anomaly](#the-race-against-anomaly)
7. [What won and what didn't](#what-won-and-what-didnt)
8. [What's missing](#whats-missing)
9. [Who else is doing this](#who-else-is-doing-this)
10. [Words used here](#words-used-here)
11. [For programmers](#for-programmers)

## The problem

You open a long page, tap something small, and the page hesitates before it answers. You've felt this in web mail, in big spreadsheets and in online shops.

Often the reason is that the page does far too much work for a small change. Picture an office of a thousand people. One phone number changes, and everyone is asked to stop and check whether it matters to them. Nearly all of them say no. The answer is right, but the whole office stopped to get it.

Most web pages today are built with a toolkit called React, and by default it works a little like that. When something changes, React runs that part of the page again, along with everything inside it, and compares the result with what was there before. Developers can teach it to skip work, but they do much of that by hand, it's easy to get wrong, and it has to be kept up as the page grows.

## The idea

A spreadsheet already does this better. If cell C1 adds up A1 and B1, then changing A1 updates C1 and leaves the other ten thousand cells alone. You never told the spreadsheet which cells to update. It knew, because it saw which cells C1 reads.

Flinch does the same for a page. While each piece of the page is being drawn, Flinch notes what that piece reads. When something changes later, it already has the list of who cares.

<!-- chart:idea -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../charts/idea-dark.svg">
  <img src="../charts/idea-light.svg" width="560" alt="Two grids of squares. On the left, the usual way, a whole section of 48 squares is coloured. On the right, Flinch, two squares are coloured.">
</picture>
<!-- end -->

In the office, it's as if everyone who ever looked up that phone number had signed next to it. When it changes, you tell those two people and nobody else.

**This isn't our invention.** Spreadsheets have done it for decades, and so do some web toolkits, such as Solid and Svelte. What we wanted to find out is what happens when you build it on Blood, whose compiler (the program that checks code before it runs) can refuse some mistakes that other toolkits let through.

## One change, step by step

The first demo is a list of 100,000 made-up prices with a total at the top.

<!-- chart:how-it-works -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../charts/how-it-works-dark.svg">
  <img src="../charts/how-it-works-light.svg" width="560" alt="A flow with three steps. 1: a price changes, row 4 goes from 12.50 to 13.50. 2: Flinch looks up who read that price and finds two pieces, row 4 and the total at the top. 3: only those two run again, and 99,999 other rows are left alone.">
</picture>
<!-- end -->

Here is the real code for one row of that list, slightly shortened. Reading it line by line is easier than it looks:

```
fn row(m: Market, slot: u32, mut v: live.View) {
    let i = m.shown.at(slot.to_u64(), mut v).to_u64()   // which row am I showing?
    let price = m.price.at(i, mut v)                    // what's its price?
    v.text(NAME, m.name[i])                             // write the name
    v.text(PRICE, money(price))                         // write the price
}
```

The second and third lines are the important ones. By asking for the price, the row also signs up to hear about it. Nothing else in the code says "update this row when that price changes", because nothing else is needed.

And this is everything that happens when you tap a row to raise its price by 1.00:

```
m.price.set(i, m.price.peek(i, g) + 100, mut g)
```

It changes the number, and that's all. The row and the total follow by themselves.

## The test: a page that really struggled

A demo we invent proves little, so we picked a real page that had this problem: GitHub's page for reviewing changes to code. GitHub [wrote about it](https://github.blog/engineering/architecture-optimization/the-uphill-climb-of-making-diff-lines-performant/) in April 2026. On large reviews the page grew sluggish. They fixed it with a careful rewrite, still in React, and in their own test the time to answer a click fell from about 450 ms to about 100.

That made it a good test, with a clear question: **can plain code on Flinch reach what took GitHub a careful rewrite?**

So we built the same page three times and gave each one the same review to show. It's a real change to React's own code, with about 13,900 changed lines.

| | What it is |
|---|---|
| **GitHub's old design** | Our rebuild in React, from GitHub's description |
| **GitHub's rewrite** | Our rebuild in React, from GitHub's description |
| **Flinch** | The same page, written plainly in Blood |

The two GitHub versions aren't GitHub's code, which we don't have. They come close in size: our old version has about 191,000 pieces, where GitHub reported 183,504. Still, our times can't be compared with GitHub's own, because the computer, the page and the stopwatch are all different.

## What we measured

A quick guide to the numbers: **ms** is a millisecond, a thousandth of a second. A screen that shows 60 pictures a second shows each one for about 17 ms. Under roughly 100 ms, most people feel an answer as instant.

### Opening the page: Flinch wins

<!-- chart:open-review-phone -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../charts/open-review-phone-dark.svg">
  <img src="../charts/open-review-phone-light.svg" width="560" alt="Bar chart. Time until the review is on an iPhone's screen: GitHub's old design 356 ms, GitHub's rewrite 320 ms, Flinch 217 ms.">
</picture>
<!-- end -->

On an iPhone, with a quarter of the review (3,854 rows) on the page, Flinch was on the screen in 217 ms, against 320 for GitHub's rewrite and 356 for its old design. That's **32% sooner** than the rewrite and **39% sooner** than the old design.

It's only three tries each, on one phone. But the run before it, on the same phone, gave the same picture: 240 ms in Flinch, 332 in the rewrite and 378 in the old design.

With all 14,894 rows on the page, Flinch was still first, by less: 907 ms, against 965 for the rewrite and 1,144 for the old design. That run had five tries each, in a fair random order.

### Clicking around: a tie

<!-- chart:clicks-phone -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../charts/clicks-phone-dark.svg">
  <img src="../charts/clicks-phone-light.svg" width="560" alt="Bar chart of six actions on an iPhone, until the next picture is drawn, in milliseconds, for GitHub's old design, GitHub's rewrite and Flinch. Select a line: 91, 78, 75. Drag the selection one row: 93, 81, 77. Open a comment box: 60, 57, 52. Post a comment: 93.5, 83, 79. Fold a file: 82.5, 74, 69.5. Unfold it: 106, 95, 87.">
</picture>
<!-- end -->

Selecting a line took 75 ms in Flinch and 78 in the rewrite. Flinch was 3 to 8 ms ahead of the rewrite in this run, and 0 to 3 in the one before. That's too little to feel, and too little to call a win. Both beat the old design, though part of that may be that the old design puts 13% more elements on the page.

### Why a faster framework didn't make clicks faster

<!-- chart:one-click-phone -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../charts/one-click-phone-dark.svg">
  <img src="../charts/one-click-phone-light.svg" width="560" alt="Stacked bar chart of selecting one line on an iPhone. The page is changed after 3.5 ms in GitHub's old design, 2 ms in the rewrite and 1.5 ms in Flinch. The next picture is drawn after 91, 78 and 75 ms.">
</picture>
<!-- end -->

Flinch and the rewrite both finish changing the page within about 2 ms. The rest of the time passes afterwards, most likely while Safari redraws a page of about 57,000 elements. No framework can shorten that by thinking less. Only a page with fewer elements would help, and that's the most promising next step.

### Behind the scenes: far less work

In the lab, a cloud computer without a browser, we could look at the framework's work alone. When you select one line, 12,716 pieces ran again in the old design, 7 in the rewrite and 2 in Flinch.

<!-- chart:pieces-rerun -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../charts/pieces-rerun-dark.svg">
  <img src="../charts/pieces-rerun-light.svg" width="560" alt="Bar chart. Pieces that run again when one line is selected: GitHub's old design 12,716, GitHub's rewrite 7, Flinch 2.">
</picture>
<!-- end -->

Its own work for that click took 0.04 ms in Flinch, 0.85 in the rewrite and 13 in the old design. That's a big gap on paper, but all three are shorter than one picture on the screen, so the phone hardly shows it. The old design did have slow moments: in a typical run, the slowest of its 12 clicks took 50 ms.

<!-- chart:own-work-lab -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../charts/own-work-lab-dark.svg">
  <img src="../charts/own-work-lab-light.svg" width="560" alt="Bar chart of the framework's own work to select a line, without a browser: GitHub's old design 13 ms, GitHub's rewrite 0.85 ms, Flinch 0.04 ms. One picture on a 60-per-second screen lasts 16.7 ms.">
</picture>
<!-- end -->

Flinch also kept the whole review open with the least memory: 76 MB, against 131 and 236.

<!-- chart:memory-lab -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../charts/memory-lab-dark.svg">
  <img src="../charts/memory-lab-light.svg" width="560" alt="Bar chart of memory: GitHub's old design 236 MB, GitHub's rewrite 131 MB, Flinch 76 MB.">
</picture>
<!-- end -->

### The price list: a big lead that nobody can feel

<!-- chart:one-price-phone -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../charts/one-price-phone-dark.svg">
  <img src="../charts/one-price-phone-light.svg" width="560" alt="Bar chart, in milliseconds, for one changed price on an iPhone. Flinch: 0.024. Plain JavaScript, same idea: 0.023. React, tuned by hand: 0.025. React with its compiler: 0.476. React, the usual way: 0.505.">
</picture>
<!-- end -->

On the list of 100,000 prices, Flinch was about 21 times faster than everyday React on an iPhone. It tied React that we had tuned by hand. And the slowest of them, 0.5 ms, is already instant.

### The same idea without Blood

<!-- chart:same-idea-lab -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../charts/same-idea-lab-dark.svg">
  <img src="../charts/same-idea-lab-light.svg" width="560" alt="Two bar charts, in microseconds. One price changes: Flinch 1.6, Plain JavaScript, same idea 0.5, React, tuned by hand 8.0. A thousand prices change: Flinch 18, Plain JavaScript, same idea 245, React, tuned by hand 140.">
</picture>
<!-- end -->

We also wrote the price list in plain JavaScript, the ordinary language of web pages, using the same trick of noting who reads what. It beat Flinch when one price changed and lost when a thousand did. So **most of the speed comes from the idea, not from Blood**.

### An earlier run that doesn't count

Our first phone run of the review page showed Flinch far ahead on clicks. The stopwatch was unfair: it sometimes charged React for time that Flinch never paid for, and it charged each version for closing the one before it. We fixed it and ran again, and every phone number for the review page on this page comes from that second run. The bad run is still in the repo, clearly marked, so anyone can check the mistake.

## The race against Anomaly

[Anomaly](https://github.com/anomalyco) is the company that makes Blood. In December 2026 it also started [blood-web](https://github.com/anomalyco/blood-web), its own framework for building web pages in Blood. That makes it our closest rival, so we built the same review page on it and raced again.

The two frameworks find a change in different ways. Think of a night guard who has to find the one door that was opened:

- **blood-web** walks past every door on each round. It's quick, because every door has a number on it that shows whether something changed, and only a door with a new number gets opened. The programmer has to keep those numbers right.
- **Flinch** has a bell on every door. The guard goes straight to the one that rang, and nobody has to maintain anything.

blood-web has a second way too: the programmer writes every single update to the page by hand. That's more work, but the page gets there faster. We raced both.

### On an iPhone: Flinch opens first, and clicks tie

<!-- chart:blood-web-open-phone -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../charts/blood-web-open-phone-dark.svg">
  <img src="../charts/blood-web-open-phone-light.svg" width="560" alt="Bar chart. Time until the review is on an iPhone's screen: GitHub's old design 356 ms, GitHub's rewrite 320 ms, blood-web 288 ms, blood-web, updated by hand 274 ms, Flinch 217 ms.">
</picture>
<!-- end -->

Flinch opened the review 21% sooner than the hand-written version and 25% sooner than blood-web's usual way.

<!-- chart:blood-web-clicks-phone -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../charts/blood-web-clicks-phone-dark.svg">
  <img src="../charts/blood-web-clicks-phone-light.svg" width="560" alt="Bar chart of four actions on an iPhone, until the next picture is drawn, in milliseconds, for blood-web, blood-web updated by hand and Flinch. Select a line: 74, 75, 75. Open a comment box: 56, 57, 52. Post a comment: 78, 78, 79. Unfold a file: 81.5, 83, 87.">
</picture>
<!-- end -->

On clicks, **it's a tie**. The three were within 6 ms of each other on every action. Flinch was a little ahead at opening a comment box, and a little behind at unfolding a file.

That was one run on one phone, and the order wasn't quite fair: Flinch never got to run first or second in a round. So we mixed the order evenly and ran it again, with all 14,894 rows. Flinch opened first by a little: 907 ms, against 943 for the hand-written version and 979 for blood-web's usual way. Clicks were a tie again.

To see how the frameworks themselves differ, we have to take the browser's drawing away. The rest of this section does that, in the lab.

### In the lab: Flinch goes straight there

<!-- chart:blood-web-click -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../charts/blood-web-click-dark.svg">
  <img src="../charts/blood-web-click-light.svg" width="560" alt="Bar chart of the framework's own work to select a line: GitHub's rewrite 0.85 ms, blood-web 1.4 ms, blood-web updated by hand 0.031 ms, Flinch 0.04 ms.">
</picture>
<!-- end -->

Selecting a line in the whole review took blood-web 1.4 ms and Flinch 0.04. Written by hand, blood-web took 0.031, which is as good as Flinch.

The walk past every door gets longer as the page grows. On a page four times as long, blood-web needed 5.7 ms, while Flinch and the hand-written version didn't change.

<!-- chart:blood-web-growth -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../charts/blood-web-growth-dark.svg">
  <img src="../charts/blood-web-growth-light.svg" width="560" alt="Line chart of the time to select one line on pages of 2,862, 6,711, 14,894, 59,576 rows, in milliseconds. blood-web: 0.2, 0.53, 1.4, 5.7. GitHub's rewrite: 0.47, 0.61, 0.85, 0.67. blood-web, updated by hand: 0.028, 0.032, 0.031, 0.028. Flinch: 0.035, 0.018, 0.04, 0.022.">
</picture>
<!-- end -->

Even 5.7 ms is hard to notice, and on the phone the gap disappears behind the drawing. So this is a difference in how the two work, not one you'd feel on this page.

### Written by hand, it's even

<!-- chart:blood-web-by-hand -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../charts/blood-web-by-hand-dark.svg">
  <img src="../charts/blood-web-by-hand-light.svg" width="560" alt="Bar chart in microseconds, blood-web updated by hand against Flinch. Select a line: 31 µs against 40 µs. Drag the selection one row: 19 µs against 18 µs. Open a comment box: 69 µs against 40 µs. Post a comment: 34 µs against 61 µs.">
</picture>
<!-- end -->

Against the hand-written version, clicks are close to a tie. Flinch opens a comment box faster, and **blood-web posts a comment faster**, in a bit more than half the time. What Flinch offers here isn't speed. It gets there while the programmer writes none of those updates.

### What blood-web does better

- **It does far more.** It can prepare pages on a server before they reach you, move between pages, fetch data and animate. It also has tools that update a page while you're still writing it. Flinch has none of that.
- **It ties on clicks** on a phone. Written by hand, it posts comments faster in the lab.
- **It comes from the people who make the language**, so it will probably grow with it.

Both are very young. blood-web says about itself that it's "experimental and very early", and we raced the version of 29 December 2026. A newer one may do better.

## What won and what didn't

| Question | Answer |
|---|---|
| Does it open a huge page faster? | **Yes**, faster than the four others we raced, on the one phone we tried |
| Are clicks faster than well-tuned React? | **No**, it's a tie |
| Are updates faster than everyday React? | **Yes**, by a lot, but on the price list both feel instant |
| Does it beat blood-web? | **On opening the page, yes. On clicks, no**, it's a tie on a phone. In the lab it does far less work than blood-web's usual way, and about as much as the hand-written one |
| Does it need less memory? | **Yes** with the whole review on the page. **No** when only the visible rows are, because it keeps its own copy of the data |
| Does it need hand-tuning? | **No.** It matched the rewrite without any of React's speed tricks |
| Is there less code to write? | **Not than React**: 206 lines, against 107 for the rewrite. blood-web needs more: 279 lines, or 394 by hand, against 264 for Flinch counted the same way |
| Is it the smallest? | **No.** The plain JavaScript version is 3 KB to download, against 23 KB for Flinch and 70 KB for React |

<!-- chart:code-length -->
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../charts/code-length-dark.svg">
  <img src="../charts/code-length-light.svg" width="560" alt="Bar chart of lines of code: GitHub's old design 142, GitHub's rewrite 107, Flinch 206.">
</picture>
<!-- end -->

So the honest pitch isn't "faster clicks than React". It's "about as fast as carefully tuned React, without the tuning", plus a faster opening.

## What's missing

**Some mistakes still slip through.** Flinch only follows data that is stored in its own containers. If a programmer keeps something in ordinary storage and then changes it, the page shows the old value and nobody gets a warning. There is also a way to read a followed value without signing up for it. We tried both, and the compiler accepts them. Closing these two holes matters more than any speed number, because the promise is that the page is never out of date.

**Blood is very young.** Its makers call it "early pre-alpha" and say that it will change a lot, with no promise that today's code will work with later versions.

**The phone results come from one iPhone**, with three runs of this page, and three to five openings for each version in a run. Other phones and other browsers haven't been tried.

**It's a small prototype.** These things exist today:

- the core that notes who reads what, with its tests
- the two demo pages, and the React and blood-web versions they race against
- three kinds of mistake that the compiler already refuses: changing data while drawing, reaching around the tracking, and using the clock without declaring it

These are only ideas, and none of them is built:

- keeping only what's on the screen on the page, automatically
- reading files, databases and the network as if they were plain data
- a list, for every piece of a page, of what it's allowed to touch, such as the network
- making the programmer say what to show when something fails to load
- recording a session and playing it back to find a bug

## Who else is doing this

We aren't the first. We've raced against blood-web, and **we haven't measured the other two yet**:

- **[blood-web](https://github.com/anomalyco/blood-web)**, by Anomaly, the makers of Blood. It's the closest rival and far more complete. See [the race](#the-race-against-anomaly).
- **[HEM](https://github.com/codeffe/hem)**, a small experiment with an idea close to ours. It keeps its lists of readers in JavaScript.
- **[Vessel](https://github.com/handotdev/vessel)**, which uses Blood for the web server and React for the pages.

## Words used here

- **Framework:** a toolkit that programmers build pages with, so they don't start from nothing.
- **React:** the most widely used of these toolkits, made by Meta.
- **Blood:** a new programming language, made by Anomaly.
- **Piece, or component:** one part of a page, such as a row in a list. Pages are built from many of them.
- **Element:** one item on the page that the browser has to keep track of, such as a button or a word in colour.
- **Drawing:** when the browser turns the page into the picture you see.
- **Middle value, or median:** line up all the tries from fastest to slowest and take the one in the middle. One odd try can't spoil it.

## For programmers

- [How it works](how-it-works.md): the core, the code, what the compiler refuses and what it doesn't.
- [All the results](results.md): every table, how it was measured and how far to trust it.
- [Running it](running.md): building, testing and racing it yourself, and what's in each folder.

The review used as test data is React's own code, and the blood-web pages run on Anomaly's code, both under the MIT licence. Flinch's own code is MIT too. The notices are in [THIRD-PARTY-NOTICES.md](../THIRD-PARTY-NOTICES.md).
