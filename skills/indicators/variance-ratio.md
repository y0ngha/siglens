---
name: Variance Ratio Signal Guide
description: 분산비율(Lo-MacKinlay) 신호 해석 가이드. 2봉 자기상관으로 보는 레짐 맥락(유의성 검정 아님)
type: indicator_guide
indicators: ['varianceRatio']
confidence_weight: 0.5
usage_roles: [regime]
computed_card: variance_ratio
gating:
  tier: gated
  signal_kind: state
  state:
    feature: varianceRatio
    predicate: level
token_cost: 269
digest_hash: "1e4f1d9a"
digest_text_hash: "1d7282da"
---

## Overview

The Variance Ratio test is due to Andrew Lo and A. Craig MacKinlay (1988, Review of Financial Studies 1(1):41–66) — the classic statistical test of the random-walk hypothesis.

- **Formula**: `VR(q) = Var(q-period return) / [q · Var(1-period return)]`. Under a random walk variance scales linearly with horizon, so VR(q) ≈ 1. VR > 1 = positive autocorrelation / trending; VR < 1 = negative autocorrelation / mean-reverting.
- **Significance**: the homoskedastic statistic is `Z(q) = (VR − 1) / √φ(q)` with `φ(q) = 2(2q−1)(q−1) / (3qT)`. The paper also gives a heteroskedasticity-robust version. The product computes neither.

## Signal Interpretation — Regime Conditioner

- The product computes one figure: VR(2) over the last 60 bars. It prints no Z statistic, so the reading is never called significant.
- **VR ≥ 1.2** → weak lean to trend-following. **VR ≤ 0.8** → weak lean to mean reversion. These are the **state gate** bounds. By the formula above, 0.2 off 1 at this window is only about 1.5 standard errors, and about one simulated random walk in eight gets there by chance.
- It describes 2-bar autocorrelation only, not a multi-week trend.
- The prompt's `Regime` line names a regime only when VR is past this margin and Hurst is on the same side of 0.55.

## Measured Reliability (신뢰도 가중치)

Confidence weight **0.5** — context. It describes the regime and does not forecast direction.

## Recommended Combinations

- **Variance Ratio + Hurst**: the pair behind the `Regime` line; only their agreement names a regime.
- **Variance Ratio + the computed trend**: direction comes from the trend, not from VR.

## Caveats

- VR depends on the chosen horizon; the product fixes it at 2 bars.
- **VR > 1 is not a direction**: it says consecutive bars tended to go the same way, not which way.

<!-- PROMPT_DIGEST:START -->
### Variance Ratio (Lo-MacKinlay): regime context, no direction

VR(2) = variance of 2-bar returns / (2 × variance of 1-bar returns). Random walk → about 1; above 1 = consecutive bars tended to go the same way; below 1 = they tended to reverse.
The prompt prints one figure: VR(2) over the last 60 bars. No Z statistic is printed, so never call it significant. At this window 0.2 off 1 is only about 1.5 standard errors; about one random walk in eight gets there by chance.

This guide appears at VR ≥ 1.2 or VR ≤ 0.8:
- VR ≥ 1.2 → weak lean to trend-following. VR ≤ 0.8 → weak lean to mean reversion. It describes 2-bar autocorrelation only, not a multi-week trend.
- Cite a regime only when the `- Regime:` line names one: it needs VR past this margin AND Hurst on the same side of 0.55. When it says `no clear regime`, say no regime stands out.

Direction comes from the trend block, never from VR.

Combinations: + a named trending regime: with-trend readings fit better. + a named mean-reverting regime: moves back toward an average fit better; be careful with breakouts.
<!-- PROMPT_DIGEST:END -->
