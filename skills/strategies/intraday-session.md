---
name: 장중 세션 분석
description: 분봉 차트에서 전일 고가와 저가, 시가 갭, 시초 범위, 같은 시각 대비 거래량, VWAP로 가장 최근 정규장에서의 가격 위치를 읽는 전략
type: strategy
category: neutral
indicators: ['vwap']
confidence_weight: 0.5
gating:
  tier: always_on
  timeframes: [5Min, 15Min, 30Min, 1Hour]
token_cost: 456
digest_hash: "a6eec607"
digest_text_hash: "c2aea645"
---

## Overview

An intraday chart is read against its own session: where it opened, what range the first minutes set, how the price sits against the session before, and whether trading is busier than usual for this time of day. The prompt computes all of it in `### Session (computed)` inside `## Deterministic Metrics`.

The block shows the **newest loaded session**. Before the open, on a weekend or on a holiday that is a past day marked `closed`. Name it by its printed date, and never call a past session "today".

**What the block prints**

- `Session <date> (closed | still open): … Open …; high …; low ….` with exchange time and UTC next to each price
- `Prior session <date>: high …, low …, close ….`
- `Opening gap: …% against the prior session's last close, … times daily ATR(14) …`
- `Opening range (first N minutes): high …, low …; the snapshot price … is above | below | inside it.`, or that it is still forming, incomplete or not available
- `Cumulative volume from the open through the … bar: x× the average of N earlier loaded sessions through the same point of their session.`

VWAP is not in the block. It is the `- VWAP:` line of `## Indicator Values`, which restarts at 00:00 UTC. For regular U.S. and Korean hours that equals the session's own average. On crypto and on bars with extended hours it is a UTC-day average, not a session average.

**When the block is missing.** Crypto trades around the clock and has no session, and the block is left out when the bars include extended hours. Then this guide does not apply. This guide adds nothing to the summary: no sentence saying that the session or the opening range is unavailable, or why. Other parts of the prompt keep their own rules. Its own card says 해당 없음 with a neutral trend. The UTC-day note on VWAP is for the model's own reading; it reaches the reader only where VWAP itself is discussed.

## Reading Order

1. **Position**: snapshot price against the opening range, VWAP and the prior session's high, low and close.
2. **Gap**: quote its size in ATR. A price back at the prior close has closed the gap; that is a fact, not a signal.
3. **Volume**: use the cumulative line. A single bar's multiple misleads, because volume is normally heavy near the open and the close.
4. **Open or closed**: while the session is open, its high, low and volume can still change.

A line that is missing was not measurable. Leave it out, and do not rebuild it from the bar rows.

## Evidence

The block states that none of its lines was measured as a signal. No opening-range or VWAP rule is claimed here.

## Confidence Weight Rationale

confidence_weight: 0.5 — descriptive only: exact session figures, no measured edge.

## AI Analysis Instructions

Quote the block, never recompute it, and keep the plan out of this card. Card `trend` describes the position in the session: above both the opening range and VWAP, below both, or neither. It does not change the top-level trend.

<!-- PROMPT_DIGEST:START -->
장중 세션 분석 (confidence_weight 0.5) — descriptive only, none of these lines was measured as a signal
Read the newest loaded session from `### Session (computed)` in ## Deterministic Metrics; quote it, never rebuild it from the bar rows. Its date is printed and it may be a past day marked `closed`: name the date, never call a past session "today". VWAP is the `- VWAP:` line of ## Indicator Values.
1. Position: snapshot price vs `Opening range` (above / below / inside; say so if it is still forming), vs VWAP, vs the `Prior session` high, low and close.
2. `Opening gap`: quote its percentage and ATR multiple. Price back at the prior close = gap closed, a fact and not a signal.
3. Volume: use the `Cumulative volume … ×` line (same point of earlier sessions), not one bar's multiple; volume is normally heavy near the open and close.
4. `still open` = high, low and volume can still change.
A missing line was not measurable: leave it out. No block at all (crypto, or bars with extended hours): this guide does not apply. Its strategyResults entry is only `**상세 분석**: 해당 없음` with trend neutral. It adds nothing to the top-level summary, even where every strategy's finding is asked for: no sentence saying that the session or the opening range is unavailable, or why. Other parts of the prompt keep their own rules. For your own reading, VWAP there is a UTC-day average, not a session average; say so only if you discuss VWAP.
Times: quote the printed exchange time, never convert.

### Output (one **label**: value per line)
**세션 위치**: [시초 범위와 VWAP 대비 위치]
**전일 대비**: [전일 고가, 저가, 종가 대비 위치와 시가 갭]
**거래량**: [같은 시각 대비 누적 배수 / 확인 불가]
**상세 분석**: [위 사실을 이어 읽은 장중 흐름, 바뀌는 조건, 세션 날짜와 진행 여부]
- trend: bullish above both the opening range and VWAP, bearish below both, else neutral. This card only; the top-level trend is unchanged.
<!-- PROMPT_DIGEST:END -->
