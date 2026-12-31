---
name: 추세 눌림목 전략
description: 상승 추세 안에서 장기 평균선 근처까지 내려온 되돌림을 출력된 평균선과 지지 레벨로 서술하는 전략. 측정된 우위 없음
type: strategy
category: neutral
indicators: ['ma', 'atr']
confidence_weight: 0.5
gating:
  tier: gated
  signal_kind: event
  triggers: [support_proximity_bullish]
token_cost: 396
digest_hash: "12d570de"
digest_text_hash: "b532d6bd"
---

## Overview

A trend pullback is a decline back toward a long average while the larger advance is still in place. This guide describes where such a decline stands. It does not say the average will hold.

**What opens this guide**

`support_proximity_bullish` fires when the close is lower than five bars ago and sits just above SMA50 or SMA200: within 2% of the average on daily and weekly bars, within half an ATR(14) on intraday bars. The signal is printed in `### Indicator Agreement` as an anticipated signal, not a completed event. It does not check the trend, so the first job is to decide whether this is a pullback at all.

**Where the figures are**

- `Trend filter: close … vs SMA50 …` in `### Indicator Agreement`, absent with 120 bars or fewer; the distance to SMA50 is not printed
- MA60, MA120, MA200 on the `- MA:` line, and their distances on `- Price vs MA:`
- `### Trend (computed)` and, when printed, `### Higher Timeframe`
- Support rows of `## Market Reference`

## Is It a Pullback?

| Case | Condition (printed values) |
|---|---|
| Pullback in an uptrend | close above MA200, MA60 above MA200, and the higher-timeframe trend not bearish |
| Range or unclear | the averages are tangled, or the two trends disagree |
| Not a pullback | close below MA200, or MA60 below MA200: a decline that has reached an average |

`### Trend (computed)` is often neutral or bearish during a pullback, because it reads the last 20 bars. That alone does not rule a pullback out.

## Reading the Level

- Name the average that is near, SMA50 or MA200, with its printed value. A distance is printed for MA200 only (`- Price vs MA:`). When SMA50 is not printed and MA200 is not the near one, say the average cannot be named.
- Name the nearest listed support below it. Other levels within a small distance are an observation, not extra strength.
- **Holds**: a finished close that stays above the average. **Broken**: a close below it; the next listed support is then the level to watch.
- On weekly bars these averages count weeks, on intraday bars they count bars.

## Evidence

`support_proximity_bullish` is anticipatory, so SIGLENS's signal base-rate table does not cover it. No edge was measured. The daily short-term sell-off reading of the mean-reversion guide is a different, measured setup: quote its figures only from its own block, never here.

## Confidence Weight Rationale

confidence_weight: 0.5 — descriptive only: the levels are exact, the claim that a pullback to an average is a better place than another was not measured.

## AI Analysis Instructions

Decide the case first, then describe the average, the next support and what a close below would change. Do not call the average strong or likely to hold.

<!-- PROMPT_DIGEST:START -->
추세 눌림목 전략 (confidence_weight 0.5) — descriptive only, no measured edge
Opened by `support_proximity_bullish`: price has fallen over the last 5 bars and closed just above SMA50 or SMA200. The signal does not check the trend, so decide the case first from printed values:
- Pullback in an uptrend: close above MA200, MA60 above MA200 (`- MA:` line), and `### Higher Timeframe` not bearish when printed.
- Not a pullback: close below MA200 or MA60 below MA200 → a decline that has reached an average.
- Otherwise unclear. `### Trend (computed)` can be neutral or bearish during a pullback; that alone does not rule it out.
Level: name the average that is near with its printed value (`Trend filter: … vs SMA50 …`, or MA200 with its `- Price vs MA` distance). SMA50's distance is not printed: do not state one. If the `Trend filter` line is absent (120 bars or fewer) and MA200 is not near, say the average cannot be named. Then name the nearest listed support below it in ## Market Reference. A finished close below the average breaks it; the next support is the level to watch. Never say an average is strong or likely to hold, never quote a rate, never compute a price. The sell-off check's rates are not this setup's.

### Output (one **label**: value per line)
**추세 맥락**: [상승 추세 안의 되돌림 / 되돌림 아님 / 불분명 + 근거]
**가까운 평균선**: [평균선 이름과 값, 거리는 출력된 경우만 / 확인할 수 없음]
**다음 지지**: [평균선 아래의 출력된 지지 / 뚜렷한 지지 없음]
**무너지는 조건**: [어느 가격 아래로 마감하면 구조가 바뀌는지]
**상세 분석**: [되돌림의 깊이, 상위 시간대, 반대 시나리오]
- trend: bullish only for a pullback in an uptrend with the close still above the average; otherwise neutral.
<!-- PROMPT_DIGEST:END -->
