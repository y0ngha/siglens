---
name: Tweezers Pattern Guide
description: Tweezers Top/Bottom candlestick pattern interpretation guide with Bulkowski measured rates
type: candlestick
category: neutral
indicators: []
confidence_weight: 0.4
gating:
  tier: gated
  signal_kind: event
  triggers: [tweezers_top, tweezers_bottom]
token_cost: 372
digest_hash: "82171e26"
digest_text_hash: "acb7cd0f"
---

## Overview

Two adjacent candles sharing (nearly) the same extreme.

- **Tweezers Top**: bullish candle, then a candle with the same high (the core allows the smaller of 0.2% of price and 0.1 ATR). Textbook: bearish reversal at the end of an uptrend — the shared high marks resistance.
- **Tweezers Bottom**: bearish candle, then a candle with the same low. Textbook: bullish reversal at the end of a downtrend — the shared low marks support.

The core detector requires a prior move in the direction the pattern needs — at least 1 ATR over the 10 bars before its first bar — and the prompt's pattern line states that move. It is a short-term move only, so the larger trend must still be judged from the chart (MA/EMA stack, swing structure). Core also requires a real (non-doji) first body and a second close beyond the first close, away from the shared extreme.

## Literature (Bulkowski, not measured by SIGLENS)

- Tweezers Top — Bulkowski (thepatternsite.com/TweezersTop.html, ~20,000 samples): acts as a **bullish continuation 56%** of the time, i.e. a bearish reversal only 44%; overall performance rank **81 of 103**. Tidbit: trade in the direction of the prevailing trend.
- Tweezers Bottom — (thepatternsite.com/TweezersBottom.html): acts as a **bearish continuation 52%**, i.e. a bullish reversal only 48%; overall rank **44**.
- Both are near random — needs confirmation. Bulkowski's study contradicts the textbook reversal reading.
- Weight 0.4 (<55% band).

## Signal Interpretation

- Treat the shared high/low as a **minor level to watch**, not a reversal call.
- **Meaningful only** when the level coincides with a known support/resistance, the candles are tall, and a later close breaks away from the level (below the pair for a Top, above it for a Bottom).
- **Ignore** in sideways ranges (ADX < 20) — matching highs/lows are common noise there.

## Caveats

- Never state a reversal from tweezers alone; in Bulkowski's study the existing trend more often continued.
- Never derive a price target from the candles; defer levels to Market Reference / support-resistance.

## AI Analysis Instructions

<!-- PROMPT_DIGEST:START -->
Tweezers Pattern Guide
- Interpret only if tweezers_top or tweezers_bottom is listed in the detected-pattern section.
- Shape: two adjacent candles with (nearly) equal highs (Top, after a bullish candle) or equal lows (Bottom, after a bearish candle). Highs or lows match within the smaller of 0.2% of price and 0.1 ATR. Core also requires a second close away from the shared extreme, beyond the first close. The detector already requires the prior move (at least 1 ATR over the 10 bars before the pattern) and the pattern's line states it: quote that move. It is a short-term move only; judge the larger trend yourself (MA/EMA stack, swing structure).
- Bulkowski's study (literature, US stocks; not measured by SIGLENS, so describe it in words: never quote its percentages, call them a probability or restate them as a ratio such as 50% or 반반): Tweezers Top more often acted as a bullish continuation than as a reversal, among his weakest performers; Tweezers Bottom showed no reliable direction in his study (no usable edge either way). Near random — needs confirmation; the textbook reversal reading is not supported.
- Use the shared high/low only as a minor level to watch. It matters only if it coincides with known S/R and a later close breaks away from the pair (below it for a Top, above it for a Bottom).
- Ignore in sideways ranges (ADX < 20). Never call a reversal from tweezers alone.
- Never derive a target from the candles; cite levels only from Market Reference / S/R.
<!-- PROMPT_DIGEST:END -->
