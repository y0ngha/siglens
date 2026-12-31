---
title: Hammer / Shooting Star
aliases: [Hammer, Inverted Hammer, Hanging Man, Shooting Star]
summary: A single bar with one wick at least twice the body. Check the preceding trend before trusting the name.
seoTitle: Hammer, Inverted Hammer, Hanging Man, Shooting Star
seoDescription: Hammer, inverted hammer, hanging man and shooting star are told apart by wick direction and where they appear. See how SIGLENS names them and how they actually performed.
demoCaption: Synthetic, illustrative bars made for this explanation. A bar with a long lower wick at the end of a decline, and a bar with a long upper wick at the end of an advance.
faq:
  - q: How is a hammer different from a hanging man?
    a: The shape is the same; the location differs. Textbooks call a long lower wick after a decline a hammer and one after an advance a hanging man. SIGLENS also names them by the prior move, not by body color.
  - q: Does price rebound after a hammer?
    a: In Thomas Bulkowski's data a hammer was followed by a bullish reversal 60% of the time. That is only slightly better than even, so traders usually wait to see whether a later close rises above the hammer's high.
---

## How it looks

A bar with a small body, one wick at least twice as long as the body, and a short wick on the other side.

- Hammer, hanging man: a long lower wick. Textbooks call it a hammer (bullish signal) after a decline and a hanging man (bearish signal) after an advance.
- Inverted hammer, shooting star: a long upper wick. Textbooks call it an inverted hammer (bullish signal) after a decline and a shooting star (bearish signal) after an advance.

## What it tells you

A long wick is a trace of price reaching a level and being pushed back. A long lower wick means price fell and recovered; a long upper wick means it rose and was pushed back. That is why a long lower wick near support or a long upper wick near resistance carries meaning.

## How SIGLENS detects it

SIGLENS finds this family by comparing wick length with the body, and names each bar by the move before it. If the close fell by at least one [ATR](/guide/indicators/atr) (the average range of recent bars) over the prior 10 bars, the bar comes after a decline; if it rose by that much, after an advance. Body color does not matter.

- One wick is at least twice the body.
- The opposite wick is no longer than the body.
- If the body is at most 10% of the high-to-low range, the bar is classified first as a [doji](/guide/candlesticks/doji) and doesn't count here.
- With a long lower wick, the bar is a hammer after a decline and a hanging man after an advance.
- With a long upper wick, the bar is an inverted hammer after a decline and a shooting star after an advance.

If the prior move is smaller than one ATR, none of the four names is used. This only covers a short move, so check the larger trend on the chart yourself.

In the data of Thomas Bulkowski, who counted what price actually did after each pattern across decades of US stock charts and published the results in books, the four did not split as neatly as their names suggest:

- Hammer: 60% bullish reversal. Results were best when the bar was bullish.
- Shooting star: 59% bearish reversal.
- Hanging man: against the textbook, 59% continued upward and only 41% reversed down.
- Inverted hammer: by Bulkowski's definition (an inverted hammer after a long bearish bar), 65% continued downward and 35% reversed up.

So for the hanging man and inverted hammer, SIGLENS doesn't give the textbook reversal reading. Like the data, it reads them as the existing trend more often continuing.

## Watch out for

It matters more when the wick is at least three times the body, the bar touches support or resistance, and volume is above normal. To read it as upward, a later close must rise above the bar's high; to read it as downward, a later close must fall below its low. Ignore it in a sideways market (where [ADX](/guide/indicators/adx), which measures trend strength, is below 20 and there is no clear direction), and on very short timeframes the wick ratio is unstable.
