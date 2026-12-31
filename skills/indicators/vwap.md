---
name: VWAP Signal Guide
description: VWAP 신호 해석 가이드. 당일 평균 체결가, ATR 기준 이격, 지지/저항
type: indicator_guide
indicators: ['vwap']
confidence_weight: 0.75
usage_roles: [signal, confirmation, measurement]
computed_card: vwap
gating:
  tier: gated
  timeframes: [5Min, 15Min, 30Min, 1Hour]
  signal_kind: state
  state:
    feature: vwap
    predicate: bandDistAtr
token_cost: 336
digest_hash: "4261266b"
digest_text_hash: "81789cb8"
---

## Overview

VWAP (Volume Weighted Average Price) is the cumulative average price weighted by volume, reset at the start of each trading session. It represents the average price at which all shares have been transacted throughout the day. VWAP is an intraday tool.

## Signal Interpretation

### Price Position Relative to VWAP

- Price above VWAP: trading above the session's average price. Below: under it. It does not show who bought or sold.

### VWAP as Support and Resistance

- A pullback that holds above VWAP: support on the session's scale.
- A rebound that stalls under VWAP: resistance (bearish side).
- Earlier VWAP values are not printed, so a fresh cross cannot be claimed.

### Distance from VWAP

- The guide is injected only when price is at least 1 ATR (of the chart's own bars) from VWAP. That is "extended"; the distance is quoted in ATR, because a fixed percentage means different things across assets and timeframes.
- A trend session can stay extended.

## Timeframe Context

- The guide is limited to 5-minute, 15-minute, 30-minute and 1-hour bars. On 4-hour bars a stock session has only about two bars, so VWAP is barely an average.
- On daily and longer bars the product does not print VWAP.
- The value resets at each UTC day. For crypto that day is the session. Early in a session VWAP rests on few bars.

## Key Combinations

- VWAP + the session block: the prompt's `### Session (computed)` block gives the open, the opening range and cumulative volume against earlier sessions.
- VWAP + Volume Profile: when VWAP is near a POC, the two sit at about the same price; make no strength claim.
- `AVWAP (swing high)` and `AVWAP (swing low)` rows in the market reference are averages started at that swing, not the session VWAP.

## Caveats

- VWAP is session-based. Its value resets each day, making it irrelevant as a multi-day support/resistance level in most cases.
- Do not use VWAP alone as a decision tool. It is most effective when combined with volume analysis and trend context.
- **Late-session volume sensitivity**: VWAP weights every price by its volume, so a single high-volume bar late in the day (e.g., a closing auction surge, block print, or news-driven spike) can pull VWAP significantly.

<!-- PROMPT_DIGEST:START -->
### VWAP: volume-weighted average price of the current session (intraday bars)

Resets at each UTC day. For stocks that is the trading session; for crypto the "session" is the UTC day. Early in a session it rests on few bars and moves easily.

**Position:** above VWAP = trading above the session's average price; below = under it. It does not show who bought.

**Distance:** this guide appears only when price is ≥ 1 ATR (of this chart's bars) from VWAP: call it "extended", quote the distance in ATR, and note that a trend session can stay extended.
- Below and extended = under the session average, not "cheap".

**As a level:** a pullback that holds above VWAP = support on the session's scale; a rebound that stalls under it = resistance (bearish side). Earlier VWAP values are not printed: do not say price just crossed it.

**Volume:** use the cumulative-volume line of `### Session (computed)` when printed, otherwise the `- Volume:` line of ## Indicator State.

**Combos:** +`### Session (computed)`: say where price sits against the open and the opening range. +POC near VWAP: the same price area, an observation, no strength claim.

**Caveats:** not a multi-day level. `AVWAP (swing high)` / `AVWAP (swing low)` rows in ## Market Reference are different averages, started at that swing; do not mix them. One heavy bar can pull VWAP.
<!-- PROMPT_DIGEST:END -->
