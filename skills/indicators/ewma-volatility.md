---
name: EWMA Volatility Signal Guide
description: EWMA 변동성(RiskMetrics, λ=0.94) 신호 해석 가이드. 반응형 위험 척도, 변동성 급등과 이례적 저변동 구간 (방향 없음)
type: indicator_guide
indicators: ['ewmaVolatility']
confidence_weight: 0.3
usage_roles: [measurement, risk]
computed_card: ewma
gating:
  tier: gated
  signal_kind: state
  state:
    feature: ewma
    predicate: level
token_cost: 339
digest_hash: "157c42fb"
digest_text_hash: "6debf37e"
---

## Overview

EWMA (exponentially weighted moving average) volatility is the RiskMetrics estimator from J.P. Morgan/Reuters (RiskMetrics Technical Document, 4th ed., 1996). It is the standard reactive volatility forecast used in VaR.

- **Formula**: `σ²_{t+1|t} = λ · σ²_{t|t−1} + (1 − λ) · r²_t`, which expands to `σ² = (1 − λ) · Σ λ^{t−1} r²_t`. The standard decay is λ = 0.94 for daily-return data (half-life ~11 bars) and λ = 0.97 for monthly-return data; the decay is per return observation, so it applies per bar on any timeframe. The forecast uses only past returns — **no look-ahead**.
- **Why over an SMA of squared returns**: EWMA reacts faster to shocks, decays smoothly, and avoids the SMA "ghosting" artifact where a single large return drops out of the window and the estimate jumps.

## Signal Interpretation — Measurement Only

EWMA is **pure measurement: it has no direction.**

- The **state gate fires at two extremes** against the 20-bar mean of σ: at least 1.5× (a volatility spike) or at most 0.85× (an unusually calm stretch). With λ = 0.94, σ can fall only about 3% per bar, so the low side needs its own, reachable threshold.
- The mean is not printed, so the model uses the printed rising or falling direction to tell the two cases apart and stays general when it cannot.
- Intraday, the first bar of a session includes the overnight gap, so a spike there may only be the open (not on 24-hour crypto).
- The printed σ is per bar of the chart, in percent, not annualized.

## Measured Reliability (신뢰도 가중치)

Confidence weight **0.3** — measurement, **directional weight 0**. There is no forward-edge t-stat because EWMA makes no directional claim; it is a risk/sizing input. It is the right tool when you want a fast, reactive volatility forecast that responds to the latest shock.

## Recommended Combinations

- **EWMA vs Yang-Zhang**: EWMA uses closes only; Yang-Zhang also uses open, high and low. Yang-Zhang clearly higher means much of the movement was inside the bars.
- **EWMA + any directional signal**: never as the signal — only to describe how wide swings are.

## Caveats

- **No direction** — a volatility level is never bullish or bearish.
- **λ = 0.94 is an empirical convention, not a constant** — it is not optimal for any single asset.
- EWMA is a restricted **IGARCH with no mean reversion**: it produces flat-horizon forecasts and over-persists after a shock. It is also single-fixed-memory, λ-sensitive, and assumes normality (so it underestimates tails). Use it as a reactive scale, not a regime forecaster.

<!-- PROMPT_DIGEST:START -->
### EWMA Volatility (RiskMetrics, λ = 0.94): MEASUREMENT ONLY, NO DIRECTION

Reactive volatility estimate from past close-to-close returns; recent bars weigh more (half-life about 11 bars). Printed per bar of this chart in percent on the `- Volatility (per-bar σ)` line, which also shows whether it is rising, falling or flat; not annualized.

This guide appears at a volatility extreme against its 20-bar mean:
- σ at least 1.5× the mean: a volatility spike.
- σ at most 0.85× the mean: an unusually calm stretch.
The mean is not printed. [rising] fits the first case, [falling] the second; when direction and context do not settle it, say only that volatility is away from its recent average.

Interpretation (never bullish or bearish):
- Spike = wider swings in either direction; calm = narrower swings, which can end abruptly.
- Intraday: the first bar of a session includes the overnight gap, so a spike there may only be the open (not on 24-hour crypto).

Combinations:
- vs Yang-Zhang on the same line: EWMA uses closes only; Yang-Zhang also uses open, high and low. Yang-Zhang clearly higher = much of the movement was inside the bars.
- + any directional signal: context for how wide swings are, never the signal.

Caveats: after a shock it stays high for a while; λ = 0.94 is a convention, not tuned to this asset; it does not forecast a regime.
<!-- PROMPT_DIGEST:END -->

