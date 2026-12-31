---
name: Ichimoku Cloud Signal Guide
description: 일목균형표(9,26,52) 신호 해석 가이드. 구름 위치, 구름 돌파, 전환선과 기준선 순서, 후행스팬 확인
type: indicator_guide
indicators: ['ichimoku']
confidence_weight: 0.75
usage_roles: [signal, confirmation, regime]
computed_card: ichimoku
gating:
  tier: gated
  signal_kind: event
  triggers: [ichimoku_cloud_breakout, ichimoku_cloud_breakdown]
token_cost: 495
digest_hash: "da72ee32"
digest_text_hash: "9046e99b"
---

## Overview

The Ichimoku Cloud (Ichimoku Kinko Hyo — "equilibrium at a glance") is a multi-component trend system that simultaneously displays support/resistance, trend direction, momentum, and future equilibrium zones. The five components are: Tenkan-sen (conversion line, period 9), Kijun-sen (base line, period 26), Senkou Span A (leading span, projected 26 bars ahead), Senkou Span B (leading span, period 52, projected 26 bars ahead), and Chikou Span (lagging span, current close shifted 26 bars back). The cloud (Kumo) is formed between Senkou Span A and B.

## Signal Interpretation

### Price Position Relative to the Cloud

- Price above the cloud: the market is in a bullish trend — buyers are in structural control.
- Price below the cloud: the market is in a bearish trend — sellers are in structural control.
- Price inside the cloud: the market is in a neutral or transitional phase — conflicting forces are at work. Avoid high-conviction directional positions until the price resolves outside the cloud.
- The cloud's thickness is the distance between the two spans; compare it with ATR before calling it thick or thin.

### Tenkan-sen and Kijun-sen (TK)

- Tenkan above Kijun is bullish and below is bearish. The position of price sets the strength: with the cloud it is stronger, against it weak, inside it unclear. A counter-trend cross is weaker, not reversed.
- The prompt prints only the current order, not whether a cross just happened.

### Kumo Breakout

- A close above the cloud from inside or below: the structure turned to the bullish side. A close below the cloud: to the bearish side.
- The cloud edge becomes the level whose loss would undo the break.
- Measured on daily bars (55 U.S. + 10 Korean symbols pooled, 2018–2026): neither cloud break showed an edge over matched dates at 1, 5, 10 or 20 bars; not measured on other timeframes.

### Chikou Span Confirmation

- Chikou Span (current close plotted 26 bars ago) above the price candles from 26 bars ago: bullish trend confirmation — the current period's momentum exceeds the historical period's price level.
- Chikou Span below the price candles from 26 bars ago: bearish confirmation.
- Use the Chikou Span as a final confirmation layer: when TK cross, price above cloud, and Chikou above past price all align simultaneously, this is the fullest bullish Ichimoku alignment.

### Cloud Shape

- Senkou Span A above Senkou Span B: a bullish cloud; the reverse: a bearish cloud.
- The printed spans are the cloud at the current bar, computed from prices 26 bars ago. The cloud projected 26 bars ahead, and any twist in it, is not in the prompt.

## Three-Signal Alignment

The fullest Ichimoku reading is when all three layers agree:
1. Price above the cloud (structural bullish position)
2. Tenkan-sen above Kijun-sen (short-term bullish momentum)
3. Chikou Span above past price (historical confirmation)

When all three align, all three layers read the same trend direction.

## Key Combinations

- Ichimoku + ADX: When ADX > 25 and price is above the Ichimoku cloud, the trend has both Ichimoku structural support and ADX strength confirmation.
- Ichimoku + Volume Profile: When the Kijun-sen or cloud boundary aligns with the Volume Profile POC, the two sit at about the same price; mention it as an observation.
- Ichimoku + MA(200): When price is above both the Ichimoku cloud and MA(200), there is long-period agreement on this timeframe.

## Caveats

- In choppy or sideways markets, price repeatedly enters and exits the cloud, generating many conflicting signals.
- The 9/26/52 periods are fixed by the engine and count bars of the chart. The system was published by the journalist Goichi Hosoda in 1969.
- Cloud analysis requires patience — meaningful signals emerge over longer time periods. Short-term interpretations of Ichimoku components are prone to noise.
- Chikou Span interpretation requires careful chart reading because it is plotted in a shifted position; automated analysis should reference the actual close vs. the price 26 bars ago.

<!-- PROMPT_DIGEST:START -->
### Ichimoku Cloud (9, 26, 52): multi-component trend system

Printed: Tenkan (9), Kijun (26), SpanA, SpanB, and Chikou as "close vs the close 26 bars ago". The `- Ichimoku:` state line gives price vs cloud and Tenkan vs Kijun.
- SpanA/SpanB printed here are today's cloud, not the cloud 26 bars ahead. A above B = bullish cloud now. The future cloud and any twist are not provided; do not mention them.

Price vs cloud:
- Above = bullish structure; below = bearish structure; inside = neutral or in transition.
- Thickness = distance between SpanA and SpanB; compare it with ATR(14) before calling it thick or thin.

Cloud break (`ichimoku_cloud_breakout` / `ichimoku_cloud_breakdown`, why this guide appears): the close crossed out of the cloud's upper / lower edge on the last bar. The structure changed side; the cloud edge is now the level whose loss would undo it. While the last bar is in progress this is not final.
Measured on daily bars (55 U.S. + 10 Korean symbols pooled, 2018–2026): neither cloud break showed an edge over matched dates at 1, 5, 10 or 20 bars; not measured on other timeframes. Do not call it a major or most reliable signal.

Tenkan vs Kijun: Tenkan above Kijun is bullish and below is bearish; position sets the strength: with the cloud = stronger, against it = weak, inside = unclear. Only the current order is printed; do not say they just crossed.

Chikou: `above` = the close is higher than 26 bars ago (supports a bullish reading); `below` = the reverse.

Alignment: price above cloud + Tenkan above Kijun + Chikou above = all three layers read up; all reversed = all read down. Say how many agree.

Combinations: ADX ≥ 25 with price outside the cloud = structure plus trend strength. Price above both the cloud and MA(200) = long-period agreement on this timeframe. Kijun or a cloud edge near a printed POC = the same price area (an observation).

Caveats: in ranges price moves in and out of the cloud often. Periods are bars of this chart.
<!-- PROMPT_DIGEST:END -->

