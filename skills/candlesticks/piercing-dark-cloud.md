---
name: Piercing Line / Dark Cloud Cover Guide
description: Piercing Line and Dark Cloud Cover two-candle reversal interpretation guide with Bulkowski measured rates
type: candlestick
category: neutral
indicators: []
confidence_weight: 0.55
gating:
  tier: gated
  signal_kind: event
  triggers: [piercing_line, dark_cloud_cover]
token_cost: 416
digest_hash: "eff3b162"
digest_text_hash: "36c83cda"
---

## Overview

Two-candle reversals where the second candle closes deep into, but not beyond, the first body.

- **Piercing Line** (bullish): a tall bearish candle, then a bullish candle that opens below the prior close and closes above the midpoint of the prior body but below its open.
- **Dark Cloud Cover** (bearish): a tall bullish candle, then a bearish candle that opens above the prior close and closes below the midpoint of the prior body but above its open.

The textbook version needs a gap beyond the prior candle's extreme; the core detector only requires an
open beyond the prior close. The core detector requires a prior move in the direction the pattern needs — at least 1 ATR over the 10 bars before its first bar — and the prompt's pattern line states that move. It is a short-term move only, so the larger trend must still be judged from the chart (MA/EMA stack, swing structure).

## Literature (Bulkowski, not measured by SIGLENS)

- Piercing Line — Bulkowski (thepatternsite.com/Piercing.html): bullish reversal **64%** of the time; overall performance rank **13 of 103**. Tidbits: taller candles perform better; avoid it when the primary trend is down.
- Dark Cloud Cover — Bulkowski (thepatternsite.com/DarkCloudCover.html): bearish reversal **60%** of the time; overall performance rank **22 of 103**. Tidbit: it breaks out downward most often.
- Both turn price only modestly more often than chance, but when the breakout comes the trend tends to carry (good overall ranks).
- Weight 0.55 (weaker label: Dark Cloud Cover 60%, 55–64% band).

## Signal Interpretation

- **Stronger**: clear prior trend into the pattern; tall bodies; the second close penetrates well past the midpoint; at support (Piercing) or resistance (Dark Cloud); above-average volume on the second candle.
- **Moderate**: short prior move, average bodies.
- **Weak**: sideways range (ADX < 20); Piercing inside a strong primary downtrend.

## Caveats

- Confirmation = a later close beyond the pattern's far extreme (above the high for Piercing, below the low for Dark Cloud). Until then it is a hint.
- If the second candle closes beyond the first body entirely, it is an engulfing, not this pattern.
- In gapless markets (crypto, most intraday bars) this shape rests on tiny open/close differences — treat a detection there as weak.
- Never derive a price target from the candles; defer levels to Market Reference / support-resistance.

## AI Analysis Instructions

<!-- PROMPT_DIGEST:START -->
Piercing Line / Dark Cloud Cover Guide
- Interpret only if piercing_line or dark_cloud_cover is listed in the detected-pattern section.
- Piercing (bullish): tall bearish candle → bullish candle opening below the prior close and closing above the prior body's midpoint but below its open. Dark Cloud (bearish): mirror after a tall bullish candle. The detector already requires the prior move (at least 1 ATR over the 10 bars before the pattern) and the pattern's line states it: quote that move. It is a short-term move only; judge the larger trend yourself (MA/EMA stack, swing structure). Bulkowski's version opens beyond the prior low/high; core accepts any open beyond the prior close.
- Bulkowski's study (literature, US stocks; not measured by SIGLENS, so describe it in words: never quote its percentages, call them a probability or restate them as a ratio such as 50% or 반반): Piercing and Dark Cloud reversed more often than not and ranked among his better performers. Turns only modestly more often than chance, but trends reasonably once it breaks.
- Stronger: clear prior trend; tall bodies; deep penetration past the midpoint; at support (Piercing) / resistance (Dark Cloud); above-average 2nd-candle volume. Weak: sideways range (ADX < 20); Piercing inside a strong primary downtrend (Bulkowski: avoid).
- Confirmation = a later close beyond the pattern's far extreme (above its high / below its low). Call it a hint until then.
- In gapless markets (crypto, most intraday bars) this shape rests on tiny open/close differences — treat a detection there as weak.
- Never derive a target from the candles; cite levels only from Market Reference / S/R.
<!-- PROMPT_DIGEST:END -->
