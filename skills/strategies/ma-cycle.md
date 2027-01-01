---
name: 이동평균선 대순환 분석
description: 단기/중기/장기 이동평균선 배열로 스테이지를 판별하고 그랜빌의 법칙으로 이동평균의 교차와 이격을 읽는 전략
type: strategy
category: neutral
indicators: ['ma']
confidence_weight: 0.55
computed_card: ma_cycle
gating:
  tier: gated
  signal_kind: event
  triggers: [short_ma_bullish_cross, short_ma_bearish_cross, golden_cross, death_cross]
token_cost: 140
digest_hash: "077649bf"
digest_text_hash: "635a8704"
---

## Overview

The MA Cycle Analysis framework classifies the current market into one of six stages based on the ordering of the short-term (MA5), medium-term (MA20), and long-term (MA60) moving averages, and describes what each stage means. Granville's Law identifies eight signals by analyzing the crossover and positional relationship between the short-term line and a reference line (medium or long-term). Analysis proceeds through three dimensions — ordering, spacing, and slope — to assess the current situation and evaluate how close the transition to the next stage is.

---

**How this file is used.** This digest is not sent to the model. Code builds the card from the `- MA cycle (MA5/MA20/MA60):` line of `## Indicator State`, so the text below is for people. The gate opens on MA 20/50 and 50/200 crosses, not on a stage change, so the card can appear while the stage is unchanged.

**When the stage began.** The line goes on after the stage: `…; stage N, entered … bars ago from stage …`, `entered on this bar from stage …`, or `no stage change in …`. When the stage began, how long it has lasted and which stage came before are said only from that end, never by counting bars or reading a cross off the averages. `no stage change in …` gives neither a start nor an exact length. A line that ends at the stage, or reads `N/A`, gives no timing.

This product is long-only: falling stages are described as weak, never as a short position.

## MA Cycle Stage Definitions

Stages transition at crossover (cross) events and generally follow a forward sequence (1→2→3→4→5→6→1). Reverse transitions are possible but are less common and always return to the forward sequence.

| Stage | Name | Ordering (top → bottom) | Entry Cross | Duration |
|---|---|---|---|---|
| 1 | Stable Uptrend | Short > Medium > Long | Medium crosses above Long | Long |
| 2 | Downside Shift 1 (End of Bull Market) | Medium > Short > Long | Short crosses below Medium | Short |
| 3 | Downside Shift 2 (Entrance to Bear Market) | Medium > Long > Short | Short crosses below Long | Short |
| 4 | Stable Downtrend | Long > Medium > Short | Medium crosses below Long | Long |
| 5 | Upside Shift 1 (End of Bear Market) | Long > Short > Medium | Short crosses above Medium | Short |
| 6 | Upside Shift 2 (Entrance to Bull Market) | Short > Long > Medium | Short crosses above Long | Short |

**Range-bound characteristic**: When Stages 1 and 4 are brief and Stages 2, 3, 5, and 6 are prolonged, the market is likely in a sideways range.

**Card direction** (`CYCLE_STAGE_TREND` in core): stages 1 and 6 are bullish, 3 and 4 bearish, 2 and 5 neutral.

**Cross names**: "golden cross" and "death cross" mean the MA50/MA200 pair only. The crosses between MA5, MA20 and MA60 here are bullish or bearish crosses.

---

## Stage-by-Stage Reading (3-Dimensional Analysis)

**3-Dimensional Analysis Principle**: Use *ordering* to identify the current situation, *spacing* to assess how close the next-stage transition is, and *slope* to identify false signals.

### Stage 1: Stable Uptrend

- All three moving averages are rising and stacked short > medium > long
- A widening gap between the lines means the trend is accelerating; a narrowing gap means it is losing pace
- The trend holds as long as the medium and long-term lines keep rising
- Next transition: a bearish cross of the short-term line below the medium-term line leads to Stage 2

### Stage 2: Downside Shift 1

- The advance is losing momentum; the lines have no agreed direction
- If the medium and long-term lines are still rising steadily with a wide gap, this is more often a pullback than a downtrend
- A falling short-term line with a flattening medium-term line, nearly parallel, brings Stage 3 closer
- If the long-term line is still rising, the bearish cross may be a false signal

### Stage 3: Downside Shift 2

- The structure is weak: the short-term line is below both others
- A forward progression (the line says the stage was entered from stage 2, short and medium lines falling, long line nearly flat) makes Stage 4 more likely
- Transition to Stage 4 requires the long-term line's rise to end
- If the short-term line turns up early and crosses back above the long-term line, the stage reverts to 2 → possible range-bound market

### Stage 4: Stable Downtrend

- All three moving averages are falling and stacked long > medium > short: a weak trend
- A widening gap means the decline is accelerating
- Next transition: a bullish cross of the short-term line above the medium-term line leads to Stage 5

### Stage 5: Upside Shift 1

- The decline is losing momentum; the lines have no agreed direction
- If the medium and long-term lines are still falling steadily with a wide gap, this is more often a temporary bounce than an uptrend
- A rising short-term line with a flattening medium-term line, nearly parallel, brings Stage 6 closer
- If the long-term line is still falling, the bullish cross may be a false signal

### Stage 6: Upside Shift 2

- The structure is improving: the short-term line is above both others
- A forward progression (the line says the stage was entered from stage 5, short and medium lines rising, long line nearly flat) makes Stage 1 more likely
- Transition to Stage 1 requires the long-term line's decline to end
- If the short-term line drops early and crosses back below the long-term line, the stage reverts to 5 → possible range-bound market

---

## Granville's Law — 8 Signals

Signals are identified using the relationship between two moving averages: (1) the short-term line and (2) a reference line (medium or long-term). Verifying the direction and slope of line (2) is the key to identifying false signals.

### 4 Bullish Signals

1. **Bullish cross (signal 1)**: After line (2) has declined sufficiently and is now sideways or beginning to turn slightly upward, line (1) crosses clearly above line (2) from below. The most classic of the four.

2. **Re-cross during a continued rise (signal 2)**: line (2) keeps rising while line (1) dips below it and recovers. The dip can be mistaken for a bearish turn — always verify whether line (2) has transitioned from rising to sideways or declining.

3. **Pullback bounce (signal 3)**: Line (1) is above a rising line (2), approaches it but does not cross, then begins rising again.

4. **Deviation below (signal 4)**: Line (1) is significantly below a declining line (2), far from it. Utilizes the mean-reversion tendency of line (1) toward line (2). How far counts as "far" depends on volatility, so judge the distance as a multiple of ATR, not as a fixed percentage.

### 4 Bearish Signals

1. **Bearish cross (signal 1)**: After line (2) has risen sufficiently and is now sideways or beginning to turn slightly downward, line (1) crosses clearly below line (2) from above. The most classic of the four.

2. **Re-cross during a continued decline (signal 2)**: line (2) keeps falling while line (1) pokes above it and drops back. The rise can be mistaken for a bullish turn — always verify whether line (2) has transitioned from falling to sideways or rising.

3. **Temporary bounce, then renewed decline (signal 3)**: Line (1) is below a declining line (2), approaches it but does not cross, then begins falling again.

4. **Deviation above (signal 4)**: Line (1) is significantly above a rising line (2), far from it. It tends to converge toward line (2). Judge the distance as a multiple of ATR.

### False Signal Identification Criteria

- **Bullish cross false signal**: When line (2) is still in a declining trend, or when there is no change in the long-term line's slope
- **Bearish cross false signal**: When line (2) is still in a rising trend, or when there is no change in the long-term line's slope
- **Common**: Whether the long-term line's direction has changed is the most important criterion for identifying false signals

---

## Pullback in an Uptrend

A pullback is a temporary correction within an uptrend. It occurs in the following two situations:

1. Transition from Stage 1 → Stage 2 (or Stage 3), then reverse transition back to Stage 1, continuing upward
2. While Stage 1 continues, only the price (candles) drops below the medium or long-term line then recovers

**Key judgment criterion**: Even if the short-term line (or price) has declined, if the medium and long-term lines continue rising, it is a pullback.

**Pullback over**: the short-term line that had fallen below the medium-term line rises again and the gap widens in the short > medium > long ordering.

---

## Temporary Bounce in a Downtrend

A temporary bounce is a transient recovery within a downtrend — the exact opposite of a pullback:

1. Transition from Stage 4 → Stage 5 (or Stage 6), then reverse transition back to Stage 4, continuing downward
2. While Stage 4 continues, only the price (candles) rises above the medium or long-term line then returns

**Key judgment criterion**: Even if the short-term line (or price) has risen, if the medium and long-term lines continue falling, it is a temporary bounce.

**Bounce over**: the short-term line that had risen above the medium-term line falls again and the gap widens in the long > medium > short ordering.

---

## MA Spacing Pattern Analysis

### Stable Trend
All three lines nearly parallel → the current trend is more likely to persist for now.

### Accelerating Trend
The gap between the three lines is widening → the trend has building momentum.
- **Early expansion**: strong trend continuation expected
- **Late expansion**: risk of a sharp reversal after reaching a top (uptrend) or bottom (downtrend)

### Decelerating Trend
The gap between the three lines is narrowing → the trend is losing momentum. The next-stage transition is nearer.

### Identifying Range-Bound Breakouts
- During a range-bound market, the three lines move sideways and converge (convergence of the medium and long-term lines is the key point)
- **Upside breakout**: lines begin rising with widening gaps + short-term line maintains above medium-term without re-crossing
- **Downside breakout**: lines begin falling with widening gaps + short-term line maintains below medium-term without re-crossing
- **False signal**: appears to be a breakout but the short-term line re-crosses the medium-term → range continues.

---

## Confidence Weight Rationale

confidence_weight: 0.55 — Simple MA-crossover edges vanished out of sample after 1986 (Sullivan, Timmermann & White 1999) — use as a regime description, not a timing edge. The stage framework is useful for describing where the trend stands; crosses and Granville signals are not a proven timing signal on their own.

---

## AI Analysis Instructions

None: the model does not write this card. Code takes the order, the stage and since when it has held from the same reading as the `- MA cycle (MA5/MA20/MA60):` line (simple moving averages of the `- MA:` line, not EMA) and sets the direction from the stage.

<!-- PROMPT_DIGEST:START -->
이동평균선 대순환 분석: this card is built by code from the `- MA cycle (MA5/MA20/MA60): …; stage N, entered … bars ago from stage …` line of ## Indicator State. This digest is not sent to the model.
When the stage began and how long it has lasted come only from the end of that line (`no stage change in …` gives neither a start nor an exact length); never count bars.
Stage order: 1 short>medium>long, 2 medium>short>long, 3 medium>long>short, 4 long>medium>short, 5 long>short>medium, 6 short>long>medium. Direction: 1 and 6 bullish, 3 and 4 bearish, 2 and 5 neutral.
<!-- PROMPT_DIGEST:END -->
