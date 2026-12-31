---
name: Stochastic RSI Signal Guide
description: 스토캐스틱 RSI(14,14,3,3) 신호 해석 가이드. RSI의 최근 범위 안 위치, %K와 %D의 위아래, 국면별 해석
type: indicator_guide
indicators: ['stochRsi']
confidence_weight: 0.75
usage_roles: [signal, confirmation]
computed_card: stoch_rsi
gating:
  tier: gated
  signal_kind: state
  state:
    feature: stochRsi
    predicate: level
token_cost: 262
digest_hash: "beb1d848"
digest_text_hash: "2fd2d856"
---

## Overview

Stochastic RSI applies the Stochastic formula to RSI values rather than price, which makes it an indicator of an indicator, much more sensitive than RSI itself. It normalizes RSI readings within their own historical range over the specified period. The result ranges from 0 to 1. The standard setting uses RSI(14) applied to a 14-period Stochastic window, with %K smoothed over 3 periods and %D as a 3-period SMA of %K.

## Signal Interpretation

### Overbought / Oversold Thresholds

- StochRSI %K > 0.8: RSI momentum is in an extreme high zone relative to its recent range. In strong uptrends, values above 0.8 may persist.
- StochRSI %K < 0.2: RSI is at the bottom of its recent range.
- The zones describe RSI's recent range, not RSI being above 70 or below 30.

### %K and %D

- The prompt shows only the latest K and D. The model may say K is above or below D in the zone; it cannot claim a fresh crossover, a sharp rise or a divergence.

### Regime Rule

- In a range, an extreme is a stretch back toward the middle.
- In a trend, only readings in the trend's direction matter: oversold in an uptrend is a pullback, overbought in an uptrend is strength.

## Key Combinations

- RSI, StochRSI and Connors RSI transform the same closes: one family, one vote.
- StochRSI + VWAP + Volume Profile: Note short-term inflection points that occur near the VWAP or the Volume Profile POC price, as an observation with no strength claim.

## Caveats

- StochRSI is extremely sensitive. Whipsaws are common in low-volatility or sideways markets. Never use it as a sole trigger.
- Values can remain at extreme levels for extended periods in trending conditions.

<!-- PROMPT_DIGEST:START -->
### Stochastic RSI (14,14,3,3)

Where RSI(14) sits inside its own 14-bar range, 0–1; %K smoothed 3, %D = 3-bar average of %K. An indicator of an indicator: it moves faster than RSI and swings to its limits often.

**Zones** (this guide appears only when K is in one):
- K ≥ 0.8: RSI is at the top of its recent range; K ≤ 0.2: at the bottom. This is about RSI's recent range, not about RSI being above 70 or below 30.
- In a trend it can stay there.

**K vs D:** the prompt shows only the latest K and D. Say whether K is above or below D in the zone; do not claim a fresh crossover, a sharp rise or a divergence.

**Regime rule:** range → read an extreme as a stretch back toward the middle; trend → only readings in the trend's direction matter (oversold in an uptrend = a pullback; overbought in an uptrend = strength).

**Combos:** RSI, StochRSI and Connors RSI are one family (same closes): one vote. +VWAP or POC nearby: mention it as an observation, no strength claim.

**Caveats:** very sensitive, whipsaws are common; never a sole trigger.
<!-- PROMPT_DIGEST:END -->
