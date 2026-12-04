---
name: 브레이크아웃 전략
description: 주요 지지선과 저항선, 채널, 차트 패턴의 돌파를 감지하고 거래량과 모멘텀 필터로 거짓 돌파를 걸러내어 진입하는 전략
type: strategy
category: neutral
indicators: ['atr']
confidence_weight: 0.72
gating:
  tier: gated
  signal_kind: event
  triggers: [bollinger_upper_breakout, keltner_upper_breakout, keltner_lower_breakout, ichimoku_cloud_breakout, ichimoku_cloud_breakdown]
token_cost: 1184
digest_hash: "00bab27b"
digest_text_hash: "d7fa2732"
---

## Overview

The Breakout Strategy enters positions when price decisively penetrates a well-defined support or resistance boundary. Breakouts represent the market's resolution of a supply-demand equilibrium — when accumulated buying or selling pressure finally overwhelms the opposing side, price moves rapidly as orders are triggered.

The primary challenge is distinguishing genuine breakouts from false breakouts (fakeouts). Failure rates differ by pattern — refer to the matching pattern skill's Bulkowski findings in words, not a generic rate or a percentage. This strategy employs multiple confirmation filters — volume, closing price, multi-bar confirmation, and momentum alignment — to improve the success rate.

The Turtle Trading system (Richard Dennis, 1983) is the most famous historical application of breakout trading, demonstrating that systematic breakout strategies can produce consistent returns over decades.

---

## Breakout Types

### 1. Range Breakout

Price has been confined within a horizontal consolidation range (defined by clear support and resistance). A breakout occurs when price closes beyond the range boundary.

- **Upside breakout**: Close above resistance → long entry
- **Downside breakout**: Close below support → short entry
- The longer the range duration, the more significant the breakout (greater cause = greater effect)
- Volume should increase substantially on the breakout bar

### 2. Pattern Breakout

A recognized chart pattern (triangle, flag, pennant, wedge, rectangle, head and shoulders) completes with a boundary violation.

- **Continuation patterns** (flag, pennant, ascending triangle): breakout in the direction of the prior trend
- **Reversal patterns** (head and shoulders, double top/bottom): breakout against the prior trend
- The matching pattern skill's app-computed measured-move target (측정 목표가, e.g. from a head-and-shoulders' head-to-neckline geometry) provides an objective profit target — cite it, never re-derive it

### 3. Moving Average Breakout

Price breaks above or below a significant moving average (MA20, MA50, MA200) after an extended period on one side.

- **MA200 breakout** is the most significant — often considered the dividing line between bull and bear markets
- **MA50 breakout** signals intermediate-term trend changes
- Requires price to remain above/below the MA for at least 2-3 closes to confirm

### 4. Donchian Breakout (Turtle Trading)

Price breaks above the highest high or below the lowest low of the past N bars.

- **Classic Turtle system**: 20-bar Donchian channel breakout for entry, 10-bar for exit
- Simple, objective, and fully systematic
- Works best in trending markets; suffers in range-bound conditions
- ATR-based position sizing controls risk per trade

---

## False Breakout Filters

False breakouts are the primary risk. Apply these filters to reduce false signals:

### Filter 1: Closing Price Confirmation

- Only count a breakout when the **closing price** (not a within-bar price) is beyond the boundary
- Within-bar spikes that close back within the range are not breakouts
- This filter removes within-bar fakeouts that close back inside the range

### Filter 2: Volume Confirmation

- `## Indicator State (computed)` already lists a `Volume: last bar x× 20-bar average` line — cite `x` directly; never compute the ratio yourself from raw volume bars. Genuine breakouts show `x ≥ 1.5` (50%+ above the 20-bar average)
- Volume should expand on the breakout bar and remain elevated for the next 2-3 bars
- Breakouts on declining volume are highly suspect

### Filter 3: Multi-Bar Confirmation (Conservative)

- Require **2 consecutive closes** beyond the boundary
- Fewer entries, fewer one-bar fakeouts
- Particularly useful for horizontal range breakouts

### Filter 4: Momentum Alignment

- RSI should not be in the extreme opposite zone (e.g., RSI > 70 for a downside breakout is contradictory)
- MACD should be trending in the breakout direction
- ADX rising above 25 confirms a trending environment favorable for breakouts

### Filter 5: Retest Entry (Most Conservative)

- Wait for price to break out, then pull back to retest the broken boundary (support becomes resistance, or resistance becomes support)
- Enter on the retest if the boundary holds
- Provides better risk/reward but may miss fast breakouts that never retest

---

## Entry Rules

ATR-based stop levels below may be described as an ATR multiple **in words only** (e.g. "진입가 아래 ATR의 1.5배"): never convert a multiple into an actual price or percentage; `atr`'s raw value is a companion for the app's own thresholds, not arithmetic for you to redo into a dollar figure.

### Aggressive Entry

1. Price closes beyond the breakout boundary
2. Volume is 50%+ above the 20-bar average
3. Enter at the close of the breakout bar or on the next open
4. Stop loss: opposite side of the range, or ATR × 1.5 described in words (never a computed price)

### Standard Entry

1. Price closes beyond the breakout boundary
2. Volume confirms (50%+ above average)
3. RSI/MACD align with breakout direction
4. Wait for 2nd consecutive close beyond the boundary
5. Enter at the close of the 2nd bar
6. Stop loss: midpoint of the prior range, or ATR × 2 described in words (never a computed price)

### Conservative Entry (Retest)

1. Price breaks out and closes beyond the boundary
2. Price pulls back toward the broken boundary (retest)
3. Price holds the boundary as new support/resistance (closes back in breakout direction)
4. Enter on the hold confirmation
5. Stop loss: below the retest low (long) or above the retest high (short), or ATR × 1.5 described in words (never a computed price)

---

## Exit Rules

### Profit Targets

- **Range/Pattern breakout target**: a horizontal range is itself the rectangle pattern, so both cases follow the same rule — when the setup matches a detected chart pattern (rectangle for a range, or triangle/flag/head-and-shoulders/etc. for a pattern breakout), cite that pattern's app-computed 측정 목표가/보수 목표가(50%) keyPrices (derived from its `geometry`) — never compute a measured move (range height, triangle height, flagpole length, …) yourself. If no chart pattern is detected for the setup, describe the target zone qualitatively (e.g. "이전 고점 부근까지 여지") without a number.
- **Donchian exit**: opposite channel boundary (20-bar high entry → exit at 10-bar low) — a structural rule, not a computed value.
- **ATR-based target**: may be described as an ATR multiple in words (e.g. "진입가 위 ATR의 3~4배") for trending breakouts — never convert it to an actual price or percentage.

### Stop Loss

- **Initial stop**: may be described as an ATR multiple in words (e.g. "진입가 아래 ATR의 1.5~2배"): never a computed price or percentage.
- **Alternative**: opposite side of the breakout range — a structural rule, not a computed value.
- **Trailing stop**: may be described as trailing behind the highest/lowest close by an ATR multiple in words (e.g. "고점 대비 ATR의 2배 아래로 추적"): never a computed price.

### Position Management

- Consider scaling in: 50% on initial breakout, 50% on successful retest
- Scale out: describe partial profit-taking qualitatively (e.g. "1차 목표 근접 시 일부 청산, 잔여분은 패턴 목표가까지 보유"): never state a numeric risk-reward ratio

---

## Confidence Weight Rationale

confidence_weight: 0.72 — Breakout trading is one of the oldest and most systematically validated strategies, with decades of documented performance (Turtle Trading, channel breakout systems). The systematic nature allows clear rules and backtesting. The 0.72 weight reflects the strategy's historical track record while acknowledging that false breakouts are frequent, so filter application is critical and introduces some discretion. Failure rates differ by pattern — refer to the matching pattern skill's Bulkowski findings in words, not a generic rate or a percentage.

Factors that increase confidence:
- Volume expansion confirms the breakout (50%+ above average)
- Breakout follows a long consolidation period (larger cause)
- Multiple timeframes show aligned breakout direction
- ADX > 25 confirms a trending environment
- Pattern breakout with a clear measured target

Factors that decrease confidence:
- Breakout occurs on low or declining volume
- Price has already tested the boundary multiple times with previous failed breakouts
- Market is generally range-bound (ADX < 20)
- Breakout occurs near major economic news or earnings (event-driven, not technical)
- Very tight range with recent high volatility — choppy conditions

---

## Limitations and Caveats

- **False breakouts are the inherent cost**: filters reduce but never remove them. Failure rates differ by pattern — refer to the matching pattern skill's Bulkowski findings in words, not a generic rate or a percentage.
- **Late entry**: By definition, breakout trading buys after price has already moved. This means worse average entry prices compared to anticipatory strategies (like mean reversion)
- **Chop markets**: Breakout strategies suffer significantly in range-bound, choppy markets. Frequent small losses accumulate. Use ADX or similar to filter environments
- **Overnight gaps**: Breakouts that occur via overnight gaps may not be tradeable at the breakout price. Gap breakouts are valid but slippage can be significant
- **Crowding**: Well-known breakout levels attract many traders, which can cause the breakout itself but also rapid reversals as early traders take quick profits

---

## AI Analysis Instructions

Identify any potential breakout setups in the recent price data. Look for price approaching or recently violating key horizontal levels, chart pattern boundaries, or significant moving averages.

Return the summary in **this exact structured format** (one `**label**: value` pair per line):

```
**브레이크아웃 유형**: [Range / Pattern / Moving Average / Donchian / 감지 없음]
**돌파 레벨**: [돌파 또는 접근 중인 가격 수준, 예: "저항선 $175.50 (20일간 레인지 상단)"]
**거래량 확인**: [거래량 상태, 예: "돌파 봉 거래량이 20일 평균의 180%라 유효한 돌파로 볼 수 있어요" / "거래량 미확인"]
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
브레이크아웃 전략 (confidence_weight 0.72)
Enter when price decisively closes beyond a defined support/resistance boundary. Failure rates differ by pattern — refer to the matching pattern skill's Bulkowski findings in words, not a generic rate or a percentage. Late entry (buys after move); suffers in choppy/range markets — filter environment with ADX.

### Breakout Types
- Range: close beyond horizontal range → long above resistance / short below support. Longer range = more significant. Volume should increase substantially on breakout bar.
- Pattern: continuation (flag, pennant, ascending triangle) → breakout in prior-trend direction; reversal (H&S, double top/bottom) → against prior trend. Cite the matching pattern skill's app-computed measured target (측정 목표가): never re-derive it (e.g. H&S head-to-neckline).
- Moving Average: MA200 breakout most significant (bull/bear divide); MA50 = intermediate trend change. Requires price to remain above/below MA for 2-3 closes to confirm.
- Donchian (Turtle): break above highest-high / below lowest-low of past N bars. Classic = 20-bar entry, 10-bar exit. ATR-based position sizing. Best in trends, bad in ranges.

### False-Breakout Filters
1. Closing price: only count when CLOSE (not a within-bar price) is beyond boundary.
2. Volume: cite `## Indicator State (computed)`'s `Volume: last bar x× 20-bar average` line — never compute the ratio yourself. Genuine breakout has x≥1.5 (≥50% above average); stays elevated 2-3 bars. Declining-volume breakouts are suspect.
3. Multi-bar (conservative): require 2 consecutive closes beyond boundary.
4. Momentum: RSI must not be in extreme opposite zone (e.g. RSI>70 for downside breakout is contradictory); MACD trending in breakout direction; ADX rising above 25 confirms trending environment.
5. Retest (most conservative): after breakout, wait for pullback to broken boundary; enter if it holds (support↔resistance flip).

### Entry Rules
ATR stop levels below: describe as an ATR multiple in words only (e.g. "ATR의 1.5배"): never convert to a computed price or percentage.
- Aggressive: close beyond boundary + volume 50%+ above 20-bar avg → enter at close/next open. Stop = opposite side of range or ATR×1.5 (words only).
- Standard: close beyond + volume confirms + RSI/MACD align + wait 2nd consecutive close → enter at 2nd bar close. Stop = midpoint of prior range or ATR×2 (words only).
- Conservative (retest): breakout + close beyond → pullback retest → boundary holds (closes back in breakout dir) → enter on hold. Stop = below retest low (long)/above retest high (short) or ATR×1.5 (words only).

### Exit
- Targets: a range breakout IS the rectangle pattern — same rule as pattern breakout. Setup matches a detected chart pattern (rectangle/triangle/flag/H&S/etc.) → cite that pattern's app-computed 측정 목표가/보수 목표가(50%) keyPrices (from its `geometry`), never compute a measured move yourself. No pattern detected → describe the target zone qualitatively, no number. Donchian = opposite channel boundary (20-bar-high entry → exit 10-bar low), a structural rule. ATR target: describe as ATR×3-4 in words for trending, never a computed price.
- Stop: describe as ATR×1.5-2 in words, or opposite side of range (structural). Trailing: describe as trailing behind highest/lowest close by an ATR multiple in words, never a computed price.
- Scale in 50% initial + 50% on retest; scale out described qualitatively (e.g. "1차 목표 근접 시 일부 청산"): never a numeric risk-reward ratio.

### Confidence
Increase: volume expansion 50%+; breakout after long consolidation; multi-TF aligned; ADX>25; pattern with clear measured target.
Decrease: low/declining volume; boundary tested multiple times with prior failed breakouts; range-bound (ADX<20); near major news/earnings; very tight range with recent high volatility (choppy).
Caveats: overnight gap breakouts valid but slippage significant; well-known levels can cause rapid reversals as early traders take profits.

### Output (one **label**: value per line)
**브레이크아웃 유형**: [Range / Pattern / Moving Average / Donchian / 감지 없음]
**돌파 레벨**: [돌파/접근 중인 가격 수준]
**거래량 확인**: [예: 돌파 봉 거래량이 20일 평균의 180%라 유효해요 / 거래량 미확인]
**필터 통과 여부**: [적용 필터와 결과, 예: 종가+거래량+RSI = 3/3 충족]
**리테스트 상태**: [해당 시 / 리테스트 미발생]
**신호 상태**: [현재 신호]
**상세 분석**: [돌파 맥락, 레인지/패턴 특성, 거짓 돌파 가능성, 패턴 측정 목표, 무효화 가격, 주의사항]
- If approaching but not broken: describe setup + conditions for valid breakout.
- If broken: evaluate all filters (volume, close, momentum) and state how many satisfied.
- If false breakout (reversal back into range): identify explicitly.
- If no setup: "현재 명확한 브레이크아웃 셋업 미감지" + describe price structure.
- trend: bullish if upside breakout confirmed, bearish if downside confirmed, neutral if approaching/no breakout.
<!-- PROMPT_DIGEST:END -->
