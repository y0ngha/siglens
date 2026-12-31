---
title: Advance Block / Ladder Bottom
aliases: [Advance Block, Ladder Bottom, Three-Bar Advance Block, Stalling Candles]
summary: "Three rising bars losing strength (advance block) and a three-bar rebound after a decline (ladder bottom). Both are weak clues."
seoTitle: "Advance Block and Ladder Bottom: Meaning and Signals"
seoDescription: What the advance block and ladder bottom look like, and why, contrary to the textbook, the advance block was more often followed by further gains.
demoCaption: Synthetic, illustrative bars made for this explanation. Three bullish bars with shrinking bodies and lengthening upper shadows (an advance block).
faq:
  - q: Is an advance block a bearish signal?
    a: Textbooks call it a bearish reversal at the end of an advance, but in Bulkowski's data 64% continued upward and only 36% reversed down.
  - q: How many bars is a ladder bottom originally?
    a: Bulkowski defines it with five bars. The three-bar version SIGLENS uses is an approximation, so treat the figures as a rough guide.
---

## How it looks

- Advance block: three bullish bars in a row, with bodies getting smaller and upper shadows getting longer. The shape shows upward push fading. Textbooks read it as a bearish reversal at the end of an advance.
- Ladder bottom (SIGLENS' three-bar version): two bearish bars in a row (the second has a large body and opens inside the first body), then a bullish bar that opens above the second bearish bar's open and closes above the first bearish bar's open. Textbooks read it as a bullish reversal at the end of a decline.

## What it tells you

An advance block is closer to a warning: price is still rising, but buying strength is shrinking. A ladder bottom is a weak rebound clue: price kept falling, then the last bar retraced a lot.

## How SIGLENS detects it

SIGLENS looks at bar shape and the move before it: over the 10 bars before the pattern, the close must have moved by at least one [ATR](/guide/indicators/atr) (the average range of recent bars), down for the ladder bottom and up for the advance block. Here a "long body" means a body at least 60% of the bar's high-to-low range.

- Advance block: three bullish bars close higher in turn, the first has a long body, the second and third bodies shrink in turn, and the upper shadows lengthen in turn.
- Ladder bottom: the second bearish bar has a long body and opens inside the first bearish body. The third, bullish bar must open above the second bearish bar's open and close above the first bearish bar's open. Bulkowski defines this pattern with five bars, so SIGLENS' three-bar version is an approximation.

Thomas Bulkowski, who counted what price actually did after each pattern across decades of US stock charts and published the results in books, found that advance blocks went the opposite way from the textbook: 64% were upward continuations (the rise carried on after the pattern) and 36% reversed down. Upside breakouts were the most common outcome, and reversals worked best when the advance was a pullback rally inside a downtrend. The ladder bottom (five-bar version) reversed upward 56% of the time, close to a coin flip.

So SIGLENS reads an advance block as weakening strength within a rise, not as a top, and only reads the bearish side after a close below the pattern's low. It gives more weight when the pattern sits near resistance or shows a divergence between price and [RSI](/guide/indicators/rsi) (price rising while the upward force RSI measures, its momentum, weakens). A ladder bottom is a weak rebound clue that needs follow-through closes above the pattern's high.

## Watch out for

SIGLENS ignores both in a sideways market (where [ADX](/guide/indicators/adx), which measures trend strength, is below 20 and there is no clear direction). Textbooks call the advance block bearish, but in the data upward continuation was more common. Don't assume a decline from the name alone.
