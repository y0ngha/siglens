---
name: OBV Signal Guide
description: OBV 신호 해석 가이드. 거래량 누적, 가격 방향과의 일치 여부
type: indicator_guide
indicators: ['obv']
confidence_weight: 0.8
usage_roles: [confirmation, measurement]
computed_card: obv
gating:
  tier: always_on
token_cost: 312
digest_hash: "4c39fe12"
digest_text_hash: "e2c8ed41"
---

## Overview

OBV (On-Balance Volume), popularized by Joe Granville in 1963, is a cumulative volume indicator that adds volume on up-close bars and subtracts volume on down-close bars. Its premise is that volume shows which side of the market is more active.

## Signal Interpretation

### Reading the Direction

The prompt prints the latest OBV and whether it is rising, falling or flat over the last several bars.

- OBV rising with price rising: volume leans to up bars; the move has volume participation.
- OBV falling with price falling: volume leans to down bars.
- OBV direction against the price direction: volume does not back the latest move — a caution, not a reversal signal.
- Flat: no lean.

### What Cannot Be Read

- Divergences, OBV highs or lows and OBV trendline breaks need the OBV history, which is not in the prompt. The model does not claim them.

## Recommended Combinations

- OBV + CMF / MFI: other volume totals built differently; say whether they agree in direction.
- OBV + relative volume: OBV gives direction; the `Volume` line of the indicator state gives the size of the last finished bar against its 20-bar average.

## Caveats

- OBV is a cumulative indicator — its absolute value is meaningless. Only the direction and slope of OBV matter.
- OBV treats all volume equally regardless of the magnitude of the price move. A 0.01% gain with 10M volume adds the same as a 5% gain with 10M volume.
- In low-volume environments or for thinly traded stocks, OBV can produce noisy, unreliable signals.
- OBV works best on daily or longer bar timeframes. OBV on short bar timeframes is heavily influenced by market microstructure noise.

<!-- PROMPT_DIGEST:START -->
### OBV (On-Balance Volume): cumulative volume indicator

Adds the bar's volume on an up close, subtracts it on a down close. Its absolute value means nothing; only direction matters.
- Only the latest OBV and its direction over the last several bars are printed. You may say whether OBV agrees with the recent price direction. Do not claim an OBV divergence, new high/low or trendline break: the OBV history is not in the prompt.

Reading the direction:
- OBV [rising] + price rising = volume leans to up bars; the move has volume participation.
- OBV [falling] + price falling = volume leans to down bars; the decline has volume participation.
- OBV direction against the price direction = volume does not back the latest move; say it once as a caution, not as a reversal signal.
- [flat] = no lean.

Combinations:
- + CMF / MFI: other volume totals built differently; say whether they agree in direction.
- + `- Volume:` line of ## Indicator State: size of the last finished bar against its 20-bar average. OBV gives direction, that line gives size.

Caveats: counts all of a bar's volume whatever the size of the price move; noisy in thinly traded symbols and on short bars. The direction covers only the last several bars, not the whole trend.
<!-- PROMPT_DIGEST:END -->

