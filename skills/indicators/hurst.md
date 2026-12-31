---
name: Hurst Exponent Signal Guide
description: 허스트 지수(R/S) 신호 해석 가이드. 추세 vs 평균회귀 레짐 맥락, 소표본 오차 주의, 분산비율과 일치할 때만 레짐 판단
type: indicator_guide
indicators: ['hurst']
confidence_weight: 0.4
usage_roles: [regime]
computed_card: hurst
gating:
  tier: gated
  signal_kind: state
  state:
    feature: hurst
    predicate: level
token_cost: 298
digest_hash: "e573a1eb"
digest_text_hash: "a7f78fe2"
---

## Overview

The Hurst exponent originates with hydrologist Harold Edwin Hurst (1951, Transactions of the ASCE) and was placed on a fractional-Brownian-motion footing by Mandelbrot & Van Ness (1968, SIAM Review 10:422–437).

- **Formula (classical R/S)**: over a window of length n, compute the rescaled range; `E[R/S]ₙ = c · nᴴ`, and H is the slope of log(R/S) against log(n).
- **Interpretation**: H ∈ [0,1]. In theory H > 0.5 is persistent, H < 0.5 anti-persistent and H = 0.5 a random walk; in small samples the random-walk value shifts up.

## Signal Interpretation — Regime Conditioner

Hurst is a **regime clue**, not a directional signal.

- The engine's estimator reads about 0.55 on a random walk, so 0.55 is the neutral point.
- The **state gate fires at H ≥ 0.80 or H ≤ 0.30** (0.25 away from 0.55). About one simulated random walk in eight clears these limits by chance, so H alone is weak evidence.
- The prompt's `Regime` line names a regime only when Variance Ratio is past its margin and Hurst is on the same side of 0.55. Otherwise it says `no clear regime`, and the model follows that line even when H itself is extreme.
- Trending regime: with-trend readings fit better. Mean-reverting regime: moves back toward an average fit better.

## Measured Reliability (신뢰도 가중치)

Confidence weight **0.4** — context, not a signal. Hurst gives no directional forecast.

## Recommended Combinations

- **Hurst + Variance Ratio**: the pair behind the `Regime` line; only their agreement names a regime.
- **Hurst + Regression R²**: R² only says how straight the last 20 closes are; it does not confirm a regime.

## Caveats

- **The estimate is not bias-corrected.** It is classical R/S on 100 returns with sub-windows of 25, 50 and 100, and small samples push H upward. A pure random walk often prints anywhere from 0.3 to 0.8.
- **Lo (1991, Econometrica 59:1279–1313)**: classical R/S confounds long memory with short-range autocorrelation; once that is accounted for, he found no evidence of long-range dependence in stock index returns.

<!-- PROMPT_DIGEST:START -->
### Hurst Exponent (R/S): REGIME CONTEXT, not a directional signal

H ∈ [0,1]: higher = moves tended to continue, lower = moves tended to reverse. This estimator reads about 0.55 on a random walk, so 0.55, not 0.5, is the neutral point here.

This guide appears at H ≥ 0.80 (persistent side) or H ≤ 0.30 (reverting side).
- The estimate uses only 100 bars and is not bias-corrected: a pure random walk often prints anywhere from 0.3 to 0.8, and about one in eight clears these limits by chance. H is weak evidence on its own.
- Cite a regime only when the `- Regime:` line of ## Market Regime & Risk Context names one. It does so only when Variance Ratio is past its margin and Hurst is on the same side of 0.55. When it says `no clear regime`, say no regime stands out, even if H itself is extreme.

When a regime is named:
- trending → with-trend readings fit better; stretched oscillators are not reversal signals.
- mean-reverting → moves back toward an average fit better; be careful with breakouts.

Direction comes from the trend block and the slope on the regime line, never from H.

Caveats: sensitive to the window; short-lived autocorrelation can look like long memory (Lo, 1991).
<!-- PROMPT_DIGEST:END -->

