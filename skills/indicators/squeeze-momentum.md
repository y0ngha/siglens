---
name: 스퀴즈 모멘텀 신호 가이드
description: Squeeze Momentum Indicator(BB:20, KC:20, mult:1.5) 신호 해석 가이드. 변동성 압축 상태, 모멘텀 방향과 0선 교차
type: indicator_guide
indicators: ['squeezeMomentum']
confidence_weight: 0.75
usage_roles: [signal, confirmation, measurement]
computed_card: squeeze_momentum
gating:
  tier: gated
  signal_kind: event
  triggers: [squeeze_momentum_bullish, squeeze_momentum_bearish]
token_cost: 456
digest_hash: "c54b773f"
digest_text_hash: "cb94e813"
---

## Overview

The Squeeze Momentum Indicator, originally developed by LazyBear (PineScript: https://www.tradingview.com/script/nqQ1DT5a-Squeeze-Momentum-Indicator-LazyBear/), combines Bollinger Bands (BB) and Keltner Channel (KC) to detect periods of volatility compression ("squeeze") and measures momentum alongside it.

**Parameters used:** BB length = 20, KC length = 20, KC multiplier = 1.5 (applied to both BB deviation and KC ATR offset).

**BB deviation note:** The standard Bollinger Bands definition uses a deviation multiplier of 2.0. This implementation follows LazyBear's original PineScript faithfully, where the `mult` parameter is declared but never referenced — the BB deviation is computed as `multKC × stdev(close, bbLength)` with `multKC = 1.5`. As a result, the squeeze bands in this indicator are narrower than a conventional BB(20, 2.0) and produce more frequent squeeze transitions than a textbook BB reading would suggest. Do not compare these squeeze bands directly with a standalone Bollinger Bands indicator on the same chart.

**Dependency note:** Squeeze Momentum is not a standalone oscillator — it requires both Bollinger Bands and Keltner Channel data to compute its squeeze state. The momentum component itself is derived from a separate linear regression of price deviations. All three inputs (BB, KC, and the regression series) must be available for the indicator to produce a meaningful reading.

## Signal Interpretation

### Squeeze State

- **`squeeze ON`**: the Bollinger Bands are entirely inside the Keltner Channel — volatility is compressed. The line also prints how many bars it has lasted. A long squeeze says volatility is compressed, not how large or in which direction the move will be.
- **`squeeze OFF`**: the Bollinger Bands are outside the Keltner Channel. This is the ordinary state, not proof that a squeeze was just released. The original rule treats only the first bar after a squeeze as the release, and the prompt does not print that bar.
- **`no squeeze`**: neither condition is met.

### Momentum Value (momentum)

The momentum value is derived from a linear regression of `close − avg(avg(highest_high, lowest_low), sma_close)` over 20 bars. The line tags it `[up vs prior bar]` or `[down vs prior bar]`:

- **momentum > 0 and up**: upward momentum is building; **down**: it is fading.
- **momentum < 0 and down**: downward momentum is building; **up**: it is fading.
- **zero-cross**: momentum changed sign. This is the event that injects the guide.
- Measured on daily bars (55 U.S. + 10 Korean symbols pooled, 2018–2026): neither momentum zero-cross showed an edge over matched dates at 1, 5, 10 or 20 bars; not measured on other timeframes.

### Combined Squeeze + Momentum

- `squeeze ON` with a zero-cross: momentum leans that way while volatility is still compressed; there is no breakout yet.
- `squeeze OFF` with a zero-cross: an ordinary momentum turn.

## Recommended Combinations

- **Squeeze Momentum + Supertrend or the computed trend**: say whether momentum agrees with the trend side.
- **Squeeze Momentum + MACD**: they overlap in meaning; not separate proof.

## Caveats

- In choppy, low-volatility markets the squeeze may cycle on and off frequently without a meaningful move.
- The momentum value from linear regression is a smooth, lagging measure. It will not capture sharp short-term reversals.
- The lengths (20) and the multiplier (1.5) are fixed by the engine.
- The guide is injected on a momentum zero-cross, not on the squeeze state, so a long squeeze with no recent cross does not bring it in.

<!-- PROMPT_DIGEST:START -->
### Squeeze Momentum (BB:20, KC:20, mult:1.5)

Compares Bollinger Bands with a Keltner channel, both at multiplier 1.5, so its state cannot be derived from the printed Bollinger (20,2) or Keltner bands. Quote the line.

**Printed labels:** `squeeze ON / duration: N bars`, `squeeze OFF`, `no squeeze`; `[up vs prior bar]` / `[down vs prior bar]` = momentum rising / falling; `bullish zero-cross (N bars ago)` / `bearish zero-cross (N bars ago)`.
- `squeeze ON`: bands inside the Keltner channel: volatility is compressed. A long squeeze says volatility is compressed, not how large or in which direction the move will be.
- `squeeze OFF`: bands outside the Keltner channel. This is the ordinary state, NOT proof that a squeeze was just released. The prompt prints no release bar, so do not write "squeeze just fired".
- `no squeeze`: in between.

**Momentum** (where the close sits against its 20-bar range and average, smoothed):
- >0 & up vs prior bar: upward momentum building; >0 & down: fading.
- <0 & down vs prior bar: downward momentum building; <0 & up: fading.
- zero-cross (why this guide appears, within the last 3 bars): momentum changed sign.
Measured on daily bars (55 U.S. + 10 Korean symbols pooled, 2018–2026): neither momentum zero-cross showed an edge over matched dates at 1, 5, 10 or 20 bars; not measured on other timeframes. Do not call it a buy or sell signal.

**Combined:**
- `squeeze ON` + zero-cross = momentum leans that way while volatility is still compressed; no breakout yet.
- `squeeze OFF` + zero-cross = an ordinary momentum turn.

**Combos:** +Supertrend or `### Trend (computed)`: say whether momentum agrees. +MACD: overlaps in meaning, not separate proof.

**Caveats:** smoothed over 20 bars, so it misses sharp short turns; in quiet markets the squeeze can switch on and off often.
<!-- PROMPT_DIGEST:END -->
