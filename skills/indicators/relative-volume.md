---
name: 상대 거래량 가이드
description: 마지막 완성 봉의 거래량이 평소의 몇 배인지 읽는 가이드. 진행 중인 봉의 부분 거래량과 분봉의 시간대 차이를 구분한다
type: indicator_guide
indicators: []
confidence_weight: 0.5
usage_roles: [confirmation, measurement]
gating:
  tier: gated
  signal_kind: event
  triggers: [new_52w_high, new_52w_low, gap_up, gap_down, keltner_upper_breakout, keltner_lower_breakout, ichimoku_cloud_breakout, ichimoku_cloud_breakdown]
token_cost: 296
digest_hash: "76592b8f"
digest_text_hash: "d83384c8"
---

## Overview

Relative volume says how a bar's volume compares with what is usual for this symbol. It opens on the events where the question comes up most: a 52-week high or low, a gap, and a close through a Keltner band or the Ichimoku cloud.

**What the core prints**

- `- Volume: last finished bar (<date>) x× 20-bar average` in `## Indicator State`, with `; the bar in progress is partial` when the last bar is still forming. Without a market clock it reads `last bar x×`, and with too little history `N/A`.
- `Cumulative volume from the open through the … bar: x× the average of N earlier loaded sessions through the same point of their session.` in `### Session (computed)`, on 5-minute to 1-hour charts of listed stocks and funds.

There is no card for this guide: it helps read the two lines in the summary and in other cards.

## Reading

- **1× is usual.** 1.5× or more is commonly called above-average volume; it is a convention, not a measured threshold.
- **Which bar?** The multiple belongs to the finished bar named in the line. When the breakout or gap bar is still in progress, the multiple describes an earlier bar and says nothing about the break.
- **Bar in progress**: its volume is partial. Never call it high or low.
- **Intraday**: trading is normally heavier near the open and the close, so one bar's multiple misleads. Use the cumulative line, which compares the same point of earlier sessions.
- **Extended hours**: when the prompt says `Session coverage: these bars include extended hours`, the 20 bars behind the average mix regular and normally thin extended bars. A finished extended-hours bar then reads low and a regular one high without a change in demand. The cumulative line is not printed on such charts.
- **Holidays, half days, index events and expiries** can move volume without a change in demand; mention one only when the prompt prints it.
- **Direction**: volume has none. Heavy volume on a rising bar and on a falling bar both mean many shares changed hands.

## Evidence

No volume filter was measured by SIGLENS. The price events that open this guide showed no edge on daily bars (`MEASURED_SIGNAL_BASE_RATES`), and whether volume changes that was not tested.

## Confidence Weight Rationale

confidence_weight: 0.5 — an exact ratio with no measured edge.

<!-- PROMPT_DIGEST:START -->
### Relative Volume — descriptive, no measured edge
Lines to quote, never recompute:
- `- Volume: last finished bar (date) x× 20-bar average` in ## Indicator State.
- `Cumulative volume … x× the average of N earlier loaded sessions` in `### Session (computed)` (5-minute to 1-hour charts).

Reading:
- 1× = usual. 1.5× or more is commonly called above-average volume (a convention, not a measured threshold).
- The multiple belongs to the finished bar the line names. If the breakout or gap bar is still in progress, it describes an earlier bar: say the volume of the break cannot be judged yet.
- A bar in progress has partial volume: never call it high or low.
- Intraday: use the cumulative line, not one bar's multiple; volume is normally heavier near the open and the close. When the bars include extended hours, the 20-bar average mixes in normally thin bars and the cumulative line is not printed: draw nothing from the multiple alone.
- Volume has no direction: heavy volume says many shares changed hands, not who will win. It supports the description of a break; it does not confirm that the break will hold.
- `N/A` = too little history: say volume could not be checked.
<!-- PROMPT_DIGEST:END -->
