---
name: 갭 분석
description: 직전 봉 범위를 완전히 벗어난 갭 상승과 하락을 위치, 추세, 거래량 맥락으로 돌파(브레이크어웨이), 진행(런어웨이), 소멸(이그조스천) 갭으로 분류하는 전략. "갭은 반드시 메워진다" 속설은 쓰지 않는다
type: strategy
category: neutral
indicators: ['atr', 'dmi']
confidence_weight: 0.45
gating:
  tier: gated
  signal_kind: event
  triggers: [gap_up, gap_down]
  timeframes: [1Day]
token_cost: 644
digest_hash: "4d7c1928"
digest_text_hash: "faada66d"
---

## Overview

A price gap is a range of prices where no trading happened between two bars. What a gap means depends almost entirely on **where** it appears — at the edge of a range, in the middle of a trend, or after an extended run. This skill classifies the detected gap by that context; it does not predict whether the gap will be filled.

**What the core detects**

- `gap_up`: the latest bar's **low** is above the previous bar's **high** (the gap stayed open through the whole bar).
- `gap_down`: the latest bar's **high** is below the previous bar's **low**.
- The gap must be at least 0.25 × ATR(14) (when ATR is available), so tiny gaps are ignored.
- This guide appears only when the engine detected a gap on the latest bar of a daily chart; the signal name itself is **not printed**. The `- Gap (last bar vs previous bar):` line in ## Indicator State gives the direction, size and ATR multiple. If that line is absent, tell the direction by comparing the last bar's low/high with the previous bar's high/low in the recent bar data.
- Only the latest bar is checked.

**Market and timeframe notes**

- **Intraday charts** do not get this guide. A gap at the first bar of a session is the overnight gap, not a mid-session event; the `Opening gap` line of `### Session (computed)` states it.
- **Crypto** trades around the clock, so a daily gap there usually reflects missing or thin data. Keep the type "일반" unless a range break supports more.
- **Korean stocks** move at most 30% from the base price in a day (KRX daily price limit), so a gap that ran to the limit can understate how far the price would have moved.

## Gap Types (classical classification — Edwards & Magee)

Classify by context, never by the gap alone:

- **Common gap**: inside a sideways range, ordinary volume, no follow-through. Little meaning.
- **Breakaway gap**: price gaps **out of** a range, base, or chart pattern boundary, ideally with clearly above-average volume. By the classical reading it starts a new move.
- **Runaway (measuring) gap**: appears **mid-trend**, in the direction of an established trend (the `- DMI:` line reads `ADX … trending`, MAs aligned). By the classical reading the trend is accelerating. Whether ADX is rising is not printed.
- **Exhaustion gap**: appears **late in an extended move**, often on a volume spike, and is followed within a few bars by a reversal back through the gap. It can only be confirmed after that reversal — at the gap bar itself, call it a possibility, not a fact.

## What This Skill Does Not Use

- **"Gaps always get filled."** This is folklore, not a measured rule. Breakaway and runaway gaps often stay open for a long time; only the exhaustion type characteristically fills quickly. Never argue for a reversal because "the gap must be filled", and never quote a fill rate.
- **A forecast from the gap's direction.** In SIGLENS's own daily measurement (55 U.S. and 10 Korean symbols pooled, 2018-01 to 2026-11; 1, 5, 10 and 20 bars against matched dates) neither `gap_up` nor `gap_down` showed an edge.
- No target from the gap size (the "measuring gap" projection is a folk rule without a sourced hit rate here) — cite targets only from a detected chart pattern's app-computed geometry.

## Confidence Weight Rationale

0.45 — the classification is long-standing practitioner framing, and SIGLENS measured no edge for the gap's direction; it is useful mainly to describe where the gap sits relative to other signals.

## AI Analysis Instructions

Copy the computed gap line, classify by context, and set `trend` as a description of the move. If `## Market Events` prints a high-impact event on the gap bar, name it as coinciding with the gap, never as its proven cause unless its quoted line says so.

<!-- PROMPT_DIGEST:START -->
갭 분석 (confidence_weight 0.45)
- This guide is injected only when the engine detected a gap on the latest bar (size ≥ 0.25×ATR(14)); the signal name is not printed. The `- Gap (last bar vs previous bar):` line in ## Indicator State states its direction, size, ATR multiple and whether it counts — copy that verdict; do not compare the bars yourself. Only if that line is absent: last bar's low above the previous bar's high = gap up; last bar's high below the previous bar's low = gap down.
- Classify by CONTEXT (Edwards & Magee), never by the gap alone:
  - Common: inside a sideways range, ordinary volume — little meaning.
  - Breakaway: gaps out of a range / base / detected pattern boundary, ideally with above-average volume (cite the computed volume line) — by the classical reading, the start of a new move.
  - Runaway: mid-trend in the trend's direction (`ADX … trending` on the `- DMI:` line, MAs aligned; ADX's direction is not printed) — trend accelerating by the classical reading.
  - Exhaustion: late in an extended move, often on a volume spike; confirmed only if price reverses back through the gap in the following bars — at the gap bar, a possibility only.
- On SIGLENS daily data neither gap direction showed a measured edge, so trend here describes the move, not a forecast.
- Markets: an intraday chart's opening gap belongs to `### Session (computed)`, not here (a gap at a session's first bar is the overnight gap). Crypto trades 24/7, so a gap there usually reflects missing or thin data: keep the type "일반" unless a range break supports more. Korean stocks have a ±30% daily price limit, so a gap that ran to the limit can understate the move.
- If ## Market Events shows a high-impact event on the gap bar, name it as coinciding with the gap.
- Do NOT use "gaps always get filled" — folklore. Breakaway/runaway gaps often stay open; never argue a reversal from gap-fill and never quote a fill rate or any unsourced percentage.
- Never compute prices, targets, stops, or R:R; no target from the gap size. Cite levels only from Market Reference / S/R or a detected pattern's app-computed geometry. The gap's edges (previous bar's high/low) may be named as a level to watch.

### Output (one **label**: value per line)
**갭 방향**: [갭 상승 / 갭 하락]
**갭 유형**: [일반 / 돌파(브레이크어웨이) / 진행(런어웨이) / 소멸(이그조스천) 가능성 + 한 줄 근거]
**맥락**: [레인지나 패턴 경계 대비 위치, 추세(ADX와 이평 배열)]
**거래량 확인**: [계산된 거래량 라인 인용 / 확인 불가]
**상세 분석**: [유형 판단 근거, 갭 경계(직전 봉 고가/저가)를 지켜볼 레벨로, 반대 시나리오]
- trend: gap direction for breakaway/runaway; neutral for common gaps and for a possible exhaustion gap.
<!-- PROMPT_DIGEST:END -->
