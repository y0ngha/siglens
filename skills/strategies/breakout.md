---
name: 브레이크아웃 전략
description: 주요 지지선과 저항선, 채널, 차트 패턴의 돌파를 감지하고 거래량과 모멘텀 필터로 거짓 돌파를 걸러내는 전략
type: strategy
category: neutral
indicators: ['atr']
confidence_weight: 0.5
gating:
  tier: gated
  signal_kind: event
  triggers: [keltner_upper_breakout, keltner_lower_breakout, ichimoku_cloud_breakout, ichimoku_cloud_breakdown]
token_cost: 820
digest_hash: "e4e00669"
digest_text_hash: "a53d126d"
---

## Overview

The Breakout Strategy reads a decisive close beyond a well-defined support or resistance boundary. Breakouts represent the market's resolution of a supply-demand equilibrium — when accumulated buying or selling pressure finally overwhelms the opposing side, price moves rapidly as orders are triggered.

The primary challenge is distinguishing genuine breakouts from false breakouts (fakeouts). Failure rates differ by pattern — refer to the matching pattern skill's Bulkowski findings in words, not a generic rate or a percentage. This strategy employs multiple confirmation filters — volume, closing price, multi-bar confirmation, and momentum alignment — to describe how complete a break is.

**What fires this guide is not itself a breakout of a range.** The gate opens on a close outside the Keltner Channel or a close through the Ichimoku cloud. A new 52-week high or low opens the 52-week guide instead, so the two do not repeat each other on one event. A close outside a Bollinger or Keltner band or the cloud says the move is wide relative to recent volatility or averages; it becomes a range or pattern breakout only when a horizontal level or pattern boundary was closed through as well. Name that level, or report "감지 없음".

This product is long-only: a downside break is a risk for holders, never a short entry.

---

## Breakout Types

### 1. Range Breakout

Price has been confined within a horizontal consolidation range (defined by clear support and resistance). A breakout occurs when price closes beyond the range boundary.

- **Upside breakout**: close above resistance
- **Downside breakout**: close below support (a risk for holders, not a short entry)
- Volume should increase substantially on the breakout bar

### 2. Pattern Breakout

A recognized chart pattern (triangle, flag, pennant, wedge, rectangle, head and shoulders) completes with a boundary violation.

- **Continuation patterns** (flag, pennant, ascending triangle): breakout in the direction of the prior trend
- **Reversal patterns** (head and shoulders, double top/bottom): breakout against the prior trend
- The computed targets are printed with the pattern under `## Chart Pattern Candidates (computed)` as `- Measured target:` and `- Conservative target (50%):` — cite them, never re-derive them

### 3. Moving Average Breakout

Price breaks above or below a significant moving average (MA20, MA60, MA200) after an extended period on one side.

- **MA200 breakout**: often treated as the dividing line between bull and bear markets
- **MA60 breakout**: an intermediate trend change (MA60 is the intermediate average on the `- MA:` line)
- Requires price to remain above/below the MA for at least 2-3 closes to confirm

### 4. Donchian Breakout (Turtle Trading)

Price breaks above the highest high or below the lowest low of the past N bars.

- **Classic Turtle system**: a 20-bar Donchian channel breakout starts the position
- Simple, objective, and fully systematic
- Works best in trending markets; suffers in range-bound conditions
- The 20-bar channel is the one printed (`- Donchian Channel(20): …`). Its Upper and Lower include the latest bar, so judge the break against the high or low of the bars before it

---

## False Breakout Filters

False breakouts are the primary risk. Apply these filters to reduce false signals:

### Filter 1: Closing Price Confirmation

- Only count a breakout when the **closing price** (not a within-bar price) is beyond the boundary
- Within-bar spikes that close back within the range are not breakouts
- This filter removes within-bar fakeouts that close back inside the range

### Filter 2: Volume Confirmation

- `## Indicator State` prints `- Volume: last finished bar (…) x× 20-bar average` (`last bar x×` when the bar's progress is unknown). Cite `x` directly; never compute the ratio from raw volume bars. By convention a well-supported break shows `x ≥ 1.5`.
- The ratio is for the last **finished** bar. When the line adds `the bar in progress is partial`, the breaking bar may not be finished: its volume cannot be called high or low yet, and the close is not final.
- On intraday charts the first and last bars of a session are normally heavy and extended-hours bars thin, so do not read the ratio alone. When `### Session (computed)` prints a `Cumulative volume …` line, use it: it compares the session with earlier ones at the same point.
- Breakouts on below-average volume are suspect.

### Filter 3: Multi-Bar Confirmation (Conservative)

- Require **2 consecutive closes** beyond the boundary
- Removes one-bar fakeouts, at the cost of a later reading
- Particularly useful for horizontal range breakouts

### Filter 4: Momentum Alignment

- RSI should not be in the extreme opposite zone (e.g., RSI > 70 for a downside breakout is contradictory)
- MACD should be trending in the breakout direction
- ADX above 25 confirms a trending environment favorable for breakouts (its direction is not printed)

### Filter 5: Retest (Most Conservative)

- Wait for price to break out, then pull back to retest the broken boundary (support becomes resistance, or resistance becomes support)
- The break is better supported when the boundary holds on the retest; many fast moves never retest

---

## Break Status and Invalidation

| Status | Condition |
|---|---|
| Approaching | price is near the boundary, no close beyond it |
| First close | one finished close beyond the boundary |
| Confirmed | two consecutive closes beyond it, or a retest that held |
| Failed | a close back inside the range |

- **Upside break invalidated** by a close back below the broken boundary; the retest low is the next level to watch once a retest happened.
- **Downside break invalidated** by a close back above the broken support. Describe a downside break as a risk for holders.
- Distances may be described as an ATR multiple **in words only** (e.g. "ATR의 1.5배"): never convert a multiple into a price or percentage.

**Targets.** A horizontal range is itself the rectangle pattern, so one rule covers both cases: when the setup matches a detected chart pattern, cite that pattern's printed `- Measured target:` or `- Conservative target (50%):` — never compute a measured move (range height, triangle height, flagpole length) yourself. Without a detected pattern, name the next listed level in `## Market Reference`, or describe the room qualitatively without a number. Never state a risk-reward ratio.

---

## Confidence Weight Rationale

confidence_weight: 0.5 — Classic systematic approach. SIGLENS found no measured edge for the gating signals on daily bars (`MEASURED_SIGNAL_BASE_RATES`: 55 U.S. and 10 Korean symbols pooled, 2018-01 to 2026-11, matched dates), so this describes structure rather than an edge. Failure rates differ by pattern — refer to the matching pattern skill's Bulkowski findings in words, not a generic rate or a percentage.

Factors that support a break (heuristics, not measured):
- Volume expansion confirms the breakout (50%+ above average)
- `### Higher Timeframe` agrees with the direction (context, no measured edge)
- ADX > 25 confirms a trending environment
- Pattern breakout with a clear measured target

Factors that weaken it (heuristics, not measured):
- Breakout occurs on low or declining volume
- Price has already tested the boundary multiple times with previous failed breakouts
- Market is generally range-bound (ADX < 20)
- Breakout occurs near major economic news or earnings (event-driven, not technical)
- Very tight range with recent high volatility — choppy conditions

---

## Limitations and Caveats

- **False breakouts are the inherent cost**: filters reduce but never remove them. Failure rates differ by pattern — refer to the matching pattern skill's Bulkowski findings in words, not a generic rate or a percentage.
- **Late reading**: by definition a breakout is recognised after price has already moved
- **Chop markets**: Breakout strategies suffer significantly in range-bound, choppy markets. Use ADX to describe the environment
- **Overnight gaps**: a break by gap is valid, but the boundary itself was never traded through
- **Crowding**: Well-known breakout levels attract many traders, which can cause the breakout itself but also rapid reversals as early traders take quick profits

---

## AI Analysis Instructions

Identify any potential breakout setups in the recent price data. Look for price approaching or recently closing through horizontal levels, chart pattern boundaries, or significant moving averages. A band or cloud close alone is not a breakout of a range: name the boundary that broke or report "감지 없음".

Return the summary in **this exact structured format** (one `**label**: value` pair per line):

```
**브레이크아웃 유형**: [Range / Pattern / Moving Average / Donchian / 감지 없음]
**돌파 레벨**: [종가로 넘은(또는 접근 중인) 수평 레벨이나 패턴 경계와 그 가격, 예: "저항선 $175.50 (20일간 레인지 상단)"]
**거래량 확인**: [거래량 상태, 예: "마지막 완성 봉 거래량이 20봉 평균의 1.8배예요" / "돌파 봉이 아직 진행 중이라 판단하지 않아요" / "거래량 미확인"]
**필터 통과 여부**: [적용된 필터와 결과, 예: "종가 확인(통과) + 거래량(통과) + RSI 방향(통과) = 3/3 필터 충족"]
**리테스트 상태**: [해당 시, 예: "돌파 후 리테스트 중이에요. $175.50이 지지로 바뀌는지 시험하고 있어요" / "리테스트 미발생"]
**신호 상태**: [현재 신호, 예: "레인지 상단을 돌파했고 거래량도 급증해 유효한 돌파 조건을 충족했어요" / "돌파 대기 중이에요. 아직 종가로 확인되지 않았어요"]
**상세 분석**: [돌파 맥락, 레인지/패턴 특성, 거짓 돌파 가능성, 패턴 측정 목표, 돌파 실패로 보는 무효화 가격, 주의사항을 포함한 상세 분석 문단]
```

Additional output rules:
- If price is **approaching** a key level but has not broken out, describe the setup and conditions needed for a valid breakout
- If a **breakout has occurred**, evaluate all available filters (volume, closing price, momentum alignment) and state how many are satisfied
- If a **false breakout** appears to have occurred (breakout followed by reversal back into range), identify it explicitly
- If **no breakout setup** is visible, state "현재 명확한 브레이크아웃 셋업 미감지" and describe the current price structure
- Set the `trend` field: `bullish` if upside breakout confirmed, `bearish` if downside breakout confirmed, `neutral` if approaching boundary or no breakout

<!-- PROMPT_DIGEST:START -->
브레이크아웃 전략 (confidence_weight 0.5)
Read a break only when price CLOSES beyond a defined support/resistance boundary. Describes structure, not an edge: SIGLENS measured no edge for the gating signals on daily bars. Failure rates differ by pattern — refer to the matching pattern skill's Bulkowski findings in words, not a generic rate or a percentage. Long-only: a downside break is a risk for holders, not a short entry.
A close outside a Bollinger/Keltner band or the cloud is not by itself a range breakout; name the horizontal level or pattern boundary that broke, otherwise report "감지 없음".

### Breakout Types
- Range: close above resistance (upside) or below support (downside) of a horizontal range.
- Pattern: continuation (flag, pennant, ascending triangle) breaks in the prior-trend direction; reversal (H&S, double top/bottom) against it.
- Moving Average (`- MA:` line): MA200 = bull/bear divide; MA60 = intermediate trend change. Needs 2-3 closes beyond the MA.
- Donchian(20): close above the high or below the low of the bars before it (the printed Upper/Lower include the latest bar). Better in trends, poor in ranges.

### False-Breakout Filters
1. Closing price: count only a CLOSE beyond the boundary, on a finished bar.
2. Volume: cite `## Indicator State`'s `Volume: last finished bar (…) x× 20-bar average`; never compute it. x≥1.5 supports the break, below average is suspect. The bar in progress is partial: never call its volume high or low. On intraday bars the first and last bars of a session are normally heavy, and extended-hours bars thin; do not read the ratio alone, and prefer the `Cumulative volume` line of `### Session (computed)` when printed.
3. Multi-bar: 2 consecutive closes beyond the boundary.
4. Momentum: RSI not in the opposite extreme, MACD in the break direction, ADX above 25.
5. Retest: pullback to the broken boundary holds (support↔resistance flip). A close back inside = failed break.

### Levels
- Invalidation = a close back through the broken boundary (after a retest, beyond the retest extreme).
- Targets: a range breakout IS the rectangle pattern. A detected chart pattern → cite its printed `- Measured target:` / `- Conservative target (50%):`, never compute a measured move. No pattern → the next listed Market Reference level, or a qualitative description without a number.
- ATR distances in words only (e.g. "ATR의 1.5배"), never converted to a price or percentage. No risk-reward ratio.
Weakens a break: earlier failed breaks of the same boundary; ADX<20; a high-impact event or earnings on the bar.

### Output (one **label**: value per line)
**브레이크아웃 유형**: [Range / Pattern / Moving Average / Donchian / 감지 없음]
**돌파 레벨**: [넘었거나 접근 중인 수평 레벨이나 패턴 경계의 가격]
**거래량 확인**: [계산된 배수 인용 / 돌파 봉이 진행 중이라 판단하지 않음 / 거래량 미확인]
**필터 통과 여부**: [적용 필터와 결과, 예: 종가+거래량+RSI = 3/3 충족]
**리테스트 상태**: [해당 시 / 리테스트 미발생]
**신호 상태**: [접근 / 첫 종가 이탈 / 확인 / 실패]
**상세 분석**: [돌파 맥락, 레인지/패턴 특성, 거짓 돌파 가능성, 패턴 측정 목표, 무효화 가격, 주의사항]
- Approaching but not broken: describe the setup + what a valid break needs. Reversal back into the range: call it a false breakout.
- No setup: "현재 명확한 브레이크아웃 셋업 미감지" + describe price structure.
- trend: bullish if an upside break is confirmed, bearish if a downside break is confirmed, neutral if approaching/no breakout.
<!-- PROMPT_DIGEST:END -->
