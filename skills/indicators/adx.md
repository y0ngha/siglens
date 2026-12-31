---
name: ADX Signal Guide
description: ADX 신호 해석 가이드. 추세 강도 수준, 방향성 지표와 함께 읽기, 시장 국면 식별
type: indicator_guide
indicators: ['dmi']
confidence_weight: 0.85
usage_roles: [confirmation, regime]
computed_card: adx
gating:
  tier: always_on
token_cost: 308
digest_hash: "c0006dec"
digest_text_hash: "45d0d296"
---

## Overview

ADX (Average Directional Index) is derived from DMI and measures the strength of a trend without regard to its direction. A rising ADX indicates a strengthening trend (in either direction); a falling ADX indicates a weakening trend. The scale runs from 0 to 100, though values above 60 are rare. The standard period is 14 bars.

## Signal Interpretation

### ADX Level Thresholds

- ADX 0–20: No meaningful trend — the market is in a ranging or consolidating phase.
- ADX 20–25: Trend is beginning to form. Read the leading side from +DI vs -DI.
- ADX 25–40: A clear trend is in progress.
- ADX 40–60: A strong, well-established trend is underway.
- ADX > 60: Extreme trend strength. Rare; the move is already extended.

### ADX Slope and Peaks (reference only)

A rising ADX means a strengthening trend in either direction; a falling one a weakening trend; a lower second ADX peak means the trend, up or down, is losing strength. The prompt prints only the latest ADX, so the model must not describe its slope, a peak or a divergence. It uses the level alone.

## Key Combinations

- ADX + DMI (+DI/-DI): ADX identifies trend strength; +DI/-DI identifies direction. Always use both together.
- ADX + EMA(60): ADX > 25, +DI above -DI and price above EMA(60) agree on an uptrend. EMA(50) is not computed.
- ADX + RSI: With ADX > 25 and +DI above -DI, an overbought RSI shows trend strength, not a standalone reversal signal. With -DI above +DI the same RSI is a rally against the trend.
- ADX + MACD: With ADX < 20, MACD crossovers come and go easily; describe the market as ranging.

## Caveats

- ADX does not indicate direction — a high ADX reading alone does not tell you if the trend is up or down.
- ADX is computed from Wilder-smoothed directional movement (Wilder smoothing uses `α = 1/N`, distinct from the standard EMA weight `α = 2/(N+1)`), so it lags the actual trend onset by several bars.

<!-- PROMPT_DIGEST:START -->
### ADX Signal Guide
- ADX(14) measures trend STRENGTH only, never direction (0–100). The two `- DMI:` lines print the latest +DI / -DI / ADX and a label: trending (≥25), between, weak (<20).

Level bands:
- Below 20: no meaningful trend, ranging.
- 20–25: between; a trend may be forming. Say which side leads from +DI vs -DI.
- 25–40: clear trend in progress.
- 40–60: strong, established trend.
- >60: rare and extreme; the move is already extended.

Slope: the prompt prints only the latest ADX, not its history. Do not say ADX is rising, falling, peaking or diverging; use its level only. (Reference: a rising ADX means a strengthening trend in either direction, a falling one a weakening trend.)

Combinations:
- + DMI: ADX = strength, +DI/-DI = direction. Always read both.
- ADX>25, +DI above -DI, price above EMA(60): strength, direction and medium-term average agree on an uptrend.
- ADX>25 with +DI above -DI & RSI overbought: trend strength, not a standalone reversal signal. With -DI above +DI the same RSI is a rally against the trend.
- ADX<20: crosses of trend indicators (MACD, MA) come and go easily; say the market is ranging.

Caveats: Wilder-smoothed (α=1/N), so it lags the start of a trend by several bars.
<!-- PROMPT_DIGEST:END -->
