---
title: Bullish Engulfing
aliases: [Bullish Engulfing, Bullish Engulfing Pattern, Bullish Engulfing Candle]
summary: "A bullish bar covers the prior bearish body: a reversal clue after a decline, with little follow-through."
seoTitle: Bullish Engulfing Candlestick Pattern Explained
seoDescription: A bullish engulfing pattern is a white candle that fully covers the black one before it. See how often the reversal held and why the move after it tends to be small.
demoCaption: Synthetic, illustrative bars made for this explanation. A bearish bar at the end of a decline is fully covered by a bullish bar with a larger body.
faq:
  - q: Does price rise right after a bullish engulfing?
    a: No. In Thomas Bulkowski's data the reversal rate was 63%, but the move after the breakout was small. So traders usually wait to see whether a later close rises above the pattern's high.
  - q: Do the shadows have to be covered too?
    a: No. Only bodies are compared. If the second bar's body covers the first bar's body, shadows don't matter.
---

## How it looks

It has two bars. The first is bearish. The second is bullish: it opens at or below the first bar's close and closes at or above the first bar's open. The second body fully wraps the first.

## What it tells you

One bar reversed the prior decline, so it is read as a clue that control passed from sellers to buyers. Textbooks give it weight only when it appears at the end of a downtrend.

## How SIGLENS detects it

SIGLENS compares the two bodies and ignores the shadows. It checks for a prior decline: over the 10 bars before the pattern, the close must have fallen by at least one [ATR](/guide/indicators/atr) (the average range of recent bars). This only covers a short move, so check the larger trend on the chart yourself.

- The first bar is bearish and the second is bullish.
- The second bar opens at or below the first bar's close.
- The second bar closes at or above the first bar's open.
- A first bar with too small a body is left out: the body must be at least 0.25 times ATR, and the bar must not be a doji (a body of at most 10% of its own range).

Thomas Bulkowski, who counted what price actually did after each pattern across decades of US stock charts and published the results in books, found a reversal rate (how often price turned up as expected) of 63%. The pattern is also very common. But the moves that followed were small, so its performance rank (a ranking by how far price went afterward) was 84th of 103. Even after a later close broke above the pattern's high, price ten days later was on average 1.18% lower (under the most favorable conditions). So it should not be read straight away as a signal that price will rise.

It carries more weight when:

- It ends a pullback inside a larger uptrend, or sits above support
- The second body is noticeably larger than recent bars
- The second bar's volume is above normal
- [RSI](/guide/indicators/rsi) is oversold (price has fallen so far, so fast that a bounce is considered possible) or price has touched the lower [Bollinger Band](/guide/indicators/bollinger-bands)

## Watch out for

It is weak in a sideways market (where [ADX](/guide/indicators/adx), which measures trend strength, is below 20 and there is no clear direction) and in the middle of a strong downtrend. Bulkowski also found it works poorly when the larger trend is down. In markets that trade around the clock (crypto), the open sits right on the prior close, so this shape forms easily. That is why a later close above the pattern's high is checked more strictly there.
