---
name: Chandelier Exit Signal Guide
description: 샹들리에 출구 신호 해석 가이드. 변동성 조정 손절 기준선 / 추세 방향 플래그 (진입 신호 아님)
type: indicator_guide
indicators: ['chandelierExit']
confidence_weight: 0.35
usage_roles: [regime, risk]
computed_card: chandelier
gating:
  tier: gated
  signal_kind: state
  state:
    feature: chandelier
    predicate: level
token_cost: 299
digest_hash: "52e9ef77"
digest_text_hash: "ff598a48"
---

## Overview

The Chandelier Exit was created by Charles Le Beau. It is a volatility-adjusted stop line — explicitly an exit/risk tool, not an entry tool.

- **Formula**: long stop = `HighestHigh(22) − ATR(22) × 3`; short stop = `LowestLow(22) + ATR(22) × 3`. Both are recomputed on every bar, so the stop can move away from price when ATR rises or an old high drops out of the window. It is not a locked, one-way trailing stop.
- **Purpose**: keep a position open while the trend persists and exit once price closes back through the volatility-scaled stop.

## Signal Interpretation

### Stop Level

- The long stop is a floor; a close below it flips the side to short. The short stop is the mirror ceiling. Only the active side is printed. This is the indicator's primary output — a stop level, not a signal.

### Trend / Regime Flip (the state gate)

- When the active side flips (long-stop regime → short-stop regime or vice versa), that is a **regime-change flag**, advisory only. The **state gate fires when the trend side has flipped within the last 3 bars**, surfacing a regime turn — not whenever a trend merely exists.

## Measured Reliability (신뢰도 가중치)

No standalone forward edge was measured. Use it only as stop/regime context, never as an entry signal.

## Recommended Combinations

- **Chandelier Exit + volatility (Yang-Zhang / EWMA)**: the stop is ATR-scaled, so a wide stop goes with a high per-bar volatility.
- **Chandelier Exit + the regime line**: when no regime is named, or it is mean-reverting, a flip can be range noise.

## Caveats

- This is **not an entry signal** — using a Chandelier flip to enter inverts its purpose and trades the lag.
- The stop is lagging by construction (it hangs from a 22-bar extreme); in a sharp reversal it gives back open profit before triggering.
- The 22/3 parameters are fixed by the engine.

<!-- PROMPT_DIGEST:START -->
### Chandelier Exit Signal Guide
Volatility-adjusted stop line and trend-side flag. An exit/risk tool, NOT an entry signal.
- Long stop = HighestHigh(22) − ATR(22)×3; short stop = LowestLow(22) + ATR(22)×3. Only the active side is printed: `- Chandelier Exit: long stop … (trend: long)` or `short stop … (trend: short)`.
- Recomputed each bar from the 22-bar extreme and ATR, so the printed stop can move away from price when ATR rises or an old high drops out. It is not a locked trailing stop.

Interpretation:
- trend: long = the close has held above the long stop; a close below it flips the side. trend: short = the mirror: weakness until a close back above the short stop.
- This guide appears when the side flipped within the last 3 bars: report it as a change of side, not as an entry.

Reliability: no standalone forward edge was measured. Use only as stop/regime context.

Combinations:
- + `- Volatility` line: a wide stop goes with a high per-bar σ.
- + `- Regime:` line: when it says `no clear regime` or mean-reverting, a flip can be range noise.

Caveats: lags by construction (hangs from a 22-bar extreme), so a sharp reversal gives back part of the move before the side flips.
<!-- PROMPT_DIGEST:END -->
