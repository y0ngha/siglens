---
name: Bollinger Bands Signal Guide
description: 볼린저 밴드(20,2) 신호 해석 가이드. 밴드 위치, 밴드 워크, 스퀴즈 판정 기준, 평균 회귀
type: indicator_guide
indicators: ['bollinger']
confidence_weight: 0.75
usage_roles: [signal, confirmation, measurement]
computed_card: bollinger
gating:
  tier: gated
  signal_kind: state
  state:
    feature: bollinger
    predicate: pctB
token_cost: 438
digest_hash: "d565d59d"
digest_text_hash: "073a8833"
---

## Overview

Bollinger Bands consist of a middle band (20-period SMA) and an upper and lower band placed 2 standard deviations above and below. The bands dynamically widen during high volatility and contract during low volatility. This makes them useful for identifying both trend strength and volatility regimes.

## Signal Interpretation

### Band Touch and Position

- Price touching or exceeding the upper band: price is statistically high relative to recent history. In a ranging market this signals potential overbought conditions. In a strong uptrend, price can "walk the band" along the upper boundary — this is a trend continuation signal, not a sell signal.
- Price touching or falling below the lower band: price is statistically low. In a ranging market this signals potential oversold conditions. In a strong downtrend, the same band-walk can occur on the lower side.
- Treat band touches as context-dependent signals, not absolute entry/exit triggers.

### Bollinger Squeeze (Contraction)

- A squeeze is a BandWidth low against its own history (Bollinger's convention is roughly a six-month low). It does not predict direction.
- The prompt prints one BandWidth value, so it cannot show a squeeze. The model calls a squeeze only when the `Squeeze Momentum` line says `squeeze ON` or a `bollinger_squeeze_*` signal is listed.
- This guide is injected on %B extremes, so a mid-band squeeze does not bring it into the prompt.

### Middle Band

- Price above the middle band (20 SMA): above the 20-bar average. Below: under it. The prompt shows the side, not when price crossed.

### Band Walk (Trend Continuation)

- In a trend, price can keep closing at or outside the band on the trend side. Mean-reversion readings do not fit there.
- Only the latest bands are printed, so the number of bars spent on the band cannot be stated.

### Mean Reversion (Range Context)

- In a sideways or low-ADX market, the upper band leaves room back toward the middle and the lower band leaves room for a bounce.
- An RSI extreme at the same time describes the same stretch rather than adding separate proof.

## Recommended Combinations

- Bollinger Bands + ADX/DMI: determine the trend regime first. In a trend, touches on the trend side are part of the trend, not reversals.
- Bollinger Bands + RSI: both describe how stretched price is; mention them together, not as independent confirmations.
- Bollinger Bands + Volume Profile: When price bounces from the lower band near a Volume Profile POC level, the lower band and the POC sit at about the same price; mention it as an observation.

## Caveats

- Never interpret an upper band touch as an automatic sell signal.
- Measured on daily bars (55 U.S. + 10 Korean symbols pooled, 2018–2026): a close above the upper band and a bounce off the lower band showed no edge over matched dates at 1, 5, 10 or 20 bars; not measured on other timeframes.
- A squeeze predicts volatility expansion, not direction.
- The (20, 2) settings are fixed by the engine.

<!-- PROMPT_DIGEST:START -->
### Bollinger Bands Signal Guide
- Middle = 20-bar SMA; upper/lower = ±2 standard deviations. Wider in high volatility, narrower in low.
- Only the latest bands and one BandWidth figure are printed. This guide appears when %B sits at a band extreme.

Band touch / position (`- Bollinger: price position`):
- At or above UPPER: high relative to the last 20 bars. In a range, stretched; in an uptrend, price can walk the band, so a touch is not a sell signal by itself.
- At or below LOWER: low relative to the last 20 bars. In a range, stretched; in a downtrend, price can walk down the band.
- Only the latest bands are printed, so do not state how many bars price has walked a band.

Squeeze: one BandWidth value cannot show a squeeze. Call a squeeze only when the `Squeeze Momentum` line says `squeeze ON` or a `bollinger_squeeze_*` signal is listed; it gives no direction by itself.

Middle band: price above it = above the 20-bar average, below = under it. State the side; do not say it just crossed.

Reading order: settle the regime FIRST (ADX, +DI/-DI, `### Trend (computed)`).
- Trending: a touch on the trend side is part of the trend, not a reversal.
- Ranging (ADX<20): upper band = room back toward the middle; lower band = room for a bounce toward the middle.
- + RSI: `RSI zone` overbought/oversold at the same band describes the same stretch; it is not separate proof.
- + Volume Profile: lower band near a printed POC = both at about the same price (an observation).

Measured on daily bars (55 U.S. + 10 Korean symbols pooled, 2018–2026): a close above the upper band and a bounce off the lower band showed no edge over matched dates at 1, 5, 10 or 20 bars; not measured on other timeframes. Describe them; do not call them reliable.
<!-- PROMPT_DIGEST:END -->
