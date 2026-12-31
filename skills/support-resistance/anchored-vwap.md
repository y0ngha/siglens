---
name: 앵커드 VWAP 가이드
description: 구간의 최고 스윙 고점과 최저 스윙 저점부터 지금까지의 거래량 가중 평균 가격을 지지와 저항 참고선으로 읽는 가이드
type: support_resistance
category: neutral
indicators: ['smc']
confidence_weight: 0.5
gating:
  tier: gated
  signal_kind: event
  triggers: [support_proximity_bullish, resistance_proximity_bearish]
token_cost: 310
digest_hash: "63ac1837"
digest_text_hash: "14701e52"
---

## Overview

An anchored VWAP is the volume-weighted average price from a chosen bar to now. The engine anchors it to two bars of each horizon window in `## Market Reference`: the highest swing high and the lowest swing low.

**What the core prints**

Rows in a horizon's `Resistance (above):` or `Support (below):` list:

- `- <price> (AVWAP (swing high); <x>% away)`
- `- <price> (AVWAP (swing low); <x>% away)`

The lists keep only the levels nearest to the price, so a row can be absent. The gate reads the distance to SMA50 and SMA200, not these rows, so the guide can open on a chart that prints none: then say nothing about anchored VWAP. The date of the anchor bar is not printed on the row.

It is a support/resistance tool guide: it helps read those rows in keyLevels and the summary, and has no card of its own.

## Reading

- **AVWAP (swing high)**: the average price of the shares traded since the window's highest swing high. Below it, those who bought since that high are on average at a loss.
- **AVWAP (swing low)**: the average price of the shares traded since the window's lowest swing low. Above it, those who bought since that low are on average in profit.
- "Average buyer" is an approximation: it uses each bar's typical price (high + low + close, divided by three) times volume, and every trade also has a seller.
- The Short-term, Medium-term and Long-term blocks can share an anchor and print the same price. That is one level, not several confirmations.
- The anchor changes when a new extreme swing forms or when the old one leaves the horizon window, and the value moves with every bar, so it is a moving reference and not a fixed price.
- The session `- VWAP:` line on intraday charts is a different figure: it restarts at 00:00 UTC. That is the session's own average for regular U.S. and Korean hours, and a UTC-day average on crypto and on bars with extended hours.

## Evidence

No edge was measured for a touch or a break of an anchored VWAP. `## Market Reference` itself says its levels are not validated predictors.

## Confidence Weight Rationale

confidence_weight: 0.5 — a computed average, useful as a reference, with no measured edge.

<!-- PROMPT_DIGEST:START -->
### Anchored VWAP — reference level, no measured edge
Read only the rows printed in ## Market Reference: `<price> (AVWAP (swing high); x% away)` and `<price> (AVWAP (swing low); x% away)`. The lists keep the nearest levels, and the gate is not tied to these rows, so none may be printed: then say nothing about anchored VWAP. Never compute one.
- Meaning: the volume-weighted average price of all trading since that horizon window's highest swing high, or lowest swing low.
- Price below AVWAP (swing high): buyers since that high are on average at a loss. Price above AVWAP (swing low): buyers since that low are on average in profit. It is an average from bar data, not actual holdings.
- The anchor's date is not on the row: do not state one.
- The same price in several horizon blocks is one level, not several confirmations.
- It moves with every bar, and the anchor changes when a new extreme swing forms or the old one leaves the window: call it a moving reference, never strong support or resistance.
- The `- VWAP:` line of an intraday chart is a different figure: the session's own average, or a UTC-day average on crypto and extended-hours bars.
Use: a keyLevels entry whose reason says in plain words what the average measures.
<!-- PROMPT_DIGEST:END -->
