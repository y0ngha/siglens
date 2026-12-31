---
name: MACD-V Signal Guide
description: MACD-V(변동성 정규화 모멘텀) 신호 해석 가이드. ±150 극단 구간, 추세 필터와 함께 읽기
type: indicator_guide
indicators: ['macdV']
confidence_weight: 0.4
usage_roles: [confirmation]
computed_card: macd_v
gating:
  tier: gated
  signal_kind: state
  state:
    feature: macdV
    predicate: level
token_cost: 325
digest_hash: "65b403ea"
digest_text_hash: "4d63a676"
---

## Overview

MACD-V (Volatility-Normalised Momentum) was introduced by Alex Spiroglou in "MACD-V: Volatility Normalised Momentum" (SSRN 4099617, 2022).

- **Formula**: `MACD-V = [(EMA(close,12) − EMA(close,26)) / ATR(26)] × 100`. The source also uses a 9-period signal line; the product does not compute it.
- **Principle**: it measures momentum *in excess of average volatility*, expressed as a percentage. Dividing by ATR makes the reading comparable both across time and across markets.

## Signal Interpretation

### ±150 Zone

- |MACD-V| ≥ 150 is the extreme zone, and the **state gate fires here**. When the model reads the guide the value is still beyond ±150, so a cross back out (the "reset" or "rollover") has not happened yet.
- ±50 marks the weak/strong momentum transition; the 0-line is where the short EMA equals the long one.

### Trend-Filtered Asymmetry

- In an uptrend −150 is a deep pullback reading; in a downtrend it goes with the trend. The source filters with a 200-EMA; the product does not compute one, so price vs MA(200) is used instead.

## Measured Reliability (신뢰도 가중치)

Confidence weight **0.4** — advisory only. No standalone forward edge was measured. Use MACD-V as momentum context under a trend filter, never as a trigger.

## Recommended Combinations

- **MACD-V + the regime line**: in a named trending regime an extreme on the trend side is strength; in a mean-reverting one it is closer to a stretch.
- **MACD-V + MACD**: the same momentum on another scale, not separate proof.

## Caveats

- The ±150 band is a convention, not a hard law.
- Very low ATR(26) inflates the reading.

<!-- PROMPT_DIGEST:START -->
### MACD-V (Volatility-Normalised Momentum): CONTEXT ONLY, not a standalone trigger

MACD-V = [(EMA(close,12) − EMA(close,26)) / ATR(26)] × 100: momentum measured in units of average volatility, so it compares across symbols and across time. Only the latest value and its direction ([rising], [falling] or [flat]) are printed; there is no signal line.

±150 zone (why this guide appears):
- ≥ +150 [overbought rollover zone] = momentum unusually strong for this volatility. ≤ −150 [oversold reset zone] = unusually weak.
- At injection the value is still beyond ±150: the reset/rollover cross has NOT happened yet. Say "in the zone", not "reset".
- The direction tells whether momentum is still building or easing inside the zone.

Trend filter: price vs MA(200) (the 200-EMA of the source is not printed). In an uptrend ≤ −150 is a deep pullback reading; in a downtrend it goes with the trend (≥ +150 mirrors this).

Reliability: advisory only; no standalone forward edge was measured.

Combinations:
- + `- Regime:` line: when it names trending, an extreme on the trend side is strength; when mean-reverting, it is closer to a stretch. With no clear regime, only describe the value.
- + MACD: the same momentum on another scale, so not separate proof.

Caveats: very low ATR inflates the reading.
<!-- PROMPT_DIGEST:END -->

