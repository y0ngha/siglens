---
name: EMA Signal Guide
description: EMA 신호 해석 가이드. 지지/저항, EMA20 기울기, 배열 순서, 가격 위치
type: indicator_guide
indicators: ['ema']
confidence_weight: 0.8
usage_roles: [signal, confirmation, regime]
computed_card: ema
gating:
  tier: always_on
token_cost: 332
digest_hash: "049d1219"
digest_text_hash: "8e9d2bcf"
---

## Overview

EMA (Exponential Moving Average) applies exponentially decaying weights to historical price data, giving more influence to recent prices compared to a simple moving average. This makes EMA more responsive to price changes and better suited for trend detection in dynamic markets. The project uses EMA periods of 9, 20, 21, and 60 **bars**: EMA(60) is about one quarter on daily charts, over a year on weekly, about five hours on 5-minute.

## Signal Interpretation

### EMA as Dynamic Support and Resistance

- In an uptrend, EMA(20)/EMA(21) below price is where a pullback is often watched. In a downtrend the same averages above price act as resistance.
- EMA(60) is medium-term trend structure: the side the close is on matters.
- EMA(9) is highly responsive and best used for short-term momentum rather than support/resistance levels.

### EMA Slope (Trend Direction)

- The prompt prints only EMA20's move over the last 20 bars, in the computed trend block. The slope of the other EMAs is not printed and must not be described.

### EMA Order (Multi-Period)

- EMA(9) above EMA(20/21): the short-term side is up; below: down.
- EMA(20/21) above EMA(60): the medium-term side is up; below: down.
- The prompt shows this order as a state, not the moment of a crossing.

### EMA Alignment (Bull/Bear Stack)

- EMA9 > EMA20 > EMA21 > EMA60: a bullish stack.
- The reverse order: a bearish stack.
- Any other order: mixed, no aligned trend.

### Price Position Relative to EMAs

- Price above all EMAs: bullish structure. Price below all EMAs: bearish structure.
- Price between EMA(20) and EMA(60): transitional zone.

## Key Combinations

- EMA + ADX/DMI: ADX ≥ 25 with +DI leading and price above EMA(60) means strength, direction and structure agree.
- EMA + RSI: EMA gives the trend side; RSI adds momentum context.

## Caveats

- EMA is a lagging indicator. It reflects what has already happened and should not be used to predict exact tops or bottoms.
- In choppy, low-volatility markets, EMA crossovers generate noise.
- Longer-period EMAs (60) move slowly and require more bars before a meaningful signal emerges — premature signals occur when price whipsaws around the EMA.

<!-- PROMPT_DIGEST:START -->
### EMA (Exponential Moving Average): periods 9, 20, 21, 60
Periods are bars, not days: EMA(60) = 60 bars: about one quarter on daily, over a year on weekly, about five hours on 5-minute.
Printed: latest values, `- Price vs EMA` distances and the `- EMA stack` order.

Dynamic support/resistance:
- Uptrend: EMA(20)/EMA(21) below price is where a pullback is often watched. Downtrend: the same averages above price act as resistance.
- EMA(60) = medium-term structure: say which side of it the close is on.
- EMA(9) = short-term momentum, not a support level.

Slope: only EMA20's move is printed (`### Trend (computed)`); do not describe the slope of the others.

Order:
- EMA9 above EMA20/21 = short-term side is up; below = down.
- EMA20/21 above EMA60 = medium-term side is up; below = down.
- This is a state; do not say a cross just happened.
- Quote `- EMA stack`: bullish = shorter above longer throughout, bearish = the reverse, mixed = no aligned trend.

Price position: above all EMAs = bullish structure; below all = bearish structure; between EMA20 and EMA60 = transitional.

Combinations: ADX ≥ 25 with +DI leading and price above EMA(60) = trend strength, direction and structure agree. RSI adds momentum context.

Caveats: lagging; do not predict exact tops or bottoms. In choppy markets the order changes often.
<!-- PROMPT_DIGEST:END -->

