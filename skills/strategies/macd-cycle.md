---
name: MACD 대순환 분석
description: 3개의 EMA 차이로 MACD(상/중/하)를 계산하고, 각 MACD의 부호 및 시그널 크로스를 통해 6단계 스테이지 순환을 분석하는 전략
type: strategy
category: neutral
indicators: ['macd', 'ema']
confidence_weight: 0.55
computed_card: macd_cycle
gating:
  tier: gated
  signal_kind: event
  triggers: [macd_bullish_cross, macd_bearish_cross]
token_cost: 145
digest_hash: "7a58a525"
digest_text_hash: "23a56abb"
---

## Overview

**How this file is used.** This digest is not sent to the model. Code builds the card from the `- MACD cycle (EMA9/21/60):` line of `## Indicator State`, so the text below is for people. The gate opens on MACD(12,26,9) signal crosses, not on a stage change.

**When the stage began.** The line goes on after the stage: `…; stage N, entered … bars ago from stage …`, `entered on this bar from stage …`, or `no stage change in …`. When the stage began, how long it has lasted and which stage came before are said only from that end, never by counting bars or judging from how close a value is to zero. `no stage change in …` gives neither a start nor an exact length. A line that ends at the stage, or reads `N/A`, gives no timing.

MACD 대순환 분석은 세 쌍의 EMA 차이로 구성된 3개의 MACD 값과 그 시그널 크로스를 이용해 현재 스테이지를 식별하고 스테이지 전환을 예측하는 전략이다.

The system is composed of four elements:

1. **Chart EMAs**: Short = EMA(9), Mid = EMA(21), Long = EMA(60)
2. **MACD(상)**: EMA(9) − EMA(21) → 시그널선 하향 교차 = Stage 2 진입, 상향 교차 = Stage 5 진입
3. **MACD(중)**: EMA(9) − EMA(60) → 시그널선 하향 교차 = Stage 3 진입, 상향 교차 = Stage 6 진입
4. **MACD(하)**: EMA(21) − EMA(60) → 시그널선 하향 교차 = Stage 4 진입, 상향 교차 = Stage 1 진입

**Data Source Rule (mandatory)**:

The `## Indicator State (computed)` section already carries a precomputed `MACD cycle (EMA9/21/60): upper …, middle …, lower …; stage N, entered … bars ago from stage …` line — cite `upper`/`middle`/`lower`/`stage` directly from it; never compute them yourself from EMA readings. `upper`/`middle`/`lower` are, by definition, the differences below (kept here as reference for what the line means, not as a formula to apply):

- **MACD(상)** ("upper") = EMA(9) − EMA(21)
- **MACD(중)** ("middle") = EMA(9) − EMA(60)
- **MACD(하)** ("lower") = EMA(21) − EMA(60)

Short-term = EMA(9), Mid-term = EMA(21), Long-term = EMA(60) — these are the periods the precomputed line is built from (not a `- MA:` / SMA-based line, which is for 이동평균선 대순환 분석 only).

The system also provides MACD(12,26,9) as a supplementary reference. Its histogram (= MACD line − Signal line) is used as a momentum proxy for MACD(중) direction.

---

## Stage Cycle Theory

The market cycles through six stages in a defined forward progression. Each stage is determined by the signs of the three computed MACD values, which directly correspond to EMA ordering:

| Stage | Description | MACD(상) | MACD(중) | MACD(하) | EMA Order |
|---|---|---|---|---|---|
| 1 | Stable Uptrend | **+** | **+** | **+** | Short > Mid > Long |
| 2 | Decline Transition 1 | **−** | **+** | **+** | Mid > Short > Long |
| 3 | Decline Transition 2 | **−** | **−** | **+** | Mid > Long > Short |
| 4 | Stable Downtrend | **−** | **−** | **−** | Long > Mid > Short |
| 5 | Rise Transition 1 | **+** | **−** | **−** | Long > Short > Mid |
| 6 | Rise Transition 2 | **+** | **+** | **−** | Short > Long > Mid |

**Sign derivation**:
- MACD(상) > 0 when EMA(9) > EMA(21)
- MACD(중) > 0 when EMA(9) > EMA(60)
- MACD(하) > 0 when EMA(21) > EMA(60)

**Stage transitions** occur when a MACD value crosses zero (= its two EMAs cross). Each MACD's signal line crossing precedes the zero crossing, providing an early warning:

| Transition | Trigger |
|---|---|
| Stage 1 → 2 | MACD(상) crosses below its signal (then crosses zero) |
| Stage 2 → 3 | MACD(중) crosses below its signal (then crosses zero) |
| Stage 3 → 4 | MACD(하) crosses below its signal (then crosses zero) |
| Stage 4 → 5 | MACD(상) crosses above its signal (then crosses zero) |
| Stage 5 → 6 | MACD(중) crosses above its signal (then crosses zero) |
| Stage 6 → 1 | MACD(하) crosses above its signal (then crosses zero) |

**Card direction** (`CYCLE_STAGE_TREND` in core): bullish for stages 1 and 6, bearish for 3 and 4, neutral for 2 and 5.

Forward cycle: 1 → 2 → 3 → 4 → 5 → 6 → 1

Reverse cycles occur when a stage reverts to the previous stage:
- Uptrend reverse (Stage 1 → 2 → 1): pullback within uptrend — Long EMA still rising
- Downtrend reverse (Stage 4 → 5 → 4): temporary bounce within downtrend — Long EMA still declining

---

## Stage Identification

**Step 1 — Read the precomputed values**:

Read `upper`, `middle`, `lower`, and `stage` directly from the `MACD cycle (EMA9/21/60): upper …, middle …, lower …; stage N, entered … bars ago from stage …` line in `## Indicator State (computed)`. Do not compute MACD(상/중/하) from EMA readings yourself.

**Step 2 — Confirm stage against the table**:

Cross-check the cited `stage N` against the sign pattern (+/−) of the cited `upper`/`middle`/`lower` values in the table above — this is reading, not deriving. If two adjacent values have opposite signs and one is very close to zero, the stage can change again soon. Whether it has just changed is said only from the end of the line.

**Step 3 — Assess transition imminence**:

Using the CITED `upper`/`middle`/`lower` values, note which one is approaching zero from its current side — this indicates an imminent EMA crossover (stage change). The closer a cited value is to zero relative to its recent range, the nearer the stage transition.

**Step 4 — Confirm with MACD(12,26,9)**:

The provided MACD(12,26,9) serves as a proxy for MACD(중) momentum:
- Histogram > 0 and growing: upward momentum is building
- Histogram > 0 and shrinking: upward momentum is fading (1→2 or 2→3 risk)
- Histogram < 0 and growing (more negative): downward momentum is building
- Histogram < 0 and shrinking (approaching zero): downward momentum is fading (possible 4→5 or 5→6)

---

## Signal Interpretation

**Three degrees of a turn upward**:

- **Established (본매매)**: Stage 6: MACD(상) > 0, MACD(중) > 0, MACD(하) < 0, all three trending upward (toward their respective zero crossings), MACD(12,26,9) histogram positive and expanding
- **Early (조기)**: Stage 5: MACD(상) positive, MACD(중) approaching zero from below (how recently the stage began is read from the end of the line)
- **Advance (선발대)**: Stage 4: MACD(상) approaching zero from below (shrinking negative value), MACD(12,26,9) histogram bottoming. The next crossing out of Stage 4 is MACD(상)

**Reverse Cycle Interpretation**:

- Uptrend reverse (Stage 1 → 2 → 1): MACD(상) dips briefly negative then recovers — a pullback as long as MACD(중) and MACD(하) remain clearly positive
- Downtrend reverse (Stage 4 → 5 → 4): MACD(상) briefly turns positive then drops — a temporary bounce as long as MACD(중) and MACD(하) remain clearly negative

---

## Confidence Weight Rationale

confidence_weight: 0.55 — Simple MA-crossover edges vanished out of sample after 1986 (Sullivan, Timmermann & White 1999) — use as a regime description, not a timing edge. The MACD cycle is an EMA-crossover framework, so the same caution applies; in addition, the three signal lines (for MACD(상/중/하)) are not individually computable — how near the next transition is can only be inferred from MACD value proximity to zero and the MACD(12,26,9) histogram proxy.

Factors that increase confidence:
- EMA(60) slope aligns with the current stage direction
- Computed MACD values are clearly positive or negative (not near zero)
- MACD(12,26,9) histogram confirms momentum in the stage direction
- Volume expands during stage transitions

Factors that decrease confidence:
- Any computed MACD is near zero — frequent stage switching noise
- Rapid consecutive stage reversals
- Sharp gap events distorting EMA values
- Single timeframe analysis without multi-timeframe confirmation

---

## Limitations and Caveats

- The three signal lines (9-period EMA of each MACD) cannot be individually computed from the available data. Transition imminence is inferred from how close each computed MACD is to zero, not from a direct signal crossover observation.
- MACD(12,26,9) uses EMA(12) and EMA(26), which differ from EMA(9) and EMA(60). It is a directional proxy for MACD(중) momentum, not an exact match.
- In sideways/ranging markets, all three computed MACDs converge near zero — treat signals with extra skepticism when any MACD magnitude is small relative to recent price range.
- Gap events (earnings, news) can temporarily distort EMA order without reflecting true trend changes.
- EMA periods (9, 21, 60) are the system defaults and may differ from the original cycle theory's recommended periods.

---

## AI Analysis Instructions

None: the model does not write this card. Code takes `upper`, `middle`, `lower`, the stage and since when it has held from the same reading as the `- MACD cycle (EMA9/21/60):` line (EMA differences, not the SMA-based `- MA:` line) and sets the direction from the stage.

<!-- PROMPT_DIGEST:START -->
MACD 대순환 분석: this card is built by code from the `- MACD cycle (EMA9/21/60): upper …, middle …, lower …; stage N, entered … bars ago from stage …` line of ## Indicator State. This digest is not sent to the model.
When the stage began and how long it has lasted come only from the end of that line (`no stage change in …` gives neither a start nor an exact length); never count bars.
upper = EMA9−EMA21, middle = EMA9−EMA60, lower = EMA21−EMA60. Signs (upper, middle, lower): 1 +++, 2 −++, 3 −−+, 4 −−−, 5 +−−, 6 ++−. Direction: 1 and 6 bullish, 3 and 4 bearish, 2 and 5 neutral.
<!-- PROMPT_DIGEST:END -->
