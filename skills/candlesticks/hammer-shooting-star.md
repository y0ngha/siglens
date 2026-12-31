---
name: Hammer/Shooting Star Guide
description: Single-candle reversal pattern interpretation guide (Hammer, Inverted Hammer, Shooting Star, Hanging Man)
type: candlestick
category: neutral
indicators: []
confidence_weight: 0.4
gating:
  tier: gated
  signal_kind: event
  triggers: [hammer, inverted_hammer, shooting_star, hanging_man]
token_cost: 486
digest_hash: "aa8f3420"
digest_text_hash: "efc6f413"
---

## Overview

Single candles with one long shadow (≥ 2× the body) and an opposite shadow no longer than the body (a clean textbook one is near zero).

- **Hammer** / **Hanging Man**: long lower shadow. Textbook: hammer after a decline (bullish), hanging man after an advance (bearish).
- **Inverted Hammer** / **Shooting Star**: long upper shadow. Textbook: inverted hammer after a decline (bullish), shooting star after an advance (bearish).

**How the core names them**: by the prior move, not by body color. A long lower shadow is a `hammer` after a decline and a
`hanging_man` after an advance; a long upper shadow is an `inverted_hammer` after a decline and a `shooting_star` after an
advance. The body can be either color. The move must be at least 1 ATR over the 10 bars before the candle, and the
prompt's pattern line states it; it is a short-term move only, so the larger trend must still be judged from the chart.

## Literature (Bulkowski, not measured by SIGLENS)

- Hammer — Bulkowski (thepatternsite.com/Hammer.html): bullish reversal **60%**; overall performance rank **65 of 103**. Tidbit: white-bodied hammers perform best.
- Shooting Star, one-candle — (thepatternsite.com/ShootingStar.html): bearish reversal **59%**; overall rank **55**.
- Hanging Man — (thepatternsite.com/HangingMan.html): textbook bearish reversal, but in his data a **bullish continuation 59%** (bearish reversal only 41%); overall rank **87**.
- Inverted Hammer — (thepatternsite.com/HammerInv.html; Bulkowski defines it as two candles: a tall bearish candle, then the inverted hammer, in a downtrend; core checks one candle only, so his result is indicative): textbook bullish reversal, but in his data a **bearish continuation 65%** (bullish reversal only 35%); overall rank **6** (large moves once it breaks).
- Weight 0.4 (weakest labels: Inverted Hammer 35%, Hanging Man 41% in their claimed direction — near random or worse, needs confirmation).

## Signal Interpretation

- **Hammer / Shooting Star** (the pair his study rates better, see above): stronger after a clear prior move, with the long shadow probing a support (hammer) or resistance (shooting star) level, a shadow ≥ 3× the body, and above-average volume.
- **Hanging Man / Inverted Hammer**: do not state the textbook reversal. Bulkowski's study found the existing trend more often continued.
- Confirmation for any of them = a later close beyond the candle's opposite end (above its high for a bullish read, below its low for a bearish read).
- **Ignore** in sideways ranges (ADX < 20). Shadow ratios are unstable on very short timeframes.

## Caveats

- Never trade a single candle alone.
- Never derive a price target from the candle; defer levels to Market Reference / support-resistance.

## AI Analysis Instructions

<!-- PROMPT_DIGEST:START -->
Hammer/Shooting Star Guide (Hammer, Inverted Hammer, Shooting Star, Hanging Man)
- Interpret only if hammer, inverted_hammer, shooting_star or hanging_man is listed in the detected-pattern section.
- Shape: one long shadow ≥ 2× body, opposite shadow ≤ 1× body (a clean textbook one is near zero). Core names by the PRIOR MOVE, not body color: long lower shadow = hammer after a decline, hanging_man after an advance; long upper shadow = inverted_hammer after a decline, shooting_star after an advance. Body color can be either; do not infer it from the name.
- The detector already requires the prior move (at least 1 ATR over the 10 bars before the pattern) and the pattern's line states it: quote that move. It is a short-term move only; judge the larger trend yourself (MA/EMA stack, swing structure).
- Bulkowski's study (literature, US stocks; not measured by SIGLENS, so describe it in words: never quote its percentages, call them a probability or restate them as a ratio such as 50% or 반반): Hammer (white bodies best) and Shooting Star reversed somewhat more often than not and performed below average. Hanging Man is textbook bearish but more often acted as a bullish continuation, among his weakest performers. Inverted Hammer (his is a two-candle pattern after a tall bearish candle; core checks one candle, so indicative only) more often acted as a bearish continuation and, once price broke out, was among his best performers. Near random or worse — needs confirmation.
- Hammer/Shooting Star: stronger after a clear prior move, with the shadow probing S/R, shadow ≥ 3× body, above-average volume.
- Hanging Man/Inverted Hammer: never state the textbook reversal; say Bulkowski's study found the trend more often continued.
- Confirmation = a later close beyond the candle's opposite end (above its high / below its low). Ignore in sideways ranges (ADX < 20).
- Never derive a target; cite levels only from Market Reference / S/R.
<!-- PROMPT_DIGEST:END -->
