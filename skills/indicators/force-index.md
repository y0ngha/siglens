---
name: Force Index Signal Guide
description: 엘더 Force Index 신호 해석 가이드. 0선 교차, 거래량이 실린 모멘텀 맥락 (단독 사용 금지)
type: indicator_guide
indicators: ['forceIndex']
confidence_weight: 0.4
usage_roles: [signal, confirmation]
computed_card: force_index
gating:
  tier: gated
  signal_kind: state
  state:
    feature: forceIndex
    predicate: level
token_cost: 261
digest_hash: "9f1fe258"
digest_text_hash: "3e26b0e6"
---

## Overview

The Force Index was created by Dr. Alexander Elder. It fuses three pieces of a move — direction, extent, and volume — into a single "force behind the move" reading.

- **Formula**: `FI(1) = (Close − PrevClose) × Volume`; the computed form is `FI(13) = EMA13 of FI(1)`.

## Signal Interpretation

### Zero-Line Cross (the state gate)

- FI crossing the 0-line = the force behind price flipped sign — buyers took over (cross up) or sellers took over (cross down). The **state gate fires on this sign flip** versus the previous bar.
- A 0-cross is a momentum-turn marker, not a trade trigger on its own.

### What Is Not Computed

- Elder also used FI(2) as a fast pullback timer under a trend average. The product computes FI(13) only, so that rule cannot be applied.

## Measured Reliability (신뢰도 가중치)

Confidence weight **0.4** — advisory only. No standalone forward edge was measured. Use it as volume-weighted momentum context, not as a trigger.

## Recommended Combinations

- **Force Index + the computed trend**: a flip toward the trend is momentum rejoining it; a flip against it is a pause or a first crack, not a reversal.
- **Force Index + the volume layer (CMF / OBV)**: say whether the other volume totals point the same way.

## Caveats

- FI is volume-scaled, so absolute levels are not comparable across symbols or volume regimes; read the sign and whether it is rising or falling, not the magnitude.
- Only RSI divergence is computed by the engine; a Force Index divergence cannot be checked.

<!-- PROMPT_DIGEST:START -->
### Force Index (Elder): CONTEXT ONLY, never a standalone trigger

Raw force = (Close − PrevClose) × Volume, smoothed with a 13-bar EMA: direction, size of the move and volume in one number.
The printed `Force Index` is FI(13) only. FI(2), FI(100) and a 22-EMA are not provided; do not use the dip-timer rule.

Zero-line flip (why this guide appears): FI(13) changed sign against the previous bar. [buying pressure] = it turned positive; [selling pressure] = it turned negative. A momentum turn, not a trade trigger.

Reliability: advisory only; no standalone forward edge was measured.

Combinations:
- + `### Trend (computed)`: a flip toward the trend = momentum rejoining it; a flip against it = a pause or a first crack, not a reversal.
- + CMF / OBV: other volume totals; say whether they point the same way.

Caveats: scaled by volume, so the number cannot be compared across symbols; read the sign and whether it is rising or falling, not the size. Only RSI divergence is computed (`### Divergences`); do not claim one for Force Index.
<!-- PROMPT_DIGEST:END -->

