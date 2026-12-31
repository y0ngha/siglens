---
name: ATR Signal Guide
description: ATR(14) 신호 해석 가이드. 변동성 측정, 지지선까지의 거리 판단, 브레이크아웃 확인
type: indicator_guide
indicators: ['atr']
confidence_weight: 0.8
usage_roles: [confirmation, measurement, risk]
computed_card: atr
gating:
  tier: always_on
token_cost: 287
digest_hash: "dfea1d8c"
digest_text_hash: "cf3281f1"
---

## Overview

ATR (Average True Range), developed by J. Welles Wilder in 1978, measures market volatility by calculating the average of True Range over a defined period. Unlike most indicators, ATR does not indicate price direction — it quantifies the magnitude of price movement. The standard period is 14 bars. ATR is a foundational building block for volatility-based indicators such as Supertrend, Keltner Channel, and many adaptive stop-loss systems.

## Signal Interpretation

### Volatility Assessment

- Rising ATR: volatility is expanding — larger swings, seen at trend starts, breakouts and sell-offs alike.
- Falling ATR: volatility is contracting — price movement is compressing.
- The prompt prints the latest ATR with its recent direction and `ATR % of price`, not a long history, so "historically low" cannot be claimed. Compression is read from the `Squeeze Momentum` line.

### Stop Distance

- ATR tells whether a support level is far enough away: closer than 1 ATR is inside normal bar noise.
- The product's stop must be a printed level. A price calculated from ATR (such as entry − 2×ATR) is never used as the stop or the exit.

### Position Sizing (reference only)

- Traders often size a position as Account Risk / (ATR × Multiplier) so that volatile and calm assets carry a similar risk. The prompt has no account data, so the model does not calculate a size.

### Breakout Confirmation

- Breakout with ATR rising: the range is expanding with the move.
- Breakout with ATR flat or falling: no expansion behind it.

## Recommended Combinations

- ATR + ADX: ATR measures bar width; ADX measures trend strength. A trending ADX with a rising ATR is a trend with widening swings.
- ATR + Squeeze Momentum: compression is quoted from the `Squeeze Momentum` line, not inferred from ATR.

## Caveats

- ATR does not indicate direction. A high ATR reading means large price swings, but says nothing about whether the next move will be up or down.
- ATR is heavily influenced by gap moves. A gap lifts ATR at once; because of Wilder smoothing the effect fades gradually and is still felt after 14 bars.
- Different asset classes have vastly different ATR scales. Always compare ATR as a percentage of price (ATR / Close × 100) when comparing volatility across instruments.
- ATR is a lagging indicator — it reflects past volatility, not future volatility. Use it for calibrating risk parameters, not for predicting directional moves.

<!-- PROMPT_DIGEST:START -->
### ATR Signal Guide
- ATR(14) measures how wide the bars are, NOT direction. Printed as `- ATR(14)` with [rising], [falling] or [flat], and as `- ATR % of price` in ## Indicator State.

Volatility:
- [rising]: swings are widening (trend starts, breakouts, sell-offs alike). [falling]: swings are narrowing.
- The prompt prints no long ATR history: do not call ATR historically low or high. For compression, quote the state on the `Squeeze Momentum` line.
- Compare across symbols only with `ATR % of price`.

Stop distance:
- Use ATR to judge whether a printed support is far enough away (closer than 1 ATR = inside normal bar noise). Never output an ATR-derived price as the stop; pick a printed level.
- No account size is given: do not calculate a position size.

Breakout: breakout + ATR [rising] = range expanding with the move; [falling]/[flat] = no expansion behind it.

Combinations:
- + ADX: ADX = trend strength, ATR = bar width. ADX trending with ATR [rising] = a trend with widening swings.

Caveats: ATR describes past bars, not the next move. A gap lifts ATR at once and fades gradually, still felt after 14 bars (Wilder smoothing).
<!-- PROMPT_DIGEST:END -->
