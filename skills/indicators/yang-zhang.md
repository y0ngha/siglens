---
name: Yang-Zhang Volatility Signal Guide
description: 양-장 변동성 신호 해석 가이드. 봉 단위 실현 변동성 측정(갭 포함), 변동성 극단 구간 (방향 없음)
type: indicator_guide
indicators: ['yangZhang']
confidence_weight: 0.3
usage_roles: [measurement, risk]
computed_card: yang_zhang
gating:
  tier: gated
  signal_kind: state
  state:
    feature: yangZhang
    predicate: level
token_cost: 314
digest_hash: "856040dd"
digest_text_hash: "12848592"
---

## Overview

Yang-Zhang volatility was introduced by Dennis Yang and Qiang Zhang (2000, Journal of Business 73(3):477–492). It is a minimum-variance OHLC volatility estimator that is both drift-independent and consistent in the presence of opening jumps.

- **Formula**: `σ²_YZ = σ²_overnight + k · σ²_open-to-close + (1 − k) · σ²_RS`, with `k = 0.34 / (1.34 + (n+1)/(n−1))`. The components are the overnight gap `ln(O / prevC)`, the open-to-close `ln(C / O)`, and the Rogers-Satchell drift-independent within-bar term.
- **Why it exists**: it combines the three terms in minimum-variance proportions, capturing overnight jumps while remaining drift-independent — a fast, low-noise realized-volatility read from relatively few bars.

## Signal Interpretation — Measurement Only

Yang-Zhang is **pure measurement: it has no direction.**

- The printed σ is **per bar of the chart, in percent, not annualized**. It cannot be compared with annualized or implied volatility, or across timeframes.
- The **state gate fires when σ is at least 1.5× or at most 0.5× its 20-bar mean.** The mean is not printed, so the model uses the printed rising or falling direction to tell the two cases apart and stays general when it cannot.
- High volatility means bars swing wider than usual in both directions. Low volatility means narrower bars, and it can expand abruptly. Neither says which way price goes.

## Measured Reliability (신뢰도 가중치)

Confidence weight **0.3** — measurement, **directional weight 0**. Yang-Zhang makes no directional claim; it is a risk input, not a signal.

## Recommended Combinations

- **Yang-Zhang vs EWMA**: Yang-Zhang uses the whole bar, EWMA closes only. Yang-Zhang clearly higher means much of the movement was inside the bars.
- **Yang-Zhang + any directional signal**: never as the signal — only to describe how wide swings are.

## Caveats

- **No direction** — never read a volatility level as bullish or bearish.
- It is a *historical* estimator over 20 bars and lags a sudden change.

<!-- PROMPT_DIGEST:START -->
### Yang-Zhang Volatility: measurement only, NO direction

Volatility estimated from open, high, low and close over 20 bars, including gaps between bars.
- The printed σ is per bar of this chart (percent), not annualized: do not compare it with annualized or implied volatility, or across timeframes. It is on the `- Volatility (per-bar σ)` line, which also shows whether σ is rising, falling or flat.

This guide appears at a volatility extreme: σ at least 1.5× or at most 0.5× its 20-bar mean. The mean is not printed. [rising] fits the high case, [falling] the low one; if unclear, say only that volatility is away from its recent average.

**Reading (never bullish or bearish):**
- High = bars are swinging wider than usual in both directions. Low = narrower than usual, and low volatility can expand abruptly.
- Expanding volatility means wider swings in either direction, not more room for a move.
- A printed level closer than one normal bar range is easily crossed by noise.

**Combos:** vs EWMA on the same line: Yang-Zhang uses the whole bar, EWMA closes only. Yang-Zhang clearly higher = much of the movement was inside the bars. + any directional signal: context, never the signal.

**Caveats:** describes past bars and lags a sudden change.
<!-- PROMPT_DIGEST:END -->
