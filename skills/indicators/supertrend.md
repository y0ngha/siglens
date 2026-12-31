---
name: Supertrend Signal Guide
description: Supertrend(10, 3.0) 신호 해석 가이드. ATR 기반 추세 추종, 동적 지지/저항, 추세 전환
type: indicator_guide
indicators: ['supertrend']
confidence_weight: 0.75
usage_roles: [signal, confirmation, risk]
computed_card: supertrend
gating:
  tier: gated
  signal_kind: event
  triggers: [supertrend_bullish_flip, supertrend_bearish_flip]
token_cost: 346
digest_hash: "01df394e"
digest_text_hash: "c1609dea"
---

## Overview

Supertrend is an ATR-based trend-following indicator that plots a single line above or below the price, acting as dynamic support (in uptrends) or resistance (in downtrends). It is calculated using the midpoint of the high-low range adjusted by an ATR multiplier. The standard parameters are an ATR period of 10 and a multiplier of 3.0. Values of closed bars do not change retroactively; the last bar may still be forming.

## Signal Interpretation

### Trend Direction

- Supertrend line below price (typically green): the market is in an uptrend. The Supertrend line acts as dynamic support — price is expected to stay above this level while the trend persists.
- Supertrend line above price (typically red): the market is in a downtrend. The Supertrend line acts as dynamic resistance — price is expected to stay below this level while the trend persists.

### Flip

- Supertrend flips when a bar **closes** beyond the line: `supertrend_bullish_flip` (down to up) or `supertrend_bearish_flip` (up to down). Intrabar crossings do not count.
- Measured on daily bars (55 U.S. + 10 Korean symbols pooled, 2018–2026): neither Supertrend flip showed an edge over matched dates at 1, 5, 10 or 20 bars; not measured on other timeframes.

### Dynamic Support and Resistance

- During an uptrend the line rises below price and acts as support; during a downtrend it falls above price and acts as resistance. A close beyond the line flips the side.

### Distance from Supertrend

- Compare the printed distance with ATR as a percent of price. Far: the side has room before it flips. Close: a flip is near. Past distances are not printed, so widening or narrowing cannot be stated.

## Recommended Combinations

- Supertrend + EMA(60): price above it with an up line means both read up; opposite sides mean a rebound or pullback inside the larger move. EMA(50) is not computed.
- Supertrend + ADX: ADX ≥ 25 puts trend strength behind the side; with ADX < 20, flips come often.
- Supertrend + relative volume: applies when the flip was on the last finished bar.

## Caveats

- Supertrend is a lagging indicator — it confirms trends after they have begun, not before.
- In choppy, ranging markets, Supertrend flips often.
- The (10, 3.0) parameters are fixed by the engine.
- Supertrend does not account for volume.

<!-- PROMPT_DIGEST:START -->
### Supertrend (10, 3.0)

ATR-based trend-following line: ATR period 10, multiplier 3.0. Printed with (up) or (down); its distance from price is on the `- Supertrend:` state line.

**Side:** (up) = line below price, dynamic support. (down) = line above price, dynamic resistance.

**Flip** (`supertrend_bullish_flip` / `supertrend_bearish_flip`, within the last 3 bars): the close crossed the line, so the side changed. Shadows through the line do not flip it. Finished bars do not change afterwards; the last bar may still be forming, and then the flip is not final.
Measured on daily bars (55 U.S. + 10 Korean symbols pooled, 2018–2026): neither Supertrend flip showed an edge over matched dates at 1, 5, 10 or 20 bars; not measured on other timeframes. A flip is a change of side, not an entry.

**Distance:** quote it and compare it with `ATR % of price`. Far = the trend side has room before it flips; close = a flip is near. Past distances are not printed: do not say the gap is widening or narrowing.

**Combos:**
- +EMA(60): price above it with (up) = both read up; opposite sides = a rebound or pullback inside the larger move.
- +ADX: ≥25 = the side has trend strength behind it; <20 = flips come often in ranges.
- +`- Volume:` line of ## Indicator State when the flip was on the last finished bar.

**Caveats:** lagging: it confirms after the move began; ignores volume.
<!-- PROMPT_DIGEST:END -->
