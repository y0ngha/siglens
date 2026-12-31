---
name: Morning/Evening Star Guide
description: 3-candle reversal pattern interpretation guide for Morning Star and Evening Star
type: candlestick
category: neutral
indicators: []
confidence_weight: 0.65
gating:
  tier: gated
  signal_kind: event
  triggers: [morning_star, evening_star, morning_doji_star, evening_doji_star]
token_cost: 465
digest_hash: "4963c392"
digest_text_hash: "248400f6"
---

## Overview

Three-candle reversals.

- **Morning Star**: (1) tall bearish candle → (2) small body gapped below the first body → (3) bullish candle closing above the midpoint of the first body.
- **Evening Star**: (1) tall bullish candle → (2) small body gapped above the first body → (3) bearish candle closing below the midpoint of the first body.
- **Doji Star** variants: the middle candle is a doji.

The core detector requires a body gap between candles 1 and 2 and a third close past the first body's
midpoint. It does not check that the middle body is small, nor the second body gap (candles 2 to 3) that Bulkowski requires.
The core detector requires a prior move in the direction the pattern needs — at least 1 ATR over the 10 bars before its first bar — and the prompt's pattern line states that move. It is a short-term move only, so the larger trend must still be judged from the chart (MA/EMA stack, swing structure). When the doji variant has full gaps on both sides, shadows included, core labels it an abandoned baby instead.

## Literature (Bulkowski, not measured by SIGLENS)

- Morning Star — Bulkowski (thepatternsite.com/MorningStar.html): bullish reversal **78%** (reversal-rate rank 6); overall performance rank **12 of 103**.
- Evening Star — (thepatternsite.com/EveningStar.html): bearish reversal **72%**; overall rank **4**.
- Morning Doji Star — (thepatternsite.com/MorningDojiStar.html): bullish reversal **76%**; overall rank **25**.
- Evening Doji Star — (thepatternsite.com/EveningDojiStar.html): bearish reversal **71%**; overall rank **30**.
- The doji variants are **not** more reliable — each measures slightly below its plain version.
- All four are fairly rare (frequency ranks 66–81). For the plain stars Bulkowski notes the best-move figures rest on only 108 (morning) and 63 (evening) samples, so expect them to shrink.
- Bulkowski tidbits (same pages): taller candles perform better; the morning star works best as a downward retracement inside a primary uptrend.
- The ranks mix both breakout directions: the largest average move after an Evening Star was a rise of 8.77%, and after a Morning Star a drop — in both cases the breakout against the reversal. They are not evidence of strong follow-through in the reversal direction.
- Weight 0.65 (weakest label: Evening Doji Star 71%, 65–74% band).

## Signal Interpretation

- **Stronger**: clear prior trend into the pattern; tall first and third candles; the third close penetrates deep into the first body; above-average volume on the third candle; at support/resistance; RSI extreme or a MACD histogram turn.
- **Moderate**: third candle closes just past the midpoint; average volume.
- **Weak**: sideways range (ADX < 20); middle body nearly as large as the outer candles.

## Caveats

- In 24h markets (crypto) body gaps are rare, so these patterns seldom form — scrutinize a detection there.
- Very short timeframes are noisy; reliability drops.
- In gapless markets (crypto, most intraday bars) this shape rests on tiny open/close differences — treat a detection there as weak.
- Never derive a price target from the candles; defer levels to Market Reference / support-resistance.

## AI Analysis Instructions

<!-- PROMPT_DIGEST:START -->
Morning/Evening Star Guide (3-candle reversal)
- Interpret only if morning_star, evening_star, morning_doji_star or evening_doji_star is listed in the detected-pattern section.
- Shape: tall candle → small body gapped beyond the first body (doji in the Doji Star variants) → opposite candle closing past the first body's midpoint. The detector already requires the prior move (at least 1 ATR over the 10 bars before the pattern) and the pattern's line states it: quote that move. It is a short-term move only; judge the larger trend yourself (MA/EMA stack, swing structure). Core does not check that the middle body is small; verify it from the bar rows.
- Bulkowski's study (literature, US stocks; not measured by SIGLENS, so describe it in words: never quote its percentages, call them a probability or restate them as a ratio such as 50% or 반반): Morning Star, Evening Star and both Doji Star variants reversed in most of his cases, and Morning and Evening Star were among his best performers. The doji variants are NOT more reliable. Rare → small samples.
- His performance rank mixes both breakout directions, and for the Morning and Evening Star the largest average move followed the breakout AGAINST the reversal, often on few samples. Never present the rank as strong follow-through in the reversal direction.
- Stronger: clear prior trend; tall outer candles; deep third-candle penetration into the first body; above-average third-candle volume; at S/R; RSI extreme or MACD histogram turn. Morning Star works best as a pullback low inside a primary uptrend.
- Weak: sideways range (ADX < 20) or a middle body nearly as large as the outer candles.
- In gapless markets (crypto, most intraday bars) this shape rests on tiny open/close differences — treat a detection there as weak.
- Never derive a target; cite levels only from Market Reference / S/R.
<!-- PROMPT_DIGEST:END -->
