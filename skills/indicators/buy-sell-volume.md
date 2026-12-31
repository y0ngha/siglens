---
name: Buy/Sell Volume Signal Guide
description: Buy/Sell Volume 신호 해석 가이드. 캔들 내 매수/매도 압력 분해, 추세 확인, 거래량 품질 평가
type: indicator_guide
indicators: ['buySellVolume']
confidence_weight: 0.75
usage_roles: [confirmation, measurement]
computed_card: buy_sell_volume
gating:
  tier: gated
  signal_kind: state
  state:
    feature: buySellVolume
    predicate: ratio
token_cost: 329
digest_hash: "1bfc6060"
digest_text_hash: "5ee47ecf"
---

## Overview

Buy/Sell Volume decomposes each bar's total volume into a buy component and a sell component based on where the close falls within the high-low range. The formula mirrors the TradingView "BS" indicator:

- buyVolume = volume × (close − low) / (high − low)
- sellVolume = volume × (high − close) / (high − low)
- When high equals low (doji with no range), both values are zero.

A close near the high implies buyers dominated the bar; a close near the low implies sellers dominated. This distributes volume proportionally rather than assigning it binary up/down labels, providing a continuous measure of intrabar buying and selling pressure.

## Signal Interpretation

### Current Bar Pressure

- buyVolume >> sellVolume: the close sits near the high; estimated buying dominated the bar.
- sellVolume >> buyVolume: the close sits near the low; estimated selling dominated the bar.
- buyVolume ≈ sellVolume: balanced intrabar pressure — indecision; neither side has clear control. Watch subsequent bars for resolution.

### Buy Ratio as a Summary Metric

- Buy ratio ≥ 65%: buyers are dominant on that bar.
- Buy ratio ≤ 35%: sellers are dominant on that bar.
- In between: inconclusive. These are the engine's gate thresholds.

### Current Bar vs Cumulative

- The prompt prints the current bar and one cumulative total over the recent bars. Current above cumulative means buying pressure stronger than the recent average, and vice versa.
- Past ratios are not printed one by one, so a rising, persistent or diverging ratio cannot be claimed.

### Breakouts

- Price above resistance with a buyer-dominant bar: the bar closed near its high.
- Price above resistance with a seller-dominant bar: the bar closed near its low, so the breakout was given back inside the bar.

## Recommended Combinations

- Buy/Sell Volume + CMF: both are built from the close position inside the bar, so they overlap; count them as one reading.
- Buy/Sell Volume + Candlestick patterns: the ratio repeats what the body and shadows show; it is not separate confirmation.
- Buy/Sell Volume + relative volume: whether volume is high comes from the `Volume` line of the indicator state, not from the ratio.

## Caveats

- The indicator is entirely range-based: a narrow-range bar (e.g. doji) produces very small absolute buyVolume and sellVolume even if volume is high. Interpret in conjunction with total volume size.
- Gaps are not reflected. If price gaps up and the entire bar is near its low, the sell ratio will be high even in a strongly bullish gap scenario.
- On very low-volume bars, the absolute split is small and statistically less meaningful. Weight signals from high-volume bars more heavily.
- The formula treats the close position within the range as a linear proxy for buyer/seller control. This is an **approximation** — actual intrabar order flow (who initiated each trade) is not captured. True tick-by-tick buy/sell classification requires tape reading, not OHLC decomposition.
- The buy/sell decomposition via close position is a heuristic. Treat it as a directional-bias proxy, not as a measurement of true aggressive buying/selling volume.

<!-- PROMPT_DIGEST:START -->
### Buy/Sell Volume Signal Guide
- An ESTIMATE from each bar's close position: buy = volume×(close−low)/(high−low); sell = volume×(high−close)/(high−low); both 0 when high = low (ratio prints N/A). Not real order flow.
- Printed under `## Volume Analysis (Buy/Sell)`: the current bar and one `Last N-bar cumulative` total.

Buy ratio: ≥65% buyers dominant; ≤35% sellers dominant; between = inconclusive.

Current vs cumulative: compare the current-bar ratio with the `Last N-bar cumulative` share: current above cumulative = buying pressure stronger than the recent average, and vice versa. Do not claim a ratio trend or divergence.

Breakout: a close above resistance with a buyer-dominant bar = the bar closed near its high; with a seller-dominant bar = it closed near its low, so the breakout was given back inside the bar.

Combinations:
- + CMF: both use the close position inside the bar, so they overlap; count them as one reading.
- + Candlesticks: the ratio repeats what the candle body and shadows show; it is not separate confirmation.
- Size: whether volume is high comes from the `- Volume:` line of ## Indicator State, not from this ratio.

Caveats: gaps are not reflected (a gap-up bar that closes near its low shows a high sell ratio); on a bar in progress the split is partial and can still flip.
<!-- PROMPT_DIGEST:END -->
