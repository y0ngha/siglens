---
name: Connors RSI Signal Guide
description: Connors RSI(3,2,100) 신호 해석 가이드. 10 미만 / 90 초과 극단, 일봉 단기 과열과 침체, 강한 추세 속 눌림 맥락
type: indicator_guide
indicators: ['connorsRsi']
confidence_weight: 0.4
usage_roles: [signal, confirmation]
computed_card: connors_rsi
gating:
  tier: gated
  timeframes: [1Day]
  signal_kind: state
  state:
    feature: connorsRsi
    predicate: level
token_cost: 322
digest_hash: "16f7232a"
digest_text_hash: "5f6db5ed"
---

## Overview

Connors RSI (CRSI) was developed by Larry Connors with Cesar Alvarez and Matt Radtke in "An Introduction to ConnorsRSI" (Connors Research, 2012). It is a composite oscillator built to surface short-term mean-reversion setups.

- **Formula**: `CRSI(3,2,100) = [RSI(close,3) + RSI(streak,2) + PercentRank(ROC1,100)] / 3`.
- **Components**: a short price-momentum RSI(3), a streak-duration RSI(2) (how many consecutive up/down bars), and a percent-rank of the 1-bar return over 100 bars (return magnitude). The three are related, since all come from the same closes.

## Signal Interpretation

### Extreme Thresholds (the state gate)

- **CRSI ≤ 10** = oversold: a sharp short-term sell-off.
- **CRSI ≥ 90** = overbought: a sharp short-term run-up.
- The thresholds are 10/90, not 30/70, because CRSI moves fast and reaches its bounds readily. The **state gate fires at these extremes**, on daily charts only.

### Holding Horizon

- Connors' setups are short: 2–5, up to about 8 days, which means bars on a daily chart. No holding period is established for intraday or weekly bars.
- The 2014 ConnorsRSI ETF guidebook exits when CRSI recovers to levels such as 50 or 70.

## Measured Reliability (신뢰도 가중치)

Confidence weight **0.4** — advisory only. No standalone forward edge was measured. Connors applied CRSI to pullbacks inside strong moves (10-day ADX > 30) together with other filters, not as a lone ≤10 / ≥90 trigger. In a strong downtrend an oversold CRSI can persist.

## Recommended Combinations

- **CRSI + ADX and +DI/-DI**: oversold with ADX > 30 and +DI above -DI is a pullback inside a strong up-move, Connors' context. With -DI above +DI it is selling inside a downtrend.
- **CRSI + RSI / StochRSI**: one family, all transforms of the same closes. Never count them as separate confirmations.
- **CRSI + Williams %R**: the mean-reversion strategy skill uses CRSI as corroboration only.

## Caveats

- Do not treat ≤10 / ≥90 as a buy or sell trigger on its own.
- The parameter set (3,2,100) was designed on daily U.S. equities, which is why the guide is limited to daily charts.

<!-- PROMPT_DIGEST:START -->
### Connors RSI (CRSI) Signal Guide
Short-term stretch oscillator, daily charts only.
- CRSI(3,2,100) = [RSI(close,3) + RSI(streak,2) + PercentRank(ROC1,100)] / 3 (short momentum + up/down streak + size of the last move).

Extremes (this guide appears only at them):
- CRSI ≤ 10 [oversold]: a sharp short-term sell-off.
- CRSI ≥ 90 [overbought]: a sharp short-term run-up; bearish only as a short-term stretch.
- It moves fast and reaches its bounds easily, hence 10/90 instead of 30/70.

Holding horizon in Connors' work: 2–5, up to ~8 days: bars on daily charts; no holding period is established for intraday or weekly.

Reliability: advisory only; no standalone forward edge was measured. Connors applied it to pullbacks inside strong moves (ADX>30); the lone extreme had no measured edge here. In a strong downtrend CRSI<10 can persist.

Combinations:
- + ADX and +DI/-DI: ≤10 with ADX>30 and +DI above -DI = a pullback inside a strong up-move (Connors' context). With -DI above +DI = selling inside a downtrend.
- + RSI / StochRSI: one family (all transform the same closes); never count them as separate confirmations.
- + Williams %R: when the 평균 회귀 전략 skill is present, use CRSI only as corroboration there.

Caveats: do not treat ≤10 or ≥90 as a buy or sell trigger on its own.
<!-- PROMPT_DIGEST:END -->
