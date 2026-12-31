---
name: 변동성 수축 전략
description: 볼린저 밴드가 켈트너 채널 안으로 들어간 변동성 수축 구간을 계산된 Squeeze Momentum 줄로만 판정하고, 방향은 예측하지 않는 전략
type: strategy
category: neutral
indicators: ['squeezeMomentum', 'bollinger']
confidence_weight: 0.5
gating:
  tier: gated
  signal_kind: event
  triggers: [bollinger_squeeze_bullish, bollinger_squeeze_bearish]
token_cost: 308
digest_hash: "f17c7b58"
digest_text_hash: "a8ff4789"
---

## Overview

A volatility squeeze is a stretch of bars in which price moves less than usual for this symbol. It describes how wide recent swings are. It does not say which way the next larger move goes, or when it comes.

**What the core prints**

- `- Squeeze Momentum(BB:20,KC:20,mult:1.5): momentum <value> … / squeeze ON | squeeze OFF | no squeeze / duration: N bars / bullish | bearish zero-cross (N bars ago)` in `## Indicator Values`. Duration appears only while the squeeze is ON, and the zero-cross only when one happened within the look-back.
- `BandWidth <x>%` on the `- Bollinger %B` line: the width of the Bollinger Bands relative to their middle.

**What opens this guide**

- `bollinger_squeeze_bullish` / `bollinger_squeeze_bearish`: the Bollinger Band width is in the lowest tenth of the last 120 bars. The suffix only says which half of the band the close sits in and which way the short average leans.
- The `squeeze_momentum_*` signals do not open this guide: they mark a momentum zero-cross, with or without a squeeze, and the Squeeze Momentum indicator guide reads them.

The gate and the printed state use different rules, so the guide can open while the line reads `squeeze OFF` or `no squeeze`.

## Reading the State

| Printed state | Meaning |
|---|---|
| `squeeze ON` | The Bollinger Bands sit inside the Keltner Channel: volatility is compressed. Quote the duration |
| `squeeze OFF` | The Bollinger Bands sit outside the Keltner Channel: volatility is not compressed. This is a state, not the bar on which a squeeze ended |
| `no squeeze` | The two widths are equal (rare): both channels share one 20-bar centre, so they cannot overlap partly |

- The bar on which a squeeze was released is **not printed**. Do not name one, and do not say that a squeeze "just" ended.
- When the state is not ON but the band width opened the guide, say that the bands are narrow by this symbol's own history and that the line does not count it as a squeeze.
- Momentum's sign and its zero-cross describe the recent push. They are not a forecast of the breakout direction.
- To describe both sides, name the nearest listed resistance above and support below in `## Market Reference` as the levels a close would have to pass.

## Evidence

SIGLENS's daily measurement (`MEASURED_SIGNAL_BASE_RATES`; 55 U.S. and 10 Korean symbols pooled, 2018-01 to 2026-11; matched dates; 1, 5, 10 and 20 bars) found no edge for either `squeeze_momentum_*` signal. The `bollinger_squeeze_*` signals are anticipatory and were not measured. A longer squeeze was not measured to lead to a larger move, so do not say it does.

## Confidence Weight Rationale

confidence_weight: 0.5 — descriptive only. The state is computed exactly, but no direction or size of the following move was measured.

## AI Analysis Instructions

Judge compression from the Squeeze Momentum line only, state that the direction is unknown, and describe the level on each side. Card `trend` is always `neutral`.

<!-- PROMPT_DIGEST:START -->
변동성 수축 전략 (confidence_weight 0.5) — descriptive only, no measured edge
Judge compression ONLY from the `- Squeeze Momentum(BB:20,KC:20,mult:1.5)` line in ## Indicator Values:
- `squeeze ON` = volatility compressed; quote `duration: N bars`. `squeeze OFF` and `no squeeze` = not compressed. OFF is a state, not the bar a squeeze ended on: the release bar is not printed, so never name one or say a squeeze just ended.
- The guide can open while the line is not ON (it opens on a Bollinger width in the lowest tenth of 120 bars). Then say the bands are narrow by this symbol's own history (cite `BandWidth`) but do not count as a squeeze.
- Direction is unknown. The momentum sign, its zero-cross and the `bullish`/`bearish` in a squeeze signal's name are not a forecast of the breakout side. Do not say a longer squeeze leads to a larger move.
- Name the nearest listed resistance and support in ## Market Reference as the levels a close would have to pass. Never compute prices or targets.

### Output (one **label**: value per line)
**수축 상태**: [수축 중 + 지속 봉 수 / 수축 아님]
**모멘텀**: [값의 부호와 직전 봉 대비 변화, 제로선 교차가 있으면 몇 봉 전]
**방향 판단**: [방향은 알 수 없음]
**지켜볼 레벨**: [위쪽 저항 / 아래쪽 지지]
**상세 분석**: [변동성 상태의 의미, 양쪽 시나리오, 한계]
- trend: always neutral.
<!-- PROMPT_DIGEST:END -->
