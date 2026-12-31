---
name: Indicator Core Reference
description: 계산되는 모든 지표의 1줄 임계 요약. 상시 주입되는 압축 코어(개별 풀 가이드는 해당 지표가 notable일 때만 게이팅)
type: indicator_guide
indicators: []
confidence_weight: 1.0
gating:
  tier: always_on
token_cost: 1169
digest_hash: "71ac5328"
digest_text_hash: "b9e6cff0"
---

## Indicator Core (compressed)

Always-on one-line reference for the core indicators; supplementary indicators
(MACD-V, Connors RSI, Force Index, Elder-Ray/Impulse, Chandelier, Hurst,
Variance Ratio, R², Yang-Zhang, EWMA) get their own guide only when notable.
Interpret only the values present in this prompt's indicator section.

### Reading Printed Values

- **Printed values:** only the latest value (sometimes followed by its recent direction in brackets: [rising], [falling] or [flat]) of each indicator is printed. A direction, zone, candle name or other note in brackets after a value is information to use: say what it means in plain words (for a direction: the indicator is rising, falling or flat; a candle or zone is still named or described), but never write the brackets and never call it a label, marker or tag. Claim a cross, flip or divergence only when it appears in the signal lists of `### Indicator Agreement`, in a computed line, or under `### Divergences` (RSI only). Listed crosses and flips happened within the last 3 bars; `Newly lit on this bar` = on the last bar (for a divergence, confirmed on the last bar; its pivot is 2 bars earlier). Periods are bars, not days.
- **Volume size:** "high volume" means the `- Volume:` line of ## Indicator State (last finished bar vs its 20-bar average). Never call the volume of a bar in progress high or low.

### Momentum / Oscillators

- **RSI(14):** ≥70 overbought / ≤30 oversold; 50 line = momentum bias; can stay extreme in strong trends.
- **Stochastic(%K/%D):** ≥80 overbought / ≤20 oversold; %K above/below %D = short momentum side.
- **StochRSI:** 0–1 scale; ≥0.8 overbought / ≤0.2 oversold (more sensitive than RSI).
- **Williams %R:** ≥-20 overbought / ≤-80 oversold (inverted scale).
- **CCI:** >+100 well above its 20-bar mean / <-100 well below.
- **MFI(14):** volume-weighted RSI; >80 overbought / <20 oversold.

### Trend

- **MA / EMA stack:** ordering (short>mid>long = up, reversed = down); price vs MA = side.
- **MACD:** above/below signal = momentum side; histogram direction = momentum gaining or fading; zero line = trend bias.
- **ADX:** ≥25 trending / <20 ranging (strength only, not direction); pair with DMI for direction.
- **DMI(+DI/-DI):** +DI>-DI = bullish, reversed = bearish; weight by ADX.
- **Supertrend:** ATR line; flips on a close through it; acts as dynamic support/resistance.
- **Parabolic SAR:** dot side = trend side; flips when a bar's high or low trades through it.
- **Ichimoku(9,26,52):** price vs today's cloud (above bullish / below bearish / inside neutral), Tenkan vs Kijun side; the future cloud is not printed.

### Volatility / Bands

- **Bollinger(20,2):** %B near 1/0 = band extreme; in a trend price can walk the band.
- **Keltner(20,2×ATR):** ATR envelope; close beyond band = strong push; its width relative to Bollinger changes with volatility.
- **Donchian(20):** highest high / lowest low including the current bar, so the close never sits beyond a band; mid = range center.
- **ATR:** normal bar width; [rising] = expanding range.
- **Squeeze Momentum:** `squeeze ON` = compression, `squeeze OFF` = the ordinary state; the only source for calling a squeeze besides a listed `bollinger_squeeze_*` signal.

### Volume

- **OBV:** cumulative volume flow; its direction agrees or disagrees with the recent price direction.
- **CMF:** -1..+1 money flow; >0 net buying / <0 net selling pressure (estimated).
- **VWAP:** session volume-weighted average (intraday bars only); price vs VWAP = above or below the session average.
- **AVWAP (swing high) / (swing low):** in ## Market Reference; the volume-weighted average price since that swing; a reference level only.
- **Buy/Sell Volume:** estimated buy share; ≥65% buyers dominant / ≤35% sellers dominant.
- **Volume Profile:** POC = busiest price of its window, VAH/VAL = edges of the 70% area; reference levels, no strength claim.

### Regime alignment (cross-indicator)

- **Determine the trend regime FIRST** (ADX strength + DMI direction + MA structure). ADX measures trend *strength only, never direction* — direction comes from +DI/-DI dominance and price vs the MA stack.
- **In a strong trend (ADX ≥ 25), oscillator overbought/oversold readings are NOT standalone reversal signals.** RSI/Stochastic can stay extreme for many bars, and counter-trend divergences often fail.
- **Default read in a strong trend is continuation.** Counter-trend (mean-reversion / bounce) calls need explicit confirmation (a confirmed reversal pattern, or a listed divergence + structure break) and reduced confidence. The computed short-term sell-off check is the exception: follow its own rule.
- **In thin / low-volume conditions, volume-dependent indicators (OBV etc.) are less reliable** — discount their weight.

<!-- PROMPT_DIGEST:START -->
Indicator Core — one-line reference for the core indicators; supplementary indicators (MACD-V, Connors RSI, Force Index, Elder-Ray/Impulse, Chandelier, Hurst, Variance Ratio, R², Yang-Zhang, EWMA) get their own guide only when notable. Interpret ONLY the values present in this prompt's indicator section.
**Printed values:** only the latest value (sometimes followed by its recent direction in brackets: [rising], [falling] or [flat]) of each indicator is printed. A direction, zone, candle name or other note in brackets after a value is information to use: say what it means in plain words (for a direction: the indicator is rising, falling or flat; a candle or zone is still named or described), but never write the brackets and never call it a label, marker or tag. Claim a cross, flip or divergence only when it appears in the signal lists of `### Indicator Agreement`, in a computed line, or under `### Divergences` (RSI only). Listed crosses and flips happened within the last 3 bars; `Newly lit on this bar` = on the last bar (for a divergence, confirmed on the last bar; its pivot is 2 bars earlier). Periods are bars, not days.
**Volume size:** "high volume" means the `- Volume:` line of ## Indicator State (last finished bar vs its 20-bar average). Never call the volume of a bar in progress high or low.
Momentum/Oscillators:
- **RSI(14):** ≥70 overbought / ≤30 oversold; 50 line = momentum bias; can stay extreme in strong trends.
- **Stochastic(%K/%D):** ≥80 overbought / ≤20 oversold; %K above/below %D = short momentum side.
- **StochRSI:** 0–1 scale; ≥0.8 overbought / ≤0.2 oversold (more sensitive than RSI).
- **Williams %R:** ≥-20 overbought / ≤-80 oversold (inverted scale).
- **CCI:** >+100 well above its 20-bar mean / <-100 well below.
- **MFI(14):** volume-weighted RSI; >80 overbought / <20 oversold.
Trend:
- **MA / EMA stack:** ordering (short>mid>long = up, reversed = down); price vs MA = side.
- **MACD:** above/below signal = momentum side; histogram direction = momentum gaining or fading; zero line = trend bias.
- **ADX:** ≥25 trending / <20 ranging (strength only, not direction); pair with DMI for direction.
- **DMI(+DI/-DI):** +DI>-DI = bullish, reversed = bearish; weight by ADX.
- **Supertrend:** ATR line; flips on a close through it; acts as dynamic support/resistance.
- **Parabolic SAR:** dot side = trend side; flips when a bar's high or low trades through it.
- **Ichimoku(9,26,52):** price vs today's cloud (above bullish / below bearish / inside neutral), Tenkan vs Kijun side; the future cloud is not printed.
Volatility/Bands:
- **Bollinger(20,2):** %B near 1/0 = band extreme; in a trend price can walk the band.
- **Keltner(20,2×ATR):** ATR envelope; close beyond band = strong push; its width relative to Bollinger changes with volatility.
- **Donchian(20):** highest high / lowest low including the current bar, so the close never sits beyond a band; mid = range center.
- **ATR:** normal bar width; [rising] = expanding range.
- **Squeeze Momentum:** `squeeze ON` = compression, `squeeze OFF` = the ordinary state; the only source for calling a squeeze besides a listed `bollinger_squeeze_*` signal.
Volume:
- **OBV:** cumulative volume flow; its direction agrees or disagrees with the recent price direction.
- **CMF:** -1..+1 money flow; >0 net buying / <0 net selling pressure (estimated).
- **VWAP:** session volume-weighted average (intraday bars only); price vs VWAP = above or below the session average.
- **AVWAP (swing high) / (swing low):** in ## Market Reference; the volume-weighted average price since that swing; a reference level only.
- **Buy/Sell Volume:** estimated buy share; ≥65% buyers dominant / ≤35% sellers dominant.
- **Volume Profile:** POC = busiest price of its window, VAH/VAL = edges of the 70% area; reference levels, no strength claim.
Regime alignment (cross-indicator):
- Determine the trend regime FIRST (ADX strength + DMI direction + MA structure). ADX measures trend strength only, never direction — direction comes from +DI/-DI dominance and price vs the MA stack.
- In a strong trend (ADX ≥ 25), oscillator overbought/oversold readings are NOT standalone reversal signals. RSI/Stochastic can stay extreme for many bars, and counter-trend divergences often fail.
- Default read in a strong trend is continuation. Counter-trend (mean-reversion / bounce) calls need explicit confirmation (a confirmed reversal pattern, or a listed divergence + structure break) and reduced confidence. The computed short-term sell-off check is the exception: follow its own rule.
- In thin / low-volume conditions, volume-dependent indicators (OBV etc.) are less reliable — discount their weight.
<!-- PROMPT_DIGEST:END -->
