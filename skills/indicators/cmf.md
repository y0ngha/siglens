---
name: CMF Signal Guide
description: CMF(21) 신호 해석 가이드. 자금 흐름 방향, 매수/매도 압력, 브레이크아웃 확인
type: indicator_guide
indicators: ['cmf']
confidence_weight: 0.75
usage_roles: [signal, confirmation, measurement]
computed_card: cmf
gating:
  tier: gated
  signal_kind: event
  triggers: [cmf_bullish_flip, cmf_bearish_flip]
token_cost: 400
digest_hash: "a4f98cef"
digest_text_hash: "61d23f6e"
---

## Overview

CMF (Chaikin Money Flow), developed by Marc Chaikin, measures the accumulation/distribution pressure over a specified period by combining the Close Location Value (CLV) with volume. CLV determines where the close falls within the high-low range: a close near the high yields a positive CLV, near the low yields a negative CLV. This is then multiplied by volume and summed over the period. The standard period is 21 bars. CMF ranges from -1 to +1.

## Signal Interpretation

### Buying and Selling Pressure

- CMF > 0: net buying pressure — over the lookback period, closes have been weighted toward the upper portion of each bar's range with volume support.
- CMF < 0: net selling pressure — closes have been weighted toward the lower portion of each bar's range.
- CMF magnitude matters: CMF of +0.25 indicates stronger buying pressure than +0.05. Values above +0.25 or below -0.25 are a clear lean.

### Zero-Line Crossover

- A cross of zero means the 21-bar balance changed sign: from net selling to net buying pressure, or the reverse. A value still close to zero means the shift is small.

### Breakout Confirmation

- Price above resistance with CMF > 0 and rising: estimated money flow agrees with the move.
- Price above resistance with CMF < 0 or falling: it does not.
- A breakdown below support is read as the mirror.

## Recommended Combinations

- CMF + OBV: two volume totals built differently; say whether they agree in direction.
- CMF + Buy/Sell Volume: the same close-position idea; count them as one reading.

## Caveats

- CMF is highly sensitive to the close's position within the high-low range. A close exactly at the midpoint yields a CLV of zero regardless of volume, making that bar's contribution nil.
- CMF uses a fixed lookback window — old data drops off as new data enters. A sudden change in CMF may simply reflect an extreme bar falling out of the window rather than new information.
- CMF does not account for gap moves. A gap up where the close is near the low of a narrow range produces a negative CLV despite overall bullish price action.
- Only CMF(21) is computed: about one month on daily bars, five months on weekly, under two hours on 5-minute.
- Measured on daily bars (55 U.S. + 10 Korean symbols pooled, 2018–2026): neither CMF flip showed an edge over matched dates at 1, 5, 10 or 20 bars; not measured on other timeframes.
- Only RSI divergence is computed by the engine; a CMF divergence cannot be checked.
- CMF values rarely reach the theoretical extremes of +1 or -1. In practice, values beyond ±0.4 are exceptional.
- Limit-up / limit-down bars: a bar locked at one price all session (high = low) counts as 0 and pulls CMF toward 0. A bar that traded a range before locking gets an extreme CLV that does not reflect two-sided trading.

<!-- PROMPT_DIGEST:START -->
### CMF Signal Guide
- Chaikin Money Flow, range −1 to +1: close position inside each bar × volume, summed over 21 bars. Close near high → positive, near low → negative. Printed with its direction: [rising], [falling] or [flat].
- Only CMF(21) is printed: about one month on daily bars, five months on weekly, under two hours on 5-minute.

Level:
- CMF > 0: closes leaned to the upper part of the bars with volume (net buying pressure, estimated). CMF < 0: the mirror.
- Beyond ±0.25 = clear lean; near 0 = no lean.

Zero-line cross (`cmf_bullish_flip` / `cmf_bearish_flip`, within the last 3 bars): the 21-bar balance changed sign. If the printed value is still close to 0, say the shift is small.

Measured on daily bars (55 U.S. + 10 Korean symbols pooled, 2018–2026): neither CMF flip showed an edge over matched dates at 1, 5, 10 or 20 bars; not measured on other timeframes. Do not call a flip a buy or sell signal.

Breakout: close above resistance + CMF>0 and [rising] = estimated money flow agrees with the move; + CMF<0 or [falling] = it does not. Breakdown: the mirror.

Combinations:
- + OBV: another volume total built differently; say whether the two agree in direction.
- + Buy/Sell Volume: same close-position idea; count as one reading.

Caveats: a midpoint close contributes nothing; a sudden change can be an old bar dropping out of the window; gaps are ignored (a gap-up bar closing near its low counts negative); a bar locked at one price all session (high = low) counts as 0 and pulls CMF toward 0. Only RSI divergence is computed (`### Divergences`); do not claim one for CMF.
<!-- PROMPT_DIGEST:END -->
