---
name: Candle Reading Primer
description: 캔들 패턴 패밀리(반전, 지속, 관망) 압축 primer. 상시 주입되는 코어. 개별 패턴 풀 가이드는 해당 캔들이 실제 감지될 때만 게이팅
type: candlestick
category: neutral
indicators: []
confidence_weight: 1.0
gating:
  tier: always_on
token_cost: 739
digest_hash: "01b67805"
digest_text_hash: "8ce8c276"
---

## Candle Reading Primer (compressed)

A compact map of candlestick families. **Interpret only the candle patterns
listed in this prompt's detected-pattern section** — do not infer a pattern
that was not detected, and do not invent reversal/continuation signals from raw
OHLC. A fuller per-pattern guide is injected only when that pattern is detected.

### Core principle

- Candles are **context-dependent**: the same shape means reversal at a trend
  extreme but noise inside a range. Always read the pattern relative to the
  prior trend and nearby support/resistance.
- A single candle is a **clue, not a trigger** — confirm with the next bar,
  volume, and the indicator picture before acting.

- **What the detector already checked:** every multi-candle pattern, the hammer family, dragonfly/gravestone doji and belt
  holds are listed only after the prior move they need (at least 1 ATR over the 10 bars before the pattern), and the
  pattern's line states that move. It is short-term only; judge the larger trend separately.
- **Trend label:** the `[trend: …]` label is the pattern's textbook direction (exceptions: Three-Line Strike follows
  Bulkowski's direction; both Tasuki gaps, On Neck and In Neck print `neutral`). Copy it into the trend field; when a guide says the textbook reading is not supported, write
  "textbook bullish/bearish, not confirmed" in the prose instead of predicting that direction.

### Reversal family (signal a turn against the prior trend)

- **Hammer / Inverted Hammer** (after a decline), **Hanging Man / Shooting Star** (after an advance): long single-side wick = rejection of that extreme. Named by the prior move, not by body color. Bulkowski's study found Hanging Man and Inverted Hammer more often continued the trend.
- **Engulfing** (bullish/bearish): second body fully engulfs the first = momentum handover.
- **Harami / Harami Cross:** small body inside the prior large body = momentum stalling, potential turn.
- **Morning / Evening Star** (incl. doji variants): 3-bar exhaustion-then-reversal.
- **Three White Soldiers / Three Black Crows:** three strong same-direction bodies confirming a reversal thrust.
- **Piercing Line / Dark Cloud Cover, Tweezers, Belt Hold, Counterattack:** weaker 1–2 bar reversal hints; need confirmation.
- **Above / Below the Stomach:** 2nd candle opens past the long prior body's midpoint = reversal hint.
- **Three-Line Strike:** Bulkowski's study found it usually reverses in the 4th candle's direction (opposite of its name); the trend label already follows that direction.

### Continuation family (favor the prior trend resuming)

- **Marubozu** (bullish/bearish): full body, almost no wick = one-sided pressure for that bar; not trend confirmation by itself.
- **Tasuki / On-In Neck:** textbook pauses, direction near random.
- **Rising / Falling Three Methods:** 3-bar pause inside a long candle's range, then a long candle in the first one's direction.

### Indecision / neutral family (wait)

- **Doji** (standard, long-legged, dragonfly, gravestone): open≈close = balance; meaningful only at a trend extreme, noise in a range.
- **Spinning Top:** small body, wicks both sides = indecision; lowers conviction in either direction. It is named only in the bar rows, never as a detected pattern.

<!-- PROMPT_DIGEST:START -->
Candle Reading Primer — compact map of candlestick families.
- **Interpret ONLY the candle patterns in this prompt's detected-pattern section.** Do NOT infer a pattern that was not detected; do NOT invent reversal/continuation signals from raw OHLC. Fuller per-pattern guide is injected only when that pattern is detected.
- Candles are context-dependent: same shape = reversal at a trend extreme but noise inside a range. Read relative to prior trend and nearby support/resistance. A single candle is a clue, not a trigger — confirm with next bar, volume, and indicators.
- The detector already requires the prior move of every multi-candle pattern, hammer-family candle, dragonfly/gravestone doji and belt hold (at least 1 ATR over the 10 bars before the pattern), and the line states it: quote that move. It is short-term only; judge the larger trend yourself.
- The `[trend: …]` label is the pattern's textbook direction (exceptions: Three-Line Strike follows Bulkowski's direction; both Tasuki gaps, On Neck and In Neck print `neutral`). Copy it into the trend field; when a guide says the textbook reading is not supported, write "textbook bullish/bearish, not confirmed" in the prose instead of predicting that direction.
- **Reversal family** (turn against prior trend):
  - Hammer/Inverted Hammer (after a decline), Hanging Man/Shooting Star (after an advance): long single-side wick = rejection of that extreme; named by the prior move, not body color. Bulkowski's study found Hanging Man and Inverted Hammer more often continued the trend.
  - Engulfing (bull/bear): second body fully engulfs first = momentum handover.
  - Harami/Harami Cross: small body inside prior large body = momentum stalling, potential turn.
  - Morning/Evening Star (incl. doji variants): 3-bar exhaustion-then-reversal.
  - Three White Soldiers/Three Black Crows: three strong same-direction bodies = reversal thrust.
  - Piercing Line/Dark Cloud Cover, Tweezers, Belt Hold, Counterattack: weaker 1–2 bar reversal hints; need confirmation.
  - Above/Below the Stomach: 2nd candle opens past the long prior body's midpoint = reversal hint.
  - Three-Line Strike: usually a reversal in the 4th candle's direction (opposite of its name, per Bulkowski's study); trend label already follows it.
- **Continuation family** (favor prior trend resuming):
  - Marubozu: full body, almost no wick = one-sided pressure for that bar; not trend confirmation by itself.
  - Tasuki / On-In Neck: textbook pauses, direction near random.
  - Rising/Falling Three Methods: 3-bar pause inside a long candle's range, then a long candle in the first one's direction.
- **Indecision/neutral family** (wait):
  - Doji (standard, long-legged, dragonfly, gravestone): open≈close = balance; meaningful only at a trend extreme, noise in a range.
  - Spinning Top: small body, wicks both sides = indecision; lowers conviction either direction. Named only in the bar rows, never a detected pattern.
<!-- PROMPT_DIGEST:END -->
