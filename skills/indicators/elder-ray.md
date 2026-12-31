---
name: Elder-Ray Signal Guide
description: 엘더-레이(Bull Power/Bear Power) 신호 해석 가이드. EMA13 추세 안의 베어파워 반등 셋업과 불파워 약화
type: indicator_guide
indicators: ['elderRay']
confidence_weight: 0.45
usage_roles: [signal, confirmation]
computed_card: elder_ray
gating:
  tier: gated
  signal_kind: state
  state:
    feature: elderRay
    predicate: level
token_cost: 379
digest_hash: "1f9c4b72"
digest_text_hash: "663cffca"
---

## Overview

Elder-Ray was developed by Dr. Alexander Elder. The name evokes an X-ray of the buying and selling pressure beneath price.

- **Formula**: `Bull Power = High − EMA13`, `Bear Power = Low − EMA13`. The 13-period EMA is the "consensus of value"; the bar's high captures the maximum buyer power and the low the maximum seller power for that bar.
- **Normal regime**: Bull Power > 0 and Bear Power < 0. Their behavior *relative to that baseline* is the signal, not the raw level.

## Signal Interpretation

### Elder's Two Setups (the state gate)

1. **Long setup**: EMA13 is rising and Bear Power is negative but higher than on the previous bar — sellers are losing grip while the short-term average rises.
2. **Bearish mirror**: EMA13 is falling and Bull Power is positive but lower than on the previous bar — buyers are fading while the short-term average falls.

The **state gate fires only on one of these two**, with the EMA13 direction checked by the engine. The prompt prints only the latest two powers, but EMA13 follows from them: EMA13 = the last bar's High − Bull Power. An EMA rises exactly when the close is above its new value, so a close above EMA13 means the long setup and a close below it the bearish mirror. The computed trend block uses EMA20 over 20 bars and can point the other way, so it does not decide which setup fired.

## Measured Reliability (신뢰도 가중치)

Confidence weight **0.45** — advisory only. No standalone forward edge was measured. The gate marks a one-bar change, not a confirmed reversal.

## Recommended Combinations

- **Elder-Ray + the higher-timeframe trend**: Elder read it inside a higher-timeframe trend; say whether that trend agrees.
- **Elder-Ray + a printed support**: names where the long setup would fail.

## Caveats

- Reading only "Bull > 0 = bullish" misuses the indicator: positive Bull Power and negative Bear Power are the normal state.
- Only RSI divergence is computed by the engine; an Elder-Ray divergence cannot be checked.

<!-- PROMPT_DIGEST:START -->
### Elder-Ray Signal Guide (Bull Power / Bear Power)
- Bull Power = High − EMA13; Bear Power = Low − EMA13. Normal state: Bull Power > 0 and Bear Power < 0, so the signs alone say little.
- Only the latest two powers are printed. EMA13 = the last bar's High − Bull Power; earlier values are not available.

This guide appears only on one of Elder's two setups, which the engine checked against the previous bar:
1. EMA13 rising, Bear Power negative but higher than the bar before: sellers losing grip while the short-term average rises (Elder's long setup).
2. EMA13 falling, Bull Power positive but lower than the bar before: buyers fading while the short-term average falls (bearish).
Which one it is: EMA13 = the last bar's High − Bull Power. Close above it = EMA13 rising → setup 1; close below it = EMA13 falling → setup 2. Do not take the side from `### Trend (computed)`: it reads EMA20 over 20 bars and can differ; when it points the other way, say the setup runs against the wider trend; when it is neutral, claim no conflict.

Reliability: advisory only; no standalone forward edge was measured. It is a one-bar change, not a confirmed reversal.

Combinations:
- + `### Higher Timeframe (computed, …)` when printed: Elder read this inside a higher-timeframe trend; say whether that trend agrees.
- + a printed support near the bar's low: names where setup 1 would fail.

Caveats: do not read "Bull Power > 0" as bullish. Only RSI divergence is computed (`### Divergences`); do not claim one for Elder-Ray.
<!-- PROMPT_DIGEST:END -->
