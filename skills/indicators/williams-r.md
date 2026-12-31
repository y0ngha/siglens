---
name: Williams %R Signal Guide
description: Williams %R(14) 신호 해석 가이드. 과매수/과매도 구간, 국면별 해석, 측정된 일봉 예외
type: indicator_guide
indicators: ['williamsR']
confidence_weight: 0.75
usage_roles: [signal, confirmation]
computed_card: williams_r
gating:
  tier: gated
  signal_kind: state
  state:
    feature: williamsR
    predicate: level
token_cost: 316
digest_hash: "f817d03c"
digest_text_hash: "63fb9cf3"
---

## Overview

Williams %R, developed by Larry Williams, is a momentum oscillator that measures where the current close sits in the high-low range of a lookback period. It ranges from 0 to -100, where values near 0 indicate the close is near the period's high (potential overbought) and values near -100 indicate the close is near the period's low (potential oversold). Mathematically, Williams %R equals the Fast Stochastic %K shifted by -100 (`%R = %K - 100`) — the two oscillators are a linear offset of each other rather than a multiplicative inverse, so they move in the same direction on the same underlying data. The standard period is 14 bars.

## Signal Interpretation

### Overbought / Oversold Thresholds

- %R above -20 (0 to -20): overbought zone — the close is near the top of the recent range. In a strong uptrend, %R can remain in the overbought zone for extended periods (trend persistence).
- %R below -80 (-80 to -100): oversold zone — the close is near the bottom of the recent range. In a strong downtrend, %R can remain oversold for extended periods.
- %R between -20 and -80: neutral zone — no extreme reading. The market is trading within normal range relative to recent highs and lows.

### Inside the Zone, Not the Exit

- The guide is injected only while %R is inside an extreme zone, so the exit cross (back above -80 or below -20) has not happened when the model reads it. The model describes the zone and what an exit would change.
- **Measured exception — daily bars above MA(200):** here the in-zone reading is the signal, not the cross. A daily close at %R ≤ -90 above MA(200) was followed by above-baseline returns in all five tested periods, while entering on the cross back above -80 gave the edge up (≤ 0 per trade in every one). Read that case through the **평균 회귀 전략** skill instead of waiting for the cross.
- Outside that case: in a range an extreme is a stretch back toward the middle; in a trend only readings in the trend's direction matter.

### What Cannot Be Read

- Only the latest %R is printed, so crosses, failure swings and divergences cannot be claimed.

## Recommended Combinations

- Williams %R + Stochastic: nearly the same measure; the product's Stochastic smooths %K over 3 bars. Count them as one.
- Williams %R + Bollinger Bands: an extreme at the same band is the same stretch, not separate proof.

## Caveats

- In strong trends %R can stay in an extreme zone for many bars. An overbought reading alone is never a sell reason; the overbought side has no measured sell edge.
- The 14-bar period is fixed by the engine.
- %R does not incorporate volume information.

<!-- PROMPT_DIGEST:START -->
### Williams %R(14)

Where the close sits in the 14-bar high-low range, 0 (top) to -100 (bottom). `%R = Fast Stochastic %K − 100`.

**Zones:**
- -20 to 0: overbought = closing near the top of the range; a strong uptrend can hold there.
- -80 to -100: oversold = closing near the bottom; a strong downtrend can hold there.
- This guide appears only while %R is inside an extreme zone, so the exit cross has not happened. Describe the zone and what an exit would change.
- Only the latest value is printed: do not claim a cross, a failure swing or a divergence.

**EXCEPTION (measured, 1Day above MA(200)):** the in-zone close at %R ≤ -90 IS the signal; waiting for the cross above -80 gave the edge up (≤0 per trade in all five tested periods). Use the 평균 회귀 전략 skill for that case. The overbought side has no measured sell edge.

**Otherwise (regime rule):** range → an extreme is a stretch back toward the middle; trend → only readings in the trend's direction matter (oversold in an uptrend = a pullback; overbought in an uptrend = strength).

**Combos:** +Stochastic: nearly the same measure, smoothed; count as one. +Bollinger band at the same side: the same stretch, not separate proof.

**Caveats:** no volume in it; never call a sell from overbought alone.
<!-- PROMPT_DIGEST:END -->
