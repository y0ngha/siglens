---
title: Mean Reversion (Short-Term Oversold Pullback)
aliases: [mean reversion strategy, short-term oversold bounce, buy the dip, pullback bounce, Williams %R oversold]
summary: "Looks at the tendency of stocks in a long-term uptrend to bounce after a sharp drop over a few days."
seoTitle: "Mean Reversion Strategy: Oversold Bounce Rules"
seoDescription: Why a day with Williams %R below -90 while price holds above the 200-day line counts as a mean-reversion candidate, when the bounce is done, and when the rule fails.
demoCaption: Synthetic, illustrative candles. Shows a bar closing near the bottom of its 14-day range above the 200-day line, and the bounce back above the 5-day line.
faq:
  - q: Does mean reversion only work in sideways markets?
    a: SIGLENS found otherwise. Picking only weak-trend stretches (ADX below 25), or stacking the lower Bollinger Band with RSI below 30, did worse than simple oversold, and sharp short-term drops inside a long-term uptrend were more consistent.
  - q: What conditions have to be met?
    a: On a daily chart, the close must be above the 200-day line and Williams %R(14) must be -90 or below. A reading of -80 to -90 is the near stage, treated as a weaker version.
  - q: Does it work below the 200-day line?
    a: On average prices did bounce, but a further drop of more than 10% within 10 days was far more frequent. So SIGLENS does not treat it as this setup and describes it only as a higher-risk bounce candidate.
---

## What it is

The strategy comes from the idea that when price moves far from its average, it tends to come back. The short-term reversal effect in stocks has been studied for a long time, and the "RSI(2) pullback" popularized by Larry Connors (aiming at a brief dip within an uptrend) belongs to the same family.

The rule SIGLENS uses is a narrow one. It looks only at the tendency of a stock in a long-term uptrend that has dropped sharply over a few days to come back within a few days.

- **Long-term trend**: close above the 200-day moving average
- **Short-term oversold** (fallen so far so fast that a bounce back is possible): [Williams %R](/guide/indicators/williams-r)(14) at -90 or below. This means the bar closed within the bottom 10% of its last 14-bar range.
- **Timeframe**: daily bars

## What it tells you

A day when all three conditions line up is called a setup. A setup is read as "a short-term pullback in a stock in a long-term uptrend", a candidate with room to bounce within a few days. It is not a signal that predicts the future. It is a reference for how things turned out on average after days like this in the past, and it is not a recommendation to buy or sell.

- When the close returns above the 5-day moving average, or about 10 trading days pass, one pullback cycle is treated as over.
- If [Connors RSI](/guide/indicators/connors-rsi) is 10 or below, it is treated as confirming the same pullback from another angle, but it is not required.
- A Williams %R of -80 to -90 counts as "near". It points the same way but is a weaker version with a smaller effect.

## How SIGLENS detects it

With at least 200 daily bars, SIGLENS checks whether the last close is above the 200-day line and how low Williams %R(14) is. The result is one of four:

- **Setup met**: above the 200-day line, Williams %R at -90 or below
- **Near**: above the 200-day line, Williams %R between -80 and -90
- **Sharp drop below the 200-day line**: described as a higher-risk bounce candidate, not this setup
- **Not applicable**: everything else

SIGLENS checked this rule on daily bars of large US stocks from 2000 to 2026. When the period was split into five segments, the average return over the 5 trading days after a setup was higher than for "any day above the 200-day line" in every segment, including the financial crisis segment. Korean stocks and funds were not part of this check, so any figure quoted for them is labeled as coming from large US stocks. For coins and for leveraged or inverse products, these figures are not used.

Some conditions were checked on the same data but did not improve results: requiring ADX below 25, combining the lower Bollinger Band with RSI(14) below 30, using the day Williams %R comes back above -80 as the reference, bullish confirmation such as a reversal candle, and placing the stop close. So these are not used as requirements for the setup. Likewise, the overbought side (-20 or above) is not treated as a bearish signal.

If there was adverse news about earnings, guidance or regulation within the last 3 trading days or after the last bar, SIGLENS does not apply this past record.

## Watch out for

- The edge is relative. In the financial crisis segment the 5-day average after a setup beat other days, but over 10 trading days even the setup was negative. It just lost less than other days.
- The past record of this rule does not cover stocks that fell on bad news, such as weak earnings or a regulatory shock. Most of the large failures of this setup fall here.
- A sharp drop below the 200-day line more often fell another 10% or more within 10 days.
- The rule was not checked on minute, hourly or weekly bars, so this analysis is added to daily charts only.
- On days when the setup appears, most other indicators are leaning bearish about two times out of three. That does not invalidate the setup.
