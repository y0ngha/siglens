---
name: Volume Profile Signal Guide
description: 볼륨 프로파일 신호 해석 가이드. POC, VAH/VAL, 가치 영역
type: indicator_guide
indicators: ['volumeProfile']
confidence_weight: 0.7
usage_roles: [confirmation, measurement]
computed_card: volume_profile
gating:
  tier: always_on
token_cost: 338
digest_hash: "2a12a43a"
digest_text_hash: "081b76b0"
---

## Overview

Volume Profile distributes cumulative traded volume across price levels within a specified period, creating a horizontal histogram. Unlike time-based indicators, Volume Profile reveals the market's acceptance (or rejection) of price at each level based on actual transaction density. The three key reference points are POC (Point of Control), VAH (Value Area High), and VAL (Value Area Low).

## Signal Interpretation

### POC (Point of Control)

- The POC is the price level with the highest volume within the selected period — the market's center of gravity or equilibrium price.
- Price above POC: trading above the busiest price of the window. Below: under it.
- When price approaches the POC from above or below, cite it as a reference level (an observation, no strength claim).

### Value Area (VAH and VAL)

- The Value Area is the price range holding about 70% of the volume in the profile's own window: all supplied bars, or one horizon block's bars. It is never a single session, so session-based rules such as the "80% rule" do not transfer.
- Price within the Value Area: an accepted range.
- Price above VAH or below VAL: outside it. Relative volume on the last finished bar shows whether volume backs the move.

### What Is Not Printed

- The all-bars profile prints POC, VAH and VAL. A horizon block lists its own only when they are among the levels nearest to price, so one that is not listed is not stated.
- Only POC, VAH and VAL can appear. High-volume nodes, low-volume nodes and thin zones are not, so the model does not name one or give it a price.

## Key Combinations

- Volume Profile + VWAP: When VWAP is near a POC, the session average and the busiest price of that window sit at about the same price. Mention this as an observation, with no strength claim.
- Volume Profile + Moving Averages: When POC aligns with MA(20) or MA(60), the POC and the moving average sit at about the same price; mention it as an observation.
- Volume Profile + Bollinger Bands: The POC near the Bollinger middle band shows the volume-weighted equilibrium and the price mean sit at about the same price; mention it as an observation.

## Caveats

- Volume Profile is only as valid as the period from which it is computed. A profile computed over 30 bars has a different meaning than one from 500 bars.
- The profile is approximate: each bar's volume is spread evenly over its high-low range across 24 price rows (fewer for a short window), so POC is an area, not an exact price.
- In low-liquidity or pre-market hours, volume profile distributions can be distorted by thin trading.
- POC and VAH/VAL levels shift as new bars are added to the profile window. Real-time changes in these levels should be factored into ongoing analysis.

<!-- PROMPT_DIGEST:START -->
### Volume Profile: POC, VAH/VAL, Value Area

Printed: `- Volume Profile (all N bars)` with all three values. A horizon block of ## Market Reference lists its own POC / VAH / VAL only when they are among the nearest levels; do not state one that is not listed. Each profile covers its own bars: name the window with the level and never mix values across profiles.

**POC** = the price row with the most volume in that window.
- Price above POC = trading above the busiest price; below = under it.
- Price near the POC: cite it as a reference level (observation, no strength claim).

**Value Area** = about 70% of the volume in the window that profile states (all bars, or that horizon block's bars), not one session. The session-based "80% rule" does not apply.
- Between VAL and VAH = inside the accepted range.
- Above VAH / below VAL = outside it. Whether volume backs the move comes from the `- Volume:` line of ## Indicator State.

High/low-volume nodes and thin zones are not printed. Do not name one or give it a price.

**Combos:** POC near VWAP, an MA or the Bollinger middle = the same price area, an observation; no strength claim for any overlap.

**Caveats:** approximate: each bar's volume is spread evenly over its high-low range across at most 24 price rows, so treat POC as an area, not an exact price; levels shift as bars are added.
<!-- PROMPT_DIGEST:END -->
