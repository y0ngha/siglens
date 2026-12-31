---
name: Keltner Channel Signal Guide
description: Keltner Channel(20, 10, 2.0) 신호 해석 가이드. ATR 기반 변동성 채널, 밴드 이탈, 국면별 해석
type: indicator_guide
indicators: ['keltnerChannel']
confidence_weight: 0.75
usage_roles: [signal, confirmation, measurement]
computed_card: keltner
gating:
  tier: gated
  signal_kind: state
  state:
    feature: keltner
    predicate: bandDistAtr
token_cost: 405
digest_hash: "7aef7ba1"
digest_text_hash: "87a08806"
---

## Overview

Keltner Channel, introduced by Chester Keltner in 1960 and given its ATR-based form by Linda Bradford Raschke, consists of three lines: an EMA middle line with ATR-based upper and lower bands. Unlike Bollinger Bands (which use standard deviation), Keltner Channel uses ATR for band width, producing smoother bands that are less reactive to sudden price spikes. The standard parameters are EMA(20) for the middle line and 2 × ATR(10) for band offsets.

## Signal Interpretation

### Channel Breakout (Momentum Signal)

- Close above the upper band: more than 2 × ATR(10) above the 20-bar average, a strong upward push. Close below the lower band: the mirror.
- `keltner_upper_breakout` / `keltner_lower_breakout` is listed on the bar that crosses. Past bands are not printed, so bars spent outside cannot be counted.
- Measured on daily bars (55 U.S. + 10 Korean symbols pooled, 2018–2026): neither Keltner breakout showed an edge over matched dates at 1, 5, 10 or 20 bars; not measured on other timeframes.

### Reading by Regime

- ADX ≥ 25 with price beyond the band on the trend side: the trend is pushing on.
- ADX < 20 with price at a band: stretched inside a range, with room back toward the middle line.

### Middle Line (EMA) as Dynamic Support/Resistance

- Price above the middle EMA line: bullish structural positioning — the middle line acts as dynamic support on pullbacks.
- Price below the middle EMA line: bearish structural positioning — the middle line acts as dynamic resistance on rallies.

### Bollinger-Keltner Squeeze

- The squeeze state is computed by the Squeeze Momentum indicator with a 1.5 multiplier on both bands. It cannot be derived by comparing the printed Bollinger (20, 2) and Keltner (2 × ATR) bands: the result can contradict the engine.
- Quote the `Squeeze Momentum` line instead.

## Recommended Combinations

- Keltner Channel + ADX: decides between a trend pushing on and a stretch inside a range.
- Keltner Channel + Bollinger or RSI extremes: they describe the same stretch, not separate proof.
- Keltner Channel + ATR: a rising ATR means the bands are widening with the move.

## Caveats

- Keltner Channel bands are smoother than Bollinger Bands because ATR changes more gradually than standard deviation. This means Keltner is slower to react to sudden volatility spikes — both an advantage (fewer false signals) and a disadvantage (slower adaptation).
- In strongly trending markets, price can ride outside the Keltner band for extended periods (band walk). Do not take mean reversion trades against a strong trend.
- The parameters (EMA 20, ATR 10, multiplier 2.0) are fixed by the engine.

<!-- PROMPT_DIGEST:START -->
### Keltner Channel (EMA 20, ATR 10, multiplier 2.0): ATR-based volatility channel

Middle = EMA(20), bands = 2 × ATR(10) away. Only the latest bands are printed. This guide appears when the close is beyond a band or within half an ATR of one.

Position:
- Close above the upper band = more than 2 ATR(10) above the 20-bar average: strong upward push. Close below the lower band = the mirror: strong downward push.
- Near a band but inside = approaching that extreme.
- Middle line: price above = bullish side, below = bearish side.
- `keltner_upper_breakout` / `keltner_lower_breakout` listed = the close crossed the band on the last bar. Otherwise do not say it just broke out, and do not count bars outside the band.
Measured on daily bars (55 U.S. + 10 Korean symbols pooled, 2018–2026): neither Keltner breakout showed an edge over matched dates at 1, 5, 10 or 20 bars; not measured on other timeframes. Describe the push; do not call it a reliable signal.

Reading by regime:
- ADX ≥ 25 and price beyond the band on the trend side = the trend pushing on; price can stay outside for a long time.
- ADX < 20 and price at a band = stretched inside a range; room back toward the middle.

Squeeze: quote the state on the `Squeeze Momentum` line (`squeeze ON` / `squeeze OFF`, duration). Do not derive it by comparing the printed Bollinger and Keltner bands; the engine uses different multipliers.

Combinations: + Bollinger or RSI extremes: they describe the same stretch, not separate proof. + ATR tag: [rising] = the bands are widening with the move.

Caveats: slower than Bollinger to react to a volatility spike.
<!-- PROMPT_DIGEST:END -->

