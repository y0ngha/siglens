---
name: Donchian Channel Signal Guide
description: Donchian Channel(20) 신호 해석 가이드. 20봉 최고가와 최저가, 돌파 판정 기준, 채널 안 위치
type: indicator_guide
indicators: ['donchianChannel']
confidence_weight: 0.75
usage_roles: [signal, confirmation, measurement]
computed_card: donchian
gating:
  tier: gated
  signal_kind: state
  state:
    feature: donchian
    predicate: channelProximity
token_cost: 480
digest_hash: "f432613c"
digest_text_hash: "76c73963"
---

## Overview

Donchian Channel, named after Richard Donchian, plots the highest high and lowest low over a specified period, creating a price channel. The standard period is 20 bars. The middle line is the average of the upper and lower bands. It is best known from the Turtle Trading system.

## Signal Interpretation

### Channel Breakout (Primary Signal)

- The computed 20-bar window includes the current bar, so the close can never sit above the upper band or below the lower band. That is not evidence against a breakout.
- A new 20-bar high shows as the last bar's high equal to the upper band (a new low as its low equal to the lower band).
- It counts as a breakout only if the close is also above the highest high of the 20 earlier bars, which are in the recent bar rows. The mirror applies to a breakdown.

### Channel as Support/Resistance

- Upper band: dynamic resistance in a downtrend or consolidation — price repeatedly fails to breach this level.
- Lower band: dynamic support in an uptrend or consolidation — price repeatedly bounces from this level.
- Middle line: equilibrium price — acts as a mean-reversion target and secondary support/resistance level.
- In trending markets, the channel band in the trend direction acts as a trailing reference for trend continuation.

### Channel Width (Volatility Measure)

- A wide channel means the last 20 bars covered a large range. Past widths are not printed, so widening and narrowing cannot be stated; compression is quoted from the `Squeeze Momentum` line.

### Turtle Trading Rules (background)

- The Turtle system entered on a 20-day extreme and left on a 10-day extreme in the opposite direction. The product computes no 10-bar channel, so the exit rule cannot be applied.

### Position in the Channel

- Close near the upper band: near the 20-bar high. Close near the lower band: near the 20-bar low.
- In a range the bands mark its edges.

## Recommended Combinations

- Donchian Channel + ATR: a breakout with ATR rising has the range expanding with it; with a flat or falling ATR it does not.
- Donchian Channel + ADX: ADX ≥ 25 means a breakout inside an existing trend; ADX < 20 means a breakout out of a range.
- Donchian Channel + volume: use the relative-volume line of the indicator state.

## Caveats

- Donchian Channel is purely price-based — it does not incorporate volume. Always cross-reference breakouts with volume indicators.
- In ranging markets, the channel bands are flat and new extremes often fail.
- The 20-bar period is fixed by the engine: 20 days only on daily charts.
- Trading literature describes Donchian Channel breakout systems as losing more trades than they win but profiting through large average wins exceeding small average losses (not measured by SIGLENS).
- The simplicity of Donchian Channel is both its strength and weakness — it reacts identically to genuine breakouts and false breakouts.

<!-- PROMPT_DIGEST:START -->
### Donchian Channel Signal Guide
Highest high / lowest low of 20 bars (days only on daily charts); middle = average of the two. Only the latest bands are printed. This guide appears when the close is near a band.

Breakout check:
- The printed bands include the current bar, so the close can never be above the upper or below the lower band; never conclude "no breakout" from that.
- A new 20-bar high shows as the last bar's high equal to the upper band (low equal to the lower band for a new low). It counts as a breakout only if the close is also above the highest high of the 20 rows before the last one in ## Recent Bar Data (below their lowest low for a breakdown).
- Upper band above the last bar's high = no new 20-bar high; the band is the recent high still overhead.
- While the last bar is in progress, a new high or low is not final.

Position:
- Near upper = near the 20-bar high; near lower = near the 20-bar low. Middle line = the center of the range.
- In a range the bands mark its edges; in a trend, new extremes on the trend side continue it.

Width: past widths are not printed. Do not say the channel is widening or narrowing; for compression quote the `Squeeze Momentum` line.

Combinations:
- + ATR tag: breakout + ATR [rising] = range expanding with the move; [flat]/[falling] = no expansion behind it.
- + ADX: ≥25 = breakout inside an existing trend; <20 = breakout out of a range.
- + volume: `- Volume:` line of ## Indicator State (relative to the 20-bar average).

Background: the Turtle rules (enter on a 20-bar extreme, leave on a 10-bar one) made the channel known. No 10-bar channel is printed; do not cite one. A 20-bar high is not a 52-week high.

Caveats: price only, no volume. Trading literature describes breakout systems as losing more trades than they win and relying on a few large wins (not measured by SIGLENS). The channel reacts the same way to real and failed breakouts.
<!-- PROMPT_DIGEST:END -->
