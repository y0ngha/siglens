---
name: Doji Pattern Guide
description: Interpretation guide for Doji-family candlestick patterns (Standard, Long-legged, Dragonfly, Gravestone)
type: candlestick
category: neutral
indicators: []
confidence_weight: 0.4
gating:
  tier: gated
  signal_kind: event
  triggers: [doji, gravestone_doji, dragonfly_doji]
token_cost: 400
digest_hash: "0b68ef31"
digest_text_hash: "9807a519"
---

## Overview

Indecision candles: the open and close are close together, so neither side won the session.

- **Doji** (standard / long-legged): body ≤ 10% of the high–low range (core threshold), shadows on both sides. Long-legged = both shadows very long.
- **Dragonfly Doji**: doji with (almost) no upper shadow — a long lower shadow, close near the high.
- **Gravestone Doji**: doji with (almost) no lower shadow — a long upper shadow, close near the low.
- **Spinning Top**: small body (≤ 40% of the range in the core) with shadows on both sides — a milder form of indecision. It appears only as a bar tag in the bar rows, never as a detected pattern, so it never selects this guide.

A plain doji is shape-only. Core prints a dragonfly only after a decline and a gravestone only after an advance (at least 1 ATR over the 10 bars before the candle), and the pattern's line states that move; the same shape elsewhere is printed as a plain doji.

## Literature (Bulkowski, not measured by SIGLENS)

All Bulkowski figures below are near random — needs confirmation.

- Dragonfly Doji (thepatternsite.com/Dragonfly.html): reversal **50%**; overall performance rank **98 of 103**; it breaks out upward most often. Bulkowski, "The Eight Best-Performing Candles" (S&C V.29:11): its reversal-rate rank is only 55/103, but after an **uptrend** with a close below its low it was the second-best common bearish reversal (average 10-day move 3.89%) — the textbook "bullish" reading is not what the data shows. Core never labels that case: after an advance the same shape is printed as a plain doji.
- Gravestone Doji (thepatternsite.com/Gravestone.html): bearish reversal **51%**; overall rank **77**. Tidbit: ignore it in congestion areas.
- Standard doji: Bulkowski publishes no single rate; his trend-context versions are all near 50% — northern doji (after an uptrend) bullish continuation **51%**, rank 83 (thepatternsite.com/NorthernDoji.html); southern doji (after a downtrend) bullish reversal **52%**, rank 78 (thepatternsite.com/SouthernDoji.html); long-legged doji bullish continuation **51%**, rank 37 (thepatternsite.com/LongLegDoji.html).
- Spinning Top: black reversal **51%**, rank 73 (thepatternsite.com/SpinTopBlack.html); white reversal **50%**, rank 69 (thepatternsite.com/SpinTopWhite.html). The two most common candles (frequency ranks 1 and 2).
- Weight 0.4 (every label < 55%).

## Signal Interpretation

- A doji marks a **pause**, never a direction by itself. Direction comes from the next close beyond the candle's high (up) or low (down).
- **More relevant**: at the end of an extended trend, at a support/resistance level, with RSI at an extreme or price at a Bollinger band. Taller candles (longer shadows) move farther after the breakout (Bulkowski tidbits on the gravestone and long-legged doji pages).
- **Ignore**: inside a sideways range (ADX < 20) — there it is only reduced volatility.

## Caveats

- Do not describe a dragonfly as bullish or a gravestone as bearish without the confirming close; they showed no reliable direction in his study (no usable edge either way).
- Spinning tops are so common that one alone carries almost no information.
- Never derive a price target from the candle; defer levels to Market Reference / support-resistance.

## AI Analysis Instructions

<!-- PROMPT_DIGEST:START -->
Doji Pattern Guide (Standard, Long-legged, Dragonfly, Gravestone)
- Interpret only if doji, dragonfly_doji or gravestone_doji is listed in the detected-pattern section.
- Shapes (core): doji = body ≤ 10% of range; dragonfly = doji with ~no upper shadow; gravestone = doji with ~no lower shadow. A plain doji is shape-only; a dragonfly or gravestone line states the prior move it requires: quote it. Spinning top appears only as a bar tag and never selects this guide.
- Bulkowski's study (literature, US stocks; not measured by SIGLENS, so describe it in words: never quote its percentages, call them a probability or restate them as a ratio such as 50% or 반반): Dragonfly showed no reliable direction in his study (no usable edge either way) and was among his weakest performers (core prints dragonfly only after a decline and gravestone only after an advance; the same shape elsewhere is printed as a plain doji). Gravestone and a doji after an uptrend or after a downtrend also showed no reliable direction in his study (no usable edge either way). All near random — needs confirmation.
- Read as a pause, never a direction. Direction = the next close beyond the candle's high (up) or low (down); until then say "indecision, awaiting confirmation".
- More relevant at the end of an extended trend, at S/R, with RSI extreme or a Bollinger band touch; longer shadows move farther after the breakout.
- In a sideways range (ADX < 20) say "Doji appeared in a sideways range, so it is difficult to interpret as a reversal signal".
- Never derive a target; cite levels only from Market Reference / S/R.
<!-- PROMPT_DIGEST:END -->
