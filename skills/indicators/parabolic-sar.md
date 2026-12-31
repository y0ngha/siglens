---
name: Parabolic SAR Signal Guide
description: Parabolic SAR(0.02, 0.20) 신호 해석 가이드. 추세 방향, 전환 조건, 전환 직후 거리
type: indicator_guide
indicators: ['parabolicSar']
confidence_weight: 0.75
usage_roles: [signal, confirmation, risk]
computed_card: parabolic_sar
gating:
  tier: gated
  signal_kind: event
  triggers: [parabolic_sar_flip, parabolic_sar_bearish_flip]
token_cost: 397
digest_hash: "a9e1444a"
digest_text_hash: "cce022a8"
---

## Overview

Parabolic SAR (Stop and Reverse), developed by J. Welles Wilder in 1978, plots dots above or below the price to indicate trend direction and provide trailing stop-loss levels. The indicator uses an acceleration factor (AF) that starts at 0.02 and increases by 0.02 each time a new extreme point is reached, up to a maximum of 0.20. This acceleration mechanism causes the SAR to converge toward price over time, eventually triggering a reversal signal.

## Signal Interpretation

### Trend Direction

- SAR dots below price: the engine reads an uptrend. The dots rise with it.
- SAR dots above price: the engine reads a downtrend. The dots fall with it.
- The position of the dots (above vs. below) is the primary directional signal.

### Flip

- The dot flips when the bar's **low** (uptrend) or **high** (downtrend) trades through it; a close beyond it is not required. A long shadow with the close back on the earlier side is the weaker case.
- Right after a flip the SAR starts at the prior trend's extreme point, so it is usually far from price and moves slowly (AF 0.02). It tightens as new extremes print.
- Measured on daily bars (55 U.S. + 10 Korean symbols pooled, 2018–2026): neither SAR flip showed an edge over matched dates at 1, 5, 10 or 20 bars; not measured on other timeframes.

### Distance from Price

- SAR closes in on price by construction as the acceleration factor grows. A small distance means a flip is near, not that the trend is weak. Only the latest dot is printed, so its past spacing cannot be described.

### As a Level

- The dot is the price that would flip the side: below price in an uptrend, above it in a downtrend. Closer than 1 ATR, it sits inside normal bar noise.

## Recommended Combinations

- Parabolic SAR + ADX: with ADX ≥ 25 flips have a trend to follow; with ADX < 20 they come often and undo each other.
- Parabolic SAR + the computed trend: say whether the new side agrees with it.
- Parabolic SAR + ATR: compare the distance to the dot with ATR as a percent of price.

## Caveats

- Parabolic SAR performs poorly in ranging or choppy markets, where flips are frequent.
- The parameters (AF start 0.02, step 0.02, max 0.20) are fixed by the engine.
- SAR follows price action; it does not predict reversals.
- Gap openings can cause the SAR to flip at once.

<!-- PROMPT_DIGEST:START -->
### Parabolic SAR (AF start 0.02, step 0.02, max 0.20): trend side and trailing line

Printed: the latest SAR with (up) or (down), and its distance from price on the `- Parabolic SAR:` state line. (up) = dot below price, (down) = dot above price.

Flip (`parabolic_sar_flip` = to up, `parabolic_sar_bearish_flip` = to down, within the last 3 bars):
- The dot flips when the bar's low (uptrend) or high (downtrend) trades through it; a close is not required. Earlier dots are not printed, so do not state the old dot's price. A long shadow with the close back on the earlier side is the weaker case.
- Right after a flip the SAR starts at the prior trend's extreme point, so it is usually far from price (a wide stop) and moves slowly (AF 0.02); it tightens as new extremes print.
Measured on daily bars (55 U.S. + 10 Korean symbols pooled, 2018–2026): neither SAR flip showed an edge over matched dates at 1, 5, 10 or 20 bars; not measured on other timeframes. A flip is a change of side, not a confirmed reversal.

Distance: quote it and compare it with `ATR % of price`. SAR closes in on price by construction as a trend ages, so a small distance means a flip is near, not that the trend is weak.

As a level: the dot is the price that would flip the side. If it is less than 1 ATR away it sits inside normal bar noise.

Combinations:
- + ADX: ≥25 = flips have a trend to follow; <20 = flips come often and undo each other.
- + `### Trend (computed)`: say whether the new side agrees with it.

Caveats: a gap can flip it at once; the last bar can still change while it is in progress.
<!-- PROMPT_DIGEST:END -->

