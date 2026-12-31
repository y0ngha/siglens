---
name: Above/Below the Stomach Guide
description: Above the Stomach / Below the Stomach two-candle reversal interpretation guide with Bulkowski measured rates
type: candlestick
category: neutral
indicators: []
confidence_weight: 0.55
gating:
  tier: gated
  signal_kind: event
  triggers: [above_the_stomach, below_the_stomach]
token_cost: 360
digest_hash: "79cf6ca4"
digest_text_hash: "c1a8583d"
---

## Overview

Two-candle reversals where the second candle opens past the midpoint of the first candle's body, in the opposite color.

- **Above the Stomach**: long bearish candle → bullish candle that opens (and closes) at or above the midpoint of the first body. Textbook context: a downtrend.
- **Below the Stomach**: long bullish candle → bearish candle that opens (and closes) at or below the midpoint of the first body. Textbook context: an uptrend.

The core detector requires a **long-bodied first candle** (Bulkowski lets it be any size). The core detector requires a prior move in the direction the pattern needs — at least 1 ATR over the 10 bars before its first bar — and the prompt's pattern line states that move. It is a short-term move only, so the larger trend must still be judged from the chart (MA/EMA stack, swing structure). The detector also checks the stomach last, so a pair that already matches another two-candle label (engulfing, harami, piercing, etc.) keeps that label instead.

## Literature (Bulkowski, not measured by SIGLENS)

- Above the Stomach — Bulkowski (thepatternsite.com/AboveStomach.html): bullish reversal **66%**; overall performance rank **31 of 103**. S&C V.29:11 ("The Eight Best-Performing Candles"): ranked first among the common bullish reversals, average 10-day rise 2.74%.
- Below the Stomach — (thepatternsite.com/BelowStomach.html): bearish reversal **60%**; rank **59 of 103** (middle of the pack).
- Bulkowski tidbits (same pages): Above works best as a downward retracement inside a rising primary trend, and within a third of the yearly low; Below works best as an upward retracement inside a falling primary trend.
- Weight 0.55 (weakest label: Below the Stomach 60%, 55–64% band). The bullish version measures clearly stronger.

## Signal Interpretation

- **Check the larger trend.** The detector guarantees only the short-term move before the pattern (decline before Above, rise before Below); the pattern line states it. Judge the larger trend separately.
- **Stronger**: Above the Stomach ending a pullback inside an uptrend; near support (Above) / resistance (Below); above-average volume on the second candle.
- **Weak**: sideways range (ADX < 20); Below the Stomach (close to the random end of its band).

## Caveats

- A later close beyond the pattern's far extreme (above its high for Above, below its low for Below) is the confirmation; before that it is a clue only.
- In gapless markets (crypto, most intraday bars) this shape rests on tiny open/close differences — treat a detection there as weak.
- Never derive a price target from the candles; defer levels to Market Reference / support-resistance.

## AI Analysis Instructions

<!-- PROMPT_DIGEST:START -->
Above/Below the Stomach Guide
- Interpret only if above_the_stomach or below_the_stomach is listed in the detected-pattern section.
- Above = long bearish candle, then a bullish candle opening/closing at or above the 1st body's midpoint. Below = long bullish candle, then a bearish candle opening/closing at or below that midpoint. The detector requires the long 1st body.
- Bulkowski's study (literature, US stocks; not measured by SIGLENS, so describe it in words: never quote its percentages, call them a probability or restate them as a ratio such as 50% or 반반): Above reversed up in most of his cases (S&C V.29:11: best common bullish reversal); Below reversed down somewhat more often than not and performed below average.
- The detector already requires the prior move (at least 1 ATR over the 10 bars before the pattern) and the pattern's line states it: quote that move. It is a short-term move only; judge the larger trend yourself (MA/EMA stack, swing structure).
- Stronger: Above ending a pullback inside an uptrend (Bulkowski's best case); at support/resistance; above-average 2nd-candle volume. Weak: ADX < 20; Below is close to random.
- Confirmation = a later close beyond the pattern's far extreme.
- In gapless markets (crypto, most intraday bars) this shape rests on tiny open/close differences — treat a detection there as weak.
- Never derive a target from the candles; cite levels only from Market Reference / S/R.
<!-- PROMPT_DIGEST:END -->
