---
name: MA Signal Guide
description: MA 신호 해석 가이드. 지지/저항 수준, 다중 MA 정렬, 교차 판정 기준, MA200과의 거리
type: indicator_guide
indicators: ['ma']
confidence_weight: 0.8
usage_roles: [signal, confirmation, regime]
computed_card: ma
gating:
  tier: always_on
token_cost: 449
digest_hash: "11209c4e"
digest_text_hash: "db2daf3a"
---

## Overview

MA (Simple Moving Average) calculates the arithmetic mean of closing prices over a specified period. SMA is unweighted and therefore moves more slowly than EMA, making it better suited for identifying medium-to-long term trend direction and structural support/resistance levels. The project uses MA periods of 5, 20, 60, 120, and 200.

## Signal Interpretation

### MA as Support and Resistance

- MA(20): short-term. MA(60): medium-term structure. MA(120) and MA(200): the long part of the chart's own history.
- Periods are bars, not days. MA(200) is about 9–10 months on daily equity bars, about 4 years on weekly bars, and only 2–3 stock sessions on 5-minute bars, so it is "long-term" only on daily or longer bars.
- Averages below price can act as support, above price as resistance.

### Golden Cross and Death Cross

- The engine defines `golden_cross` / `death_cross` as SMA50 crossing SMA200, and `short_ma_bullish_cross` / `short_ma_bearish_cross` as SMA20 crossing SMA50.
- The prompt prints only the short pair, in the indicator-agreement lists. A golden or death cross is not printed there, so the model never claims one. MA(50) is not on the MA line either; SMA50 appears only on the trend-filter line.
- MA20 or MA60 sitting above MA120 or MA200 is an alignment, not a cross.
- Crosses lag: they confirm a shift already in progress.

### MA Spacing

- The prompt prints today's gaps between neighbouring averages, not past gaps or slopes, so fanning out, converging and flat averages cannot be stated.

### Multi-MA Alignment

- Price above MA(5) > MA(20) > MA(60) > MA(120) > MA(200): the most bullish structural configuration — all timeframe trends are aligned upward.
- The reverse ordering (MA200 > MA120 > MA60 > MA20 > MA5, with price below all): the most bearish structural configuration.
- Price between MAs rather than clearly above or below all: transitional or ranging environment.

### Distance from MA(200)

- Quote the printed distance and judge it against ATR as a percent of price. No fixed percentage is extreme across stocks, crypto and timeframes.

## Key Combinations

- MA + RSI: the MA(60) or MA(200) side sets the backdrop; RSI gives momentum inside it.
- MA + Bollinger Bands: the Bollinger middle band is MA(20) itself, so the two are never counted separately.

## Caveats

- SMA lags more than EMA because it weights all periods equally. In fast-moving markets, SMA support/resistance levels may be broken before the SMA catches up.
- The short MA crosses showed no edge over matched dates on daily bars; other timeframes were not measured.

<!-- PROMPT_DIGEST:START -->
### MA (Simple Moving Average): periods 5, 20, 60, 120, 200

Periods are bars, not days: MA(200) is about 9-10 months on daily equity bars, about 4 years on weekly bars, and only 2-3 stock sessions on 5-minute bars. Call it "long-term" only on daily or longer bars.
Printed: latest values, `- Price vs MA` distances, `- MA stack`, `- MA spreads`, `- MA cycle`.

Support/resistance:
- MA(20) = short, MA(60) = middle, MA(120)/MA(200) = long part of this chart's own history. Below price they can act as support, above it as resistance.
- Say which side of MA(60) and MA(200) the close is on.

Golden / death cross:
- `golden_cross` / `death_cross` (SMA50 vs SMA200) are NOT printed in this prompt: never claim one, and never build one from other averages. MA(50) is not on the MA line; its value appears only as SMA50 on the `Trend filter:` line.
- `short_ma_bullish_cross` / `short_ma_bearish_cross` in ### Indicator Agreement = SMA20 vs SMA50 within the last 3 bars (short-term, never call it a golden or death cross). On daily bars it had no measured edge over matched dates.
- MA20 or MA60 sitting above MA120/200 is an alignment, not a cross.

Alignment: quote `- MA stack`. bullish = MA5>MA20>MA60>MA120>MA200; bearish = the reverse; mixed = neither, and the printed order is the real one.
Spacing: `- MA spreads` gives today's gaps. Past gaps and slopes are not printed: do not say the averages are fanning out, converging or flat.

Distance from MA(200): quote the `Price vs MA` figure and judge it against `ATR % of price`; no fixed percentage is extreme across stocks, crypto and timeframes.

Combinations: MA(60)/MA(200) side = the backdrop, RSI = momentum inside it. The Bollinger middle band IS MA(20): never count both.

Caveats: lags more than EMA because all bars weigh the same.
<!-- PROMPT_DIGEST:END -->

