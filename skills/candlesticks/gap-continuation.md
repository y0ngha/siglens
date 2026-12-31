---
name: Gap Continuation Guide (Tasuki / Neck)
description: Upside/Downside Tasuki Gap and On-Neck/In-Neck continuation candlestick interpretation guide with Bulkowski measured rates
type: candlestick
category: neutral
indicators: []
confidence_weight: 0.4
gating:
  tier: gated
  signal_kind: event
  triggers: [upside_gap_tasuki, downside_gap_tasuki, on_neck, in_neck]
token_cost: 499
digest_hash: "de575067"
digest_text_hash: "2c74a4b1"
---

## Overview

Textbook continuation patterns: a counter-trend candle that fails to undo the trend.

- **Upside Tasuki Gap**: bullish candle → bullish candle gapping above the first high → bearish candle opening below the second close and closing into the gap without closing it.
- **Downside Tasuki Gap**: mirror — bearish, bearish gapping below the first low, then a bullish candle opening above the second close that closes into the gap without closing it.
- **On Neck**: tall bearish candle → bullish candle opening below the prior low and closing at (about) the prior low.
- **In Neck**: tall bearish candle → bullish candle opening below the prior low and closing above the prior low, at most a quarter of the way into the prior body.

The core detector requires a prior move in the direction the pattern needs — at least 1 ATR over the 10 bars before its first bar — and the prompt's pattern line states that move. It is a short-term move only, so the larger trend must still be judged from the chart (MA/EMA stack, swing structure). Core scores all four as direction-neutral. For the tasuki gaps it only checks that the gap is not closed, not that the third candle entered it. On Neck: the close matches the prior low within the smaller of 0.2% of price and 0.1 ATR.

## Literature (Bulkowski, not measured by SIGLENS)

- Upside Tasuki Gap — Bulkowski (thepatternsite.com/UpsideTasukiGap.html): bullish continuation **57%**; overall performance rank **5 of 103**; rare (704 examples). Tidbit: after a downward breakout the stock sometimes returns to the launch price.
- Downside Tasuki Gap — (thepatternsite.com/DownsideTasukiGap.html): textbook bearish continuation, but in his data a **bullish reversal 54%** (continuation only 46%); overall rank **23**. Tidbit: a 4–6 week decline containing one is likely to see a reversal.
- On Neck — (thepatternsite.com/OnNeck.html): bearish continuation **56%**; overall rank **33**.
- In Neck — (thepatternsite.com/InNeck.html): bearish continuation **53%** (reversal 47%); overall rank **17**.
- All four sit near random on direction; Bulkowski's study contradicts the textbook for the Downside Tasuki Gap. Several trend well once they break out (good overall ranks).
- Weight 0.4 (weakest label: Downside Tasuki Gap, 46% in its claimed direction — near random, needs confirmation).

## Signal Interpretation

- Read these as **pauses**, not direction calls. The direction comes from the next close beyond the pattern's high or low.
- Upside Tasuki Gap: if the gap later closes (price trades back through it), the continuation read is void.
- Downside Tasuki Gap: do not assume the decline continues — in Bulkowski's study it leaned slightly to a bounce.
- Tasuki gaps: check from the bar rows whether the third candle actually entered the gap.
- Neck patterns: a weak bounce that stalls at the prior low; continuation is only slightly favored.
- **Ignore** in sideways ranges (ADX < 20).

## Caveats

- Neck patterns: in gapless markets (crypto, most intraday bars) this shape rests on tiny open/close differences — treat a detection there as weak.
- 24h markets (crypto) rarely print true gaps, so gap patterns there deserve extra scrutiny.
- Never derive a price target from the candles; defer levels to Market Reference / support-resistance.

## AI Analysis Instructions

<!-- PROMPT_DIGEST:START -->
Gap Continuation Guide (Tasuki / Neck)
- Interpret only if upside_gap_tasuki, downside_gap_tasuki, on_neck or in_neck is listed in the detected-pattern section.
- Tasuki: two same-direction candles with a gap, then a counter candle that opens back from the second close (below it for Upside, above it for Downside) and closes into the gap without closing it. On/In Neck: tall bearish candle → bullish candle opening below the prior low and closing at the prior low (On) or above it but at most a quarter into the prior body (In). Core scores all four as neutral. The detector already requires the prior move (at least 1 ATR over the 10 bars before the pattern) and the pattern's line states it: quote that move. It is a short-term move only; judge the larger trend yourself (MA/EMA stack, swing structure).
- Tasuki: core only checks that the gap is not closed; check whether the third candle actually entered it.
- Bulkowski's study (literature, US stocks; not measured by SIGLENS, so describe it in words: never quote its percentages, call them a probability or restate them as a ratio such as 50% or 반반): Upside Tasuki continued up somewhat more often than not and was among his best performers; Downside Tasuki is textbook bearish continuation but turned up slightly more often than it continued; On Neck and In Neck showed no reliable direction in his study (no usable edge either way). Near random on direction — needs confirmation.
- Read as a pause, not a direction call; direction = the next close beyond the pattern's high/low. Say so when Bulkowski's study contradicts the textbook (Downside Tasuki).
- Upside Tasuki: if the gap later closes, drop the continuation read.
- Ignore in sideways ranges (ADX < 20); gaps are rare in 24h markets (crypto).
- Neck patterns: in gapless markets (crypto, most intraday bars) this shape rests on tiny open/close differences — treat a detection there as weak.
- Never derive a target from the candles; cite levels only from Market Reference / S/R.
<!-- PROMPT_DIGEST:END -->
