---
name: Elder Impulse System Signal Guide
description: 엘더 임펄스 시스템 신호 해석 가이드. 허가 필터(녹색=매수 제한 없음, 적색=신규 매수 주의, 청색=중립)
type: indicator_guide
indicators: ['elderImpulse']
confidence_weight: 0.45
usage_roles: [confirmation, regime]
computed_card: elder_impulse
gating:
  tier: gated
  signal_kind: state
  state:
    feature: elderImpulse
    predicate: level
token_cost: 300
digest_hash: "c6dad22d"
digest_text_hash: "12ef7b2d"
---

## Overview

The Elder Impulse System was introduced by Dr. Alexander Elder in Come Into My Trading Room (Wiley, 2002). It colors each price bar by combining a trend read and a momentum read.

- **Formula (bar color)**: GREEN if EMA13 is rising AND the MACD histogram is rising; RED if both are falling; BLUE otherwise. MACD uses the standard (12,26,9).
- **Two-engine logic**: EMA13 captures trend (inertia), the MACD histogram captures momentum (the second derivative). A bar is only green/red when both agree.

## Signal Interpretation — Censorship / Permission

Elder's own framing is a **censorship rule**, not an entry rule: the color says what not to do, not what to do.

- **GREEN** → trend and momentum both point up; longs are not barred.
- **RED** → Elder's rule bars new longs. The product reports it as a caution: in a short-term sell-off a red bar is the normal state.
- **BLUE** → momentum and trend disagree, so neither side is barred.
- The actionable moment is the **flip off a color** — green→blue, blue→red, etc. — because it changes *what is forbidden*. The **state gate fires when the latest bar carries a color and either flipped versus the previous colored bar or is non-blue** (green/red actively forbid one side).

## Measured Reliability (신뢰도 가중치)

Confidence weight **0.45** — advisory, not a standalone signal. No standalone edge was measured, and its value as a filter was not measured either. The color is used to flag that a plan runs against short-term momentum.

## Recommended Combinations

- **Elder Impulse + any setup from another method**: a long plan on red runs against short-term momentum; say so.
- **Elder Impulse + the computed trend**: red inside an uptrend is a pullback in progress; green inside a downtrend is a rebound.

## Caveats

- Green/red is a *permission*, not a buy/sell command; acting on color alone over-trades.
- Because it combines EMA13 and the MACD histogram, it inherits both lags; the color can flip a bar or two after the underlying turn.

<!-- PROMPT_DIGEST:START -->
### Elder Impulse System Signal Guide
Permission filter, NOT an entry rule.
- Bar color: GREEN if EMA13 rising AND MACD histogram rising; RED if both falling; BLUE otherwise. The `- Elder Impulse:` line prints the last color and whether it just flipped.

Reading:
- GREEN: trend and momentum both point up; Elder's rule does not bar longs.
- RED: Elder's rule bars new longs; report as a caution. In a short-term sell-off a red bar is the normal state; it does not cancel a computed sell-off reading.
- BLUE: the two disagree; neither side is barred.
- `(flipped from …)` = the permission changed on the last bar; `(no flip)` = it did not.
- This guide appears when the color just flipped or is green/red.

Reliability: no standalone edge was measured, and its value as a filter was not measured either. Use color to flag that a plan runs against short-term momentum.

Combinations:
- + any setup from another method: a long plan on RED runs against short-term momentum; say so once.
- + `### Trend (computed)`: RED inside an uptrend = a pullback in progress; GREEN inside a downtrend = a rebound.

Caveats: a color is a permission, not a command; it inherits the lag of EMA13 and the MACD histogram.
<!-- PROMPT_DIGEST:END -->
