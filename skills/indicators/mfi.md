---
name: MFI Signal Guide
description: MFI(14) 신호 해석 가이드. 거래량 가중 과매수/과매도, 극단 구간 이탈, 50선 해석
type: indicator_guide
indicators: ['mfi']
confidence_weight: 0.75
usage_roles: [signal, confirmation, measurement]
computed_card: mfi
gating:
  tier: gated
  signal_kind: event
  triggers: [mfi_oversold_bounce, mfi_overbought_reversal]
token_cost: 370
digest_hash: "e2fec921"
digest_text_hash: "8ceb8468"
---

## Overview

MFI (Money Flow Index) is a volume-weighted momentum oscillator that combines both price and volume data to measure buying and selling pressure. Often called the "Volume-Weighted RSI," MFI uses Typical Price × Volume as its input rather than price alone. The standard period is 14 bars, and MFI ranges from 0 to 100.

## Signal Interpretation

### Overbought / Oversold Thresholds

- MFI > 80: overbought. MFI < 20: oversold. In a strong trend MFI can stay in either zone.
- The guide is injected on the **exit** from a zone: `mfi_oversold_bounce` (back up through 20) or `mfi_overbought_reversal` (back down through 80), within the last 3 bars. While MFI is still beyond 80/20, only the one-line core reference covers it.
- Measured on daily bars (55 U.S. + 10 Korean symbols pooled, 2018–2026): neither MFI exit showed an edge over matched dates at 1, 5, 10 or 20 bars; not measured on other timeframes.

### The 50 Line

- MFI above 50: more volume traded on up bars than on down bars over the window. Below 50: the reverse. It does not identify who traded.

## Recommended Combinations

- MFI + trend: an exit from oversold inside an uptrend is a pullback easing; inside a downtrend it is a pause until structure turns.
- MFI + OBV / CMF: other volume totals; say whether they agree in direction.

## Caveats

- MFI uses Typical Price, which weights high, low, and close equally. Extreme intrabar volatility (long shadows) can distort the Typical Price calculation.
- Like RSI, MFI in a strong trend can remain at extreme levels for extended periods.
- MFI requires reliable volume data. For instruments with fragmented volume (e.g., forex, some ETFs with multiple venues), MFI signals may be less reliable.
- A few high-volume bars can dominate the 14-bar sum, more so on short bars.
- MFI swings wider than RSI: it is a plain 14-bar sum without Wilder smoothing, which is why its lines are 80/20 rather than 70/30. The two numbers are not compared directly.
- Only RSI divergence is computed by the engine; an MFI divergence or failure swing cannot be checked.

<!-- PROMPT_DIGEST:START -->
### MFI (Money Flow Index, 14): volume-weighted momentum oscillator, 0–100

RSI-like ratio built from typical price × volume over 14 bars. Printed with its direction: [rising], [falling] or [flat].

Why this guide appears (within the last 3 bars):
- `mfi_oversold_bounce`: MFI crossed back UP through 20.
- `mfi_overbought_reversal`: MFI crossed back DOWN through 80.
The extreme is already over: describe leaving the zone, not being in it, unless the printed value is back beyond the line.
Measured on daily bars (55 U.S. + 10 Korean symbols pooled, 2018–2026): neither MFI exit showed an edge over matched dates at 1, 5, 10 or 20 bars; not measured on other timeframes. Do not call it a buy or sell signal.

Levels: >80 overbought, <20 oversold; in a strong trend it can stay there.
50 line: above 50 = more volume traded on up bars than on down bars; it does not identify who traded. Below 50 = the reverse.

MFI swings wider than RSI (plain 14-bar sum, no Wilder smoothing), which is why its lines are 80/20 rather than 70/30. Do not compare the two numbers directly.

Combinations:
- + trend: an exit from oversold inside an uptrend = a pullback easing; inside a downtrend = a pause until structure turns.
- + OBV / CMF: other volume totals; say whether they agree in direction.

Caveats: long shadows distort the typical price; a few high-volume bars can dominate the sum, more so on short bars. Only RSI divergence is computed (`### Divergences`); do not claim one for MFI.
<!-- PROMPT_DIGEST:END -->

