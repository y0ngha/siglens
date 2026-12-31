---
name: CCI Signal Guide
description: CCI(20) 신호 해석 가이드. +100/-100 기준선, 교차가 일어난 수준 판별, 추세 맥락
type: indicator_guide
indicators: ['cci']
confidence_weight: 0.75
usage_roles: [signal, confirmation]
computed_card: cci
gating:
  tier: gated
  signal_kind: event
  triggers: [cci_bullish_cross, cci_bearish_cross]
token_cost: 352
digest_hash: "95c46254"
digest_text_hash: "af386138"
---

## Overview

CCI (Commodity Channel Index) measures the deviation of the Typical Price (TP = (high + low + close) / 3) from its simple moving average, normalized by the mean absolute deviation and a scaling constant of 0.015. Unlike RSI or Stochastic, CCI has no fixed bounds — values can extend well beyond ±100 or even ±200 during extreme price movements. The standard setting uses a 20-period window.

## Signal Interpretation

### Primary Thresholds

- CCI > +100: price is well above its 20-bar mean — stretched, or a strong up-move in progress.
- CCI < -100: price is well below its mean — stretched, or a strong down-move in progress.

### Which Cross Fired

`cci_bullish_cross` fires on an upward cross of -100 **or** +100; `cci_bearish_cross` on a downward cross of +100 **or** 0. The signal list does not name the level, so it is judged from the printed CCI:

- Bullish cross near -100: leaving oversold. Near or above +100: a momentum breakout, not a dip-buy.
- Bearish cross near +100: momentum fading. Near 0: bias turning negative.
- An upward cross of 0 never fires a signal.

### Trend Context

- In an uptrend a CCI above +100 shows strength; in a range it shows a stretch. Past CCI values are not printed, so how long it has stayed there cannot be stated.
- Only RSI divergence is computed by the engine; a CCI divergence cannot be checked.

### Extreme CCI Readings

- CCI > +200 or < -200: extreme deviation from the mean. The timing of any return is unknown.

## Key Combinations

- CCI + Bollinger Bands: CCI(20) and %B(20) both scale the distance from a 20-bar mean. Count them as one piece of evidence.
- CCI + trend: read the computed trend first, then decide whether an extreme means strength or a stretch.

## Caveats

- CCI has no fixed upper or lower bounds.
- Measured on daily bars (55 U.S. + 10 Korean symbols pooled, 2018–2026): neither CCI cross showed an edge over matched dates at 1, 5, 10 or 20 bars; not measured on other timeframes.
- The 20-bar period is fixed by the engine.

<!-- PROMPT_DIGEST:START -->
### CCI Signal Guide
- CCI(20): how far the typical price ((high+low+close)/3) is from its 20-bar mean. No fixed bounds; it can run beyond ±200. Printed with its direction: [rising], [falling] or [flat].

Levels:
- >+100: well above the mean: stretched, or a strong up-move in progress. <-100: well below: stretched, or a strong down-move.
- Near 0: at the mean.
- >+200 / <-200: extreme deviation; timing of any return is unknown.

The cross that brought this guide in (`cci_bullish_cross` / `cci_bearish_cross`, within the last 3 bars):
- The listed cross does not name its level; judge from the printed CCI. Bullish cross: near -100 = leaving oversold; near or above +100 = momentum breakout, not a dip-buy. Bearish cross: near +100 = momentum fading; near 0 = bias turning negative.
- An upward cross of 0 never fires a signal; do not claim one.

Measured on daily bars (55 U.S. + 10 Korean symbols pooled, 2018–2026): neither CCI cross showed an edge over matched dates at 1, 5, 10 or 20 bars; not measured on other timeframes. Name the cross and its likely level; do not call it a buy or sell signal.

Combinations:
- + Bollinger: largely the same measurement (distance from a 20-bar mean); count as one piece of evidence.
- + trend: in an uptrend (`### Trend (computed)`), >+100 is strength; in a range it is a stretch.

Only RSI divergence is computed (`### Divergences`); do not claim one for CCI.
<!-- PROMPT_DIGEST:END -->
