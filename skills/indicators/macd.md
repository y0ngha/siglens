---
name: MACD Signal Guide
description: MACD(12,26,9) 신호 해석 가이드. 시그널선 교차, 히스토그램, 제로라인
type: indicator_guide
indicators: ['macd']
confidence_weight: 0.75
usage_roles: [signal, confirmation]
computed_card: macd
gating:
  tier: gated
  signal_kind: event
  triggers: [macd_bullish_cross, macd_bearish_cross, macd_histogram_bullish_convergence, macd_histogram_bearish_convergence]
token_cost: 430
digest_hash: "0716dc36"
digest_text_hash: "2fe349f3"
---

## Overview

MACD (Moving Average Convergence Divergence) is computed as the difference between a short-period EMA and a long-period EMA, creating a momentum oscillator that also tracks trend direction. The standard settings are EMA(12), EMA(26), and a 9-period signal EMA. Three components drive analysis: the MACD line, the signal line, and the histogram.

## Signal Interpretation

### MACD Line vs. Signal Line Crossover

- MACD line crossing above the signal line: a bullish signal-line cross; below: a bearish one. These are not called golden or death crosses, which are moving-average terms.
- Below zero a bullish cross is an early turn against the prevailing trend; above zero it is a trend resumption. The bearish case is the mirror.
- Measured on daily bars (55 U.S. + 10 Korean symbols pooled, 2018–2026): neither MACD signal-line cross showed an edge over matched dates at 1, 5, 10 or 20 bars; not measured on other timeframes. Neither position relative to zero is measured as more reliable.

### Histogram Analysis

- The sign shows which line leads; the printed histogram direction shows whether pressure is moving up or down.
- A positive histogram that is falling: upward momentum is fading. A negative histogram that is rising: downward momentum is fading.
- `macd_histogram_*_convergence` means the histogram has shrunk toward zero for several bars: a cross is possible but has not happened.

### Zero Line

- MACD above zero: EMA(12) is above EMA(26). Below zero: the reverse. The prompt shows the side, not when it changed.

## Recommended Combinations

- MACD + EMA(60) or the computed trend: say whether the cross goes with or against the trend.
- MACD + ADX: with ADX < 20, crosses come and go easily.

## Caveats

- MACD is a lagging indicator by nature.
- In horizontal markets, signal-line crossovers occur frequently.
- Only RSI divergence is computed by the engine; a MACD divergence cannot be checked.
- The 12/26/9 setting is fixed by the engine.

<!-- PROMPT_DIGEST:START -->
### MACD (12, 26, 9): momentum oscillator + trend tracker

MACD line = EMA(12) − EMA(26); Signal = EMA(MACD, 9); Histogram = MACD − Signal. The state line `- MACD:` gives above/below signal, above/below zero and the histogram's direction.

Which signal brought this guide in (### Indicator Agreement):
- `macd_bullish_cross` / `macd_bearish_cross`: the MACD line crossed its signal line within the last 3 bars (bullish/bearish signal-line cross; never call it a golden or death cross).
- `macd_histogram_bullish_convergence` / `macd_histogram_bearish_convergence`: the histogram has been shrinking toward zero for several bars; a cross is possible but has NOT happened.

Where the cross sits: below zero a bullish cross is an early turn against the prevailing trend; above zero it is a trend resumption. Bearish: above zero = early turn, below zero = resumption. State which; neither is measured as more reliable.
Measured on daily bars (55 U.S. + 10 Korean symbols pooled, 2018–2026): neither MACD signal-line cross showed an edge over matched dates at 1, 5, 10 or 20 bars; not measured on other timeframes.

Histogram: sign = which line leads; [rising] = pressure moving up, [falling] = moving down, [flat] = little change. A positive histogram that is [falling] = upward momentum fading; a negative one that is [rising] = downward momentum fading.

Zero line: MACD above 0 = EMA(12) above EMA(26); below 0 = the reverse. It is a state; do not say it just crossed.

Combinations: + EMA(60) or `### Trend (computed)`: say whether the cross goes with or against the trend. + ADX<20: crosses come and go easily in a range.

Caveats: lagging. Only RSI divergence is computed (`### Divergences`); do not claim one for MACD.
<!-- PROMPT_DIGEST:END -->

