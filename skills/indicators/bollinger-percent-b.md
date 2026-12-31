---
name: Bollinger %B & BandWidth Signal Guide
description: 볼린저 %B와 BandWidth 신호 해석 가이드. 밴드 극단에서 되돌아온 이벤트, 스퀴즈 판정 기준, "밴드에 닿은 것만으로는 신호가 아니다"라는 원칙
type: indicator_guide
indicators: ['bollingerDerived']
confidence_weight: 0.55
usage_roles: [signal, confirmation, measurement]
computed_card: bollinger_percent_b
gating:
  tier: gated
  signal_kind: event
  triggers: [bollinger_percentb_oversold, bollinger_percentb_overbought]
token_cost: 462
digest_hash: "3075f175"
digest_text_hash: "458509a2"
---

## Overview

%B and BandWidth are John Bollinger's two derived indicators from his Bollinger Bands (Bollinger on Bollinger Bands, McGraw-Hill, 2001). They distill band position and band width into normalized series.

- **%B** = `(Close − Lower) / (Upper − Lower)` on standard 20/2 bands. 0 = price at the lower band, 1 = at the upper band, > 1 = above the upper band, < 0 = below the lower band. %B answers "where is price within the bands."
- **BandWidth** = `((Upper − Lower) / Middle) × 100`. A pure volatility gauge with no directional content; it underlies "the Squeeze" — when BandWidth contracts to a local minimum, volatility is compressed (direction unknown).

This guide is **event-gated**: it is injected on the bar where %B crosses back through an extreme bound.

## Signal Interpretation

### %B Mean-Reversion Crosses (the event signal)

- **`bollinger_percentb_overbought`** — %B crosses *down* through ~0.95: price has come back from the upper-band extreme.
- **`bollinger_percentb_oversold`** — %B crosses *up* through ~0.05: price has come back from the lower-band extreme.
- Sustained %B > 0.80 or < 0.20 *without* a cross back fits a band walk (trend behavior).

### BandWidth / Squeeze

- A squeeze is a BandWidth low against its own history. The prompt prints one BandWidth value, so contraction, expansion and squeeze cannot be read from it.
- A squeeze is called only when the `Squeeze Momentum` line says `squeeze ON` or a `bollinger_squeeze_*` signal is listed. It gives no direction.

## Measured Reliability (신뢰도 가중치)

On daily bars (65 US and Korean symbols pooled, 2018–2026) neither %B cross beat matched placebo dates at 1, 5, 10 or 20 bars, on the bearish or the bullish side (siglens-core `MEASURED_SIGNAL_BASE_RATES`). An earlier, much smaller study had suggested an edge on the overbought side; the larger one does not support it. A cross describes where price sits; it is not an edge. Other timeframes were not measured.

## Recommended Combinations

- **%B + trend**: against the computed trend a cross is a pause until price structure says otherwise; in a range it is a move back toward the middle band.
- **%B + volume or a reversal candle**: name them when they are printed. Stacking %B with RSI, CCI or other oscillators largely re-measures the same stretch and inflates confidence.

## Caveats

- **Bollinger's own Rule 6**: touching a band is not a signal. A %B extreme is context, never a standalone trigger. When the %B line prints a band note (`price near or below the lower band`, `price near or above the upper band`), describe it in those terms, not as a touch.
- BandWidth describes width, not direction.
- Only RSI divergence is computed by the engine; %B divergences (W-bottoms, M-tops) cannot be checked from the printed values.

<!-- PROMPT_DIGEST:START -->
### Bollinger %B & BandWidth Signal Guide
- %B = (Close−Lower)/(Upper−Lower) on 20/2 bands: 0 = at lower band, 1 = at upper, >1 = above upper, <0 = below lower. "Where is price within the bands."
- BandWidth = ((Upper−Lower)/Middle)×100: band width only, no direction.

%B crosses (the event that brought this guide in):
- `bollinger_percentb_overbought`: %B crossed DOWN through 0.95 on the last bar: price came back from the upper-band extreme.
- `bollinger_percentb_oversold`: %B crossed UP through 0.05 on the last bar: price came back from the lower-band extreme.
- %B staying >0.80 or <0.20 without a cross back fits a band walk (trend behavior).

BandWidth: one value is printed, with no history, so it cannot show a squeeze, contraction or expansion. Call a squeeze only when the `Squeeze Momentum` line says `squeeze ON` or a `bollinger_squeeze_*` signal is listed; it gives no direction by itself.

Measured reliability: on daily bars (65 US and Korean symbols pooled, 2018–2026) neither %B cross beat matched placebo dates at 1, 5, 10 or 20 bars, on the bearish or the bullish side. Treat a cross as a description of where price sits, not as an edge. Not measured on other timeframes.

Combinations:
- + regime: against a printed `### Trend (computed)` direction, a cross is a pause until price structure says otherwise; in a range it is a move back toward the middle band.
- + volume or a reversal candle: name them when printed. RSI, CCI and other oscillators largely re-measure the same stretch, so do not present them as extra proof.

Caveats: Bollinger's Rule 6: touching a band is not a signal. When the %B line prints a band note (`price near or below the lower band`, `price near or above the upper band`), describe it in those terms, not as a touch. Only RSI divergence is computed (`### Divergences`); do not claim one for %B.
<!-- PROMPT_DIGEST:END -->
