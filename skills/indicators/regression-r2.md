---
name: Regression R-Squared Signal Guide
description: 롤링 선형회귀 R² 신호 해석 가이드. 최근 20봉 종가가 직선에 얼마나 가까운지, 방향 무관, 유의성 검정 아님
type: indicator_guide
indicators: ['regression']
confidence_weight: 0.45
usage_roles: [regime]
computed_card: regression
gating:
  tier: gated
  signal_kind: state
  state:
    feature: regression
    predicate: level
token_cost: 254
digest_hash: "4888357b"
digest_text_hash: "d4f92279"
---

## Overview

Rolling linear-regression R² measures how well a straight line fits the last 20 closes.

- **Formula**: regress price on time over the window; `R² = 1 − SS_res / SS_tot ∈ [0,1]` (equivalently the squared price–time correlation). R² ≈ 0 = no straight path; R² ≈ 1 = a straight path.
- **Direction-blind**: R² says only *how straight* the path was, never *which way*. It must be paired with the regression slope sign to get direction.

## Signal Interpretation

- **High R²** → the last 20 closes sit close to a straight line. This describes the past window; it does not say the move will continue.
- Combine with **slope sign** for direction: high R² + positive slope = a straight climb; high R² + negative slope = a straight decline.
- The **state gate fires at R² ≥ 0.80** on the 20-bar window, so the guide is never present for a low R².

## Measured Reliability (신뢰도 가중치)

Confidence weight **0.45** — context, not a directional signal. The gate is a display cutoff, not a significance test.

## Recommended Combinations

- **Regression R² + slope sign**: R² grades straightness, the slope supplies direction.
- **Regression R² + the computed trend**: say whether the straight move agrees with it.
- R² does not decide the regime: that comes from Variance Ratio and Hurst on the `Regime` line.

## Caveats

- **R² on prices is not a significance test.** Prices are serially correlated: a driftless random walk regressed on time gives R² of about 0.44 at any sample length (Nelson & Kang, 1984). Tables of critical R² values assume independent errors and do not apply.
- **Direction-blind**: never infer a side from R² alone.
- Assumes a *linear* path — accelerating moves score lower R² than their strength implies.

<!-- PROMPT_DIGEST:START -->
### Regression R²: how straight the last 20 closes are (direction-blind)

- R² of a straight line fitted to the last 20 closes, 0–1. Printed on the `- Regime:` line with the slope direction.
- **High R²** → the last 20 closes sit close to a straight line. This describes the past window; it does not say the move will continue.
- Slope sign gives the direction: slope up = a straight climb, slope down = a straight decline.
- This guide appears at R² ≥ 0.80. That is a display cutoff, not a significance test: a pure random walk regressed on time averages R² ≈ 0.44 at any window length. Never call the trend "statistically significant" from R², and never use it alone to dismiss a reversal reading.
- R² does not decide the regime. Name a regime only when the `- Regime:` line names one.
- + ATR tag / `### Trend (computed)`: say whether the straight move agrees with the computed trend.
- Caveats: an accelerating move scores lower than its strength; the fit ends at the last bar, so one large bar can change it.
<!-- PROMPT_DIGEST:END -->
