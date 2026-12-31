---
title: Multi-Timeframe Analysis
aliases: [multi timeframe, higher timeframe trend, timeframe alignment, MTF analysis, Multi Timeframe Analysis]
summary: "Check the larger timeframe's trend first, then screen whether the signal you see agrees with it."
seoTitle: "Multi-Timeframe Analysis: How to Read It"
seoDescription: Why signals are filtered by the higher-timeframe trend, how SIGLENS sets the trend one timeframe up, and how to read timeframe alignment.
demoCaption: Synthetic, illustrative candles. Shows a larger uptrend above the long moving averages and the short pullbacks inside it.
faq:
  - q: Do I need to look at several charts for multi-timeframe analysis?
    a: The original approach is to read the direction on the weekly chart and pick the timing on the daily or hourly chart. With SIGLENS you open one chart, and it also calculates the trend one timeframe up, which is weekly for a daily chart, daily for minute and hourly charts, and monthly for a weekly chart.
  - q: Should I ignore counter-trend signals?
    a: No. A signal against the larger trend is read with a note that it needs more confirmation.
  - q: Does alignment mean price will rise?
    a: No. Alignment is a filter for screening signals, not a tool for calling direction. Even when everything is aligned, it can fail if unexpected news arrives. When SIGLENS checked US and Korean stocks and ETFs, returns over the 10 trading days after the daily and weekly trends agreed were not clearly better either.
---

## What it is

The same stock looks different on different timeframes. It may look like it is falling on the daily chart but be a pullback inside an uptrend on the weekly chart. Multi-timeframe analysis is the sequence of confirming direction on a larger timeframe and then picking the timing on a smaller one.

While analyzing the chart you are viewing, SIGLENS separately calculates the trend one timeframe up. Instead of comparing three charts, it uses that bigger trend as a filter on other signals.

## What it tells you

Each signal is read as running with or against the big trend, and a signal against it is treated as needing more confirmation. When support or resistance on the larger timeframe collides with a short-term signal, the larger one is read as more important. In a sideways or transitional stretch with no clear trend, confidence is lowered either way.

This strategy does not predict direction. It is a filter that tells you whether other analysis agrees with the larger flow.

## How SIGLENS detects it

SIGLENS calculates the big trend from bars one timeframe up and sets it to one of three states. The base is the 20-bar [exponential moving average](/guide/indicators/ema), an average of recent prices that gives more weight to the newest bars.

- **Uptrend**: over the last 20 bars that average rose by at least one [ATR](/guide/indicators/atr) (the average range of recent bars), and the close is above it.
- **Downtrend**: over the last 20 bars it fell by at least one ATR, and the close is below it.
- **Neutral**: everything else.

The trend of the chart you are viewing is set by the same rule, and the two are compared. The result is one of three.

- **Strong**: both are up or both are down. The current chart is not going against the larger flow.
- **Partial**: at least one of the two is neutral. That does not mean they disagree.
- **Conflict**: one is up and the other is down. A signal on the current chart is read as counter-trend and treated as needing more confirmation.

On charts of 30 minutes or shorter, SIGLENS also looks at the hourly trend. It also notes, as background, whether the stock ran ahead of or behind a benchmark. None of this changes the price zones in the analysis or the trend of the chart itself.

## Watch out for

- With too few bars on the larger timeframe, its trend cannot be calculated. A trend estimated from the long moving averages instead rests on weaker ground.
- While the last bar of the larger timeframe is still forming, its trend can change.
- When to act on a shorter timeframe cannot be judged from this analysis alone. That takes a separate look at the shorter chart.
- When the long lines are flat or tangled, reliability drops.
- Late in a trend, an overbought reading (risen so far that it may be pushed back) or a sudden volume surge can mean the trend is ending, even if the direction matches.
- Even with alignment, it fails on unexpected news.
