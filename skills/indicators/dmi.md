---
name: DMI Signal Guide
description: DMI 신호 해석 가이드. +DI/-DI 방향성 압력, 크로스오버 신호, 추세 우위 판단
type: indicator_guide
indicators: ['dmi']
confidence_weight: 0.75
usage_roles: [signal, confirmation, regime]
computed_card: dmi
gating:
  tier: gated
  signal_kind: event
  triggers: [dmi_bullish_cross, dmi_bearish_cross]
token_cost: 333
digest_hash: "0ca19152"
digest_text_hash: "4039caf8"
---

## Overview

DMI (Directional Movement Index) measures the directional pressure of price movement using two components: +DI (positive directional indicator) and -DI (negative directional indicator). Together with ADX (trend strength), DMI provides a complete picture of trend direction and momentum. The standard period is 14 bars.

## Signal Interpretation

### +DI vs. -DI Comparison

- +DI > -DI: buying pressure dominates — the market is in an upward trend bias. The larger the gap, the more decisive the bullish pressure.
- -DI > +DI: selling pressure dominates — the market is in a downward trend bias.
- When the gap between +DI and -DI is narrow (within 3–5 points), the market is balanced and the directional signal is weak.

### DI Crossover

- +DI crossing above -DI: upward pressure takes the lead. -DI crossing above +DI: downward pressure takes the lead.
- The engine lists `dmi_bullish_cross` / `dmi_bearish_cross` only when ADX was at least 20 at the cross, within the last 3 bars.
- Measured on daily bars (55 U.S. + 10 Korean symbols pooled, 2018–2026): neither DMI cross showed an edge over matched dates at 1, 5, 10 or 20 bars; not measured on other timeframes.

### Combined DMI + ADX Interpretation

- +DI > -DI and ADX at or above 25: a strong uptrend.
- -DI > +DI and ADX at or above 25: a strong downtrend (bearish).
- ADX < 20: no meaningful trend in place.
- The prompt prints only the latest ADX, so the model does not say it is rising, falling or peaking.

## Key Combinations

- DMI + ADX: DMI alone provides direction, ADX shows whether that direction has strength.
- DMI + MACD: a MACD crossover toward the leading DI means momentum and pressure agree.
- DMI + EMA(60): +DI leading with price above EMA(60) means pressure and the medium-term average agree.

## Caveats

- DMI crossovers are lagging by nature; they confirm trend changes after they begin, not before.
- In choppy or range-bound markets, DI lines cross frequently and produce unreliable signals.
- ADX does not indicate direction — always read +DI/-DI alongside ADX to determine which direction the trend is running.
- A high ADX (> 40) signals an extremely strong trend but also potential exhaustion.

<!-- PROMPT_DIGEST:START -->
### DMI Signal Guide
+DI/-DI directional pressure, 14 bars; read with ADX for strength. Printed on the `- DMI:` lines as latest values only.

+DI vs -DI:
- +DI > -DI: upward pressure leads; -DI > +DI: downward pressure leads. A wider gap = more one-sided.
- Gap within 3–5 points: balanced, weak direction.

DI cross (`dmi_bullish_cross` / `dmi_bearish_cross`, within the last 3 bars): the leading side changed. A listed dmi cross already had ADX ≥ 20 when it crossed. A cross that is not listed must not be claimed.
Measured on daily bars (55 U.S. + 10 Korean symbols pooled, 2018–2026): neither DMI cross showed an edge over matched dates at 1, 5, 10 or 20 bars; not measured on other timeframes. Describe the change of side; do not call it an entry.

Combined with ADX:
- +DI above -DI & ADX at or above 25 = strong uptrend. -DI above +DI & ADX at or above 25 = strong downtrend (bearish).
- ADX 20–25 = the trend is not established yet. ADX<20 = ranging.
- ADX is printed without history: do not say it is rising, falling or peaking.

Combinations:
- + EMA(60): +DI leading with price above EMA(60) = pressure and medium-term average agree; the mirror is bearish.
- + MACD: a MACD cross toward the leading DI = momentum and pressure agree.

Caveats: crosses lag and come often in ranges; at ADX>40 the move is already extended.
<!-- PROMPT_DIGEST:END -->
