---
name: Stochastic Signal Guide
description: 스토캐스틱(14,3,3) 신호 해석 가이드. 과매수/과매도, %K와 %D의 위아래, 국면별 해석
type: indicator_guide
indicators: ['stochastic']
confidence_weight: 0.75
usage_roles: [signal, confirmation]
computed_card: stochastic
gating:
  tier: gated
  signal_kind: state
  state:
    feature: stochastic
    predicate: level
token_cost: 296
digest_hash: "1360a31c"
digest_text_hash: "bf791ca9"
---

## Overview

The Stochastic Oscillator measures the current closing price relative to the high-low range over a specified period, expressing the result as a percentage. %K is the primary line; %D is a smoothed signal line. The standard setting (14, 3, 3) uses a 14-period lookback for %K, smoothing 3 periods for Slow %K, and a 3-period SMA for %D. The oscillator ranges from 0 to 100.

## Signal Interpretation

### Overbought / Oversold Thresholds

- %K ≥ 80: overbought zone — short-term upward momentum is overheated; potential for a pullback or reversal. In strong uptrends, the stochastic can remain above 80 for multiple bars without a meaningful reversal.
- %K ≤ 20: oversold zone — short-term downward momentum is excessive; potential for a bounce or reversal.
- Extreme readings (> 90 or < 10) indicate very strong momentum in the current direction — confirm with trend context before fading the move.

### %K and %D

- The prompt shows whether %K is above or below %D now, not when it crossed, so no fresh crossover or divergence can be claimed.
- %K above %D inside the oversold zone: the push down is easing. %K below %D inside the overbought zone: the push up is easing.

### Regime Rule

- In a range (ADX < 20), an extreme is a stretch back toward the middle.
- In a trend, only readings in the trend's direction matter: oversold in an uptrend is a pullback, overbought in an uptrend is strength.

## Key Combinations

- Stochastic + Williams %R: nearly the same measure without the smoothing; count them as one.
- Stochastic + Bollinger Bands: an extreme at the band is the same stretch, not separate proof.

## Caveats

- In strong trending markets, stochastic can remain in overbought or oversold territory for many bars. An overbought zone alone is never a sell reason in an uptrend.
- The (14,3,3) setting is fixed by the engine.

<!-- PROMPT_DIGEST:START -->
### Stochastic (14,3,3)

Where the close sits in the 14-bar high-low range, 0–100, smoothed; %D = 3-bar average of %K. The `- Stochastic:` state line gives %K above/below %D and the zone.

**Zones** (this guide appears only when %K is in one):
- %K ≥ 80: overbought = closes near the top of the range. %K ≤ 20: oversold = near the bottom.
- >90 or <10: very strong push in the current direction.
- In a trend it can stay in the zone for many bars.

**%K vs %D:** the prompt shows whether %K is above or below %D now, not when it crossed. Say "%K is above %D in the oversold zone"; do not claim a fresh crossover or a divergence. Above %D inside oversold = the push down is easing; below %D inside overbought = the push up is easing.

**Regime rule:** range (ADX<20) → read an extreme as a stretch back toward the middle; trend → only readings in the trend's direction matter (oversold in an uptrend = a pullback; overbought in an uptrend = strength).

**Combos:** +Williams %R: nearly the same measure without the smoothing; count as one. +Bollinger lower/upper band: the same stretch, not separate proof.

**Caveats:** an overbought zone alone is never a sell reason in an uptrend.
<!-- PROMPT_DIGEST:END -->
