---
name: RSI Signal Guide
description: RSI(14) 신호 해석 가이드. 과매수/과매도 기준선, 다이버전스, 중심선
type: indicator_guide
indicators: ['rsi']
confidence_weight: 0.75
usage_roles: [signal, confirmation]
computed_card: rsi
gating:
  tier: gated
  signal_kind: event
  triggers: [rsi_oversold, rsi_overbought, rsi_bullish_divergence, rsi_bearish_divergence]
token_cost: 356
digest_hash: "0108225a"
digest_text_hash: "e44e0ec3"
---

## Overview

RSI (Relative Strength Index) measures the ratio of average gains to average losses over a defined period, normalized to a 0–100 scale.

## Signal Interpretation

### Overbought / Oversold Thresholds

- RSI ≥ 70: Overbought zone — upward momentum is overheated. In a strong uptrend RSI can stay above 70 for extended periods, so it is not an automatic sell signal.
- RSI ≤ 30: Oversold zone — downward momentum is excessive; potential for short-term rebound.
- RSI > 80 / RSI < 20: Extreme readings in high-volatility markets.

### Mid-line (50)

- RSI above 50: momentum leans up. Below 50: it leans down. The prompt prints the latest value with its recent direction, not the moment of a cross.

### Divergence Signals

- Bearish divergence: price makes a higher high while RSI makes a lower high → upward momentum is fading.
- Bullish divergence: price makes a lower low while RSI makes a higher low → downward momentum is fading.
- RSI is the only indicator whose divergences the engine computes. The model claims one only when it is listed under `### Divergences` or in the signal lists.
- It is an early hint, not a completed reversal; a structure break is what would confirm it.

## Recommended Combinations

- RSI + ADX/DMI: with ADX ≥ 25 and +DI leading, an overbought RSI shows trend strength, not a reversal.
- RSI + Bollinger Bands: an extreme at the same band is the same stretch, not separate proof.
- RSI, StochRSI and Connors RSI transform the same closes: one family, one vote.

## Caveats

- In trending markets, RSI can remain overbought or oversold for many bars.
- RSI divergence against a strong trend often fails.
- Measured on daily bars (55 U.S. + 10 Korean symbols, 2018–2026, pooled): after RSI > 70, price was lower 20 bars later about as often as on matched dates (n=2,677). RSI < 30 has no confirmed edge either. Other timeframes were not measured.

<!-- PROMPT_DIGEST:START -->
### RSI(14)

**Overbought/Oversold** (quote the `- RSI zone:` line):
- RSI ≥ 70: overbought. A strong uptrend can hold above 70 for many bars, so it is NOT an automatic sell.
- RSI ≤ 30: oversold: a stretched decline; a rebound is possible, not given.
- RSI > 80 / < 20: extreme.
- Measured on daily bars (55 U.S. + 10 Korean symbols, 2018-2026, pooled): after RSI > 70, price was lower 20 bars later about as often as on matched dates (n=2,677). Treat it as a description of momentum, not a bearish signal. RSI < 30 has no confirmed edge either. Not measured on other timeframes.

**50 line:** above = momentum leans up, below = leans down. Only the latest value and its recent direction are printed: do not say it just crossed 50, and do not claim a failure swing.

**Divergence:** claim one only when it is listed under `### Divergences` or as `rsi_bullish_divergence` / `rsi_bearish_divergence`.
- Bearish: price higher high while RSI made a lower high = upward momentum fading. Bullish: price lower low while RSI made a higher low = downward momentum fading.
- It is an early hint, not a completed reversal; against a strong trend it often fails. A structure break is what would confirm it.

**Combos:** +ADX ≥ 25 with +DI leading: RSI overbought = trend strength. +Bollinger: an extreme at the same band = the same stretch, not separate proof. StochRSI and Connors RSI transform the same closes: one family, one vote.
<!-- PROMPT_DIGEST:END -->
