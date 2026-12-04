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
token_cost: 1331
digest_hash: "583bfde1"
digest_text_hash: "7e784594"
---

## Overview

MACD 대순환 분석은 세 쌍의 EMA 차이로 구성된 3개의 MACD 값과 그 시그널 크로스를 이용해 현재 스테이지를 식별하고 스테이지 전환을 예측하는 전략이다.

The system is composed of four elements:

1. **Chart EMAs**: Short = EMA(9), Mid = EMA(21), Long = EMA(60)
2. **MACD(상)**: EMA(9) − EMA(21) → 시그널 데드크로스 = Stage 2 진입, 골든크로스 = Stage 5 진입
3. **MACD(중)**: EMA(9) − EMA(60) → 시그널 데드크로스 = Stage 3 진입, 골든크로스 = Stage 6 진입
4. **MACD(하)**: EMA(21) − EMA(60) → 시그널 데드크로스 = Stage 4 진입, 골든크로스 = Stage 1 진입

**Data Source Rule (mandatory)**:

The `## Indicator State (computed)` section already carries a precomputed `MACD cycle (EMA9/21/60): upper …, middle …, lower …; stage N` line — cite `upper`/`middle`/`lower`/`stage` directly from it; never compute them yourself from EMA readings. `upper`/`middle`/`lower` are, by definition, the differences below (kept here as reference for what the line means, not as a formula to apply):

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
| Stage 1 → 2 | MACD(상) dead-crosses its signal (then crosses zero) |
| Stage 2 → 3 | MACD(중) dead-crosses its signal (then crosses zero) |
| Stage 3 → 4 | MACD(하) dead-crosses its signal (then crosses zero) |
| Stage 4 → 5 | MACD(상) golden-crosses its signal (then crosses zero) |
| Stage 5 → 6 | MACD(중) golden-crosses its signal (then crosses zero) |
| Stage 6 → 1 | MACD(하) golden-crosses its signal (then crosses zero) |

Forward cycle: 1 → 2 → 3 → 4 → 5 → 6 → 1

Reverse cycles occur when a stage reverts to the previous stage:
- Uptrend reverse (Stage 1 → 2 → 1): pullback within uptrend — Long EMA still rising
- Downtrend reverse (Stage 4 → 5 → 4): temporary bounce within downtrend — Long EMA still declining

---

## Stage Identification

**Step 1 — Read the precomputed values**:

Read `upper`, `middle`, `lower`, and `stage` directly from the `MACD cycle (EMA9/21/60): upper …, middle …, lower …; stage N` line in `## Indicator State (computed)`. Do not compute MACD(상/중/하) from EMA readings yourself.

**Step 2 — Confirm stage against the table**:

Cross-check the cited `stage N` against the sign pattern (+/−) of the cited `upper`/`middle`/`lower` values in the table above — this is reading, not deriving. If two adjacent values have opposite signs and one is very close to zero, a stage transition is in progress.

**Step 3 — Assess transition imminence**:

Using the CITED `upper`/`middle`/`lower` values, note which one is approaching zero from its current side — this indicates an imminent EMA crossover (stage change). The closer a cited value is to zero relative to its recent range, the nearer the stage transition.

**Step 4 — Confirm with MACD(12,26,9)**:

The provided MACD(12,26,9) serves as a proxy for MACD(중) momentum:
- Histogram > 0 and growing: MACD(중) momentum is rising — bullish for current stage
- Histogram > 0 and shrinking: MACD(중) momentum is weakening — Stage 6→1 transition or Stage 2→3 risk
- Histogram < 0 and growing (more negative): bearish momentum building
- Histogram < 0 and shrinking (approaching zero): potential Stage 4→5 or Stage 3→4 imminent

---

## Signal Interpretation

**Long Entry Timing (3 levels)**:

- **Normal (본매매)**: Stage 6: MACD(상) > 0, MACD(중) > 0, MACD(하) < 0, all three trending upward (toward their respective zero crossings), MACD(12,26,9) histogram positive and expanding
- **Early (조기)**: Stage 5: MACD(상) just turned positive, MACD(중) approaching zero from below
- **Advance (선발대)**: Late Stage 4: MACD(하) approaching zero from below (shrinking negative value), MACD(12,26,9) histogram bottoming; small position only

**Reverse Cycle Interpretation**:

- Uptrend reverse (Stage 1 → 2 → 1): MACD(상) dips briefly negative then recovers — buying opportunity if MACD(중) and MACD(하) remain clearly positive
- Downtrend reverse (Stage 4 → 5 → 4): MACD(상) briefly turns positive then drops — selling opportunity if MACD(중) and MACD(하) remain clearly negative

---

## Confidence Weight Rationale

confidence_weight: 0.55 — Simple MA-crossover edges vanished out of sample after 1986 (Sullivan, Timmermann & White 1999) — use as a regime description, not a timing edge. The MACD cycle is an EMA-crossover framework, so the same caution applies; in addition, the three signal lines (for MACD(상/중/하)) are not individually computable — transition timing is inferred from MACD value proximity to zero and the MACD(12,26,9) histogram proxy.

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

**Data source check**: Confirm you are citing `upper`/`middle`/`lower`/`stage` from the `MACD cycle (EMA9/21/60): …` line in `## Indicator State (computed)` — never computing MACD(상/중/하) from `- EMA:` yourself, and never using `- MA:` (SMA) values.

Add an entry to skillResults with the following fields:

- **skillName**: Must be exactly `"MACD 대순환 분석"`
- **trend**: Set to `"bullish"` for Stages 1/5/6, `"bearish"` for Stages 2/3/4, `"neutral"` for transition zones where a cited value is near zero with mixed signs
- **summary**: A comprehensive Korean-language summary that must include:
  1. **MACD values**: Report MACD(상)/MACD(중)/MACD(하) using the `upper`/`middle`/`lower` values cited from the `MACD cycle` line — never a self-computed EMA difference
  2. **Current stage**: The `stage N` cited directly from the `MACD cycle` line, with its description
  3. **Stage confirmation**: Whether EMA ordering matches the expected pattern for the cited stage
  4. **Transition risk**: Which MACD (if any) is closest to zero, and what stage transition this signals
  5. **MACD(12,26,9) momentum proxy**: Histogram value and direction as confirmation of MACD(중) behavior
  6. **EMA(60) slope**: Rising, flat, or declining — determines forward vs. reverse cycle
  7. **Entry timing**: Whether a Normal/Early/Advance long entry condition is met, or explicitly state none is present. Do not include short entry signals.

Add an entry to skillSignals with skillName: `"MACD 대순환 분석"`. The signals array should include:

- If a stage transition has recently occurred or is imminent (any MACD near zero): type `"skill"`, strength `"moderate"`, description in Korean describing which MACD is crossing zero and what stage transition this implies (e.g. "MACD(상)가 제로선에 다가가고 있어요. Stage 1→2 전환 위험이 있어요")
- If an entry timing condition is met: type `"skill"`, strength `"strong"` for Normal / `"moderate"` for Early / `"weak"` for Advance, description in Korean describing the signal

<!-- PROMPT_DIGEST:START -->
MACD 대순환 분석 (confidence_weight 0.55)
Identify 6-stage cycle by CITING (not computing) `## Indicator State (computed)`'s `MACD cycle (EMA9/21/60): upper …, middle …, lower …; stage N` line, plus signal crosses.
Simple MA-crossover edges vanished out of sample after 1986 (Sullivan, Timmermann & White 1999) — use as a regime description, not a timing edge.

### DATA SOURCE RULE (mandatory)
Cite `upper`/`middle`/`lower`/`stage` from the `MACD cycle` line in `## Indicator State (computed)` — never compute MACD(상/중/하) from `- EMA:` yourself, and never use `- MA:` (that's for 이동평균선 대순환 only). Short=EMA(9), Mid=EMA(21), Long=EMA(60) — the periods the cited line is built from. (Definitions for reference only: 상=EMA9−EMA21, 중=EMA9−EMA60, 하=EMA21−EMA60, do not apply these formulas yourself.)
System also provides MACD(12,26,9) as supplementary; its histogram (MACD line − Signal line) = momentum proxy for MACD(중) direction (uses EMA12/EMA26, not exact match).
Signal-line entry mapping: MACD(상) dead-cross=Stage2 entry / golden=Stage5; MACD(중) dead=Stage3 / golden=Stage6; MACD(하) dead=Stage4 / golden=Stage1.

### Stage table (Stage | 상 | 중 | 하 | EMA order)
1 Stable Uptrend | + | + | + | Short>Mid>Long
2 Decline Transition 1 | − | + | + | Mid>Short>Long
3 Decline Transition 2 | − | − | + | Mid>Long>Short
4 Stable Downtrend | − | − | − | Long>Mid>Short
5 Rise Transition 1 | + | − | − | Long>Short>Mid
6 Rise Transition 2 | + | + | − | Short>Long>Mid
Sign derivation: 상>0 when EMA9>EMA21; 중>0 when EMA9>EMA60; 하>0 when EMA21>EMA60.
Transitions occur when a MACD crosses zero (its two EMAs cross); each MACD's signal-line cross precedes the zero cross (early warning): S1→2 상 dead-crosses signal; S2→3 중 dead; S3→4 하 dead; S4→5 상 golden; S5→6 중 golden; S6→1 하 golden.
Forward cycle 1→2→3→4→5→6→1. Reverse: uptrend reverse (S1→2→1, Long EMA still rising = pullback); downtrend reverse (S4→5→4, Long EMA still declining = temp bounce).

### Stage identification steps
1. Read upper/middle/lower/stage from the cited `MACD cycle` line — never compute from `- EMA:` values.
2. Confirm cited stage against sign pattern (+/−) of the cited values; if two adjacent values have opposite signs and one is very close to zero → transition in progress.
3. Transition imminence: among the CITED values, note which is approaching zero from its current side = imminent EMA crossover; closer to zero relative to recent range = transition nearer.
4. Confirm with MACD(12,26,9) as MACD(중) momentum proxy: hist>0 growing = 중 momentum rising (bullish for stage); hist>0 shrinking = weakening (S6→1 or S2→3 risk); hist<0 growing (more negative) = bearish building; hist<0 shrinking (toward zero) = potential S4→5 or S3→4 imminent.

### Signal interpretation — Long Entry Timing (3 levels; LONG only, no short entries)
Normal (본매매): Stage 6: 상>0, 중>0, 하<0, all three trending up toward their zero crossings, MACD(12,26,9) histogram positive and expanding.
Early (조기): Stage 5: 상 just turned positive, 중 approaching zero from below.
Advance (선발대): late Stage 4: 하 approaching zero from below (shrinking negative), MACD(12,26,9) histogram bottoming; small position only.
Reverse cycle: uptrend reverse (S1→2→1): 상 dips briefly negative then recovers → buy opportunity if 중 and 하 remain clearly positive. Downtrend reverse (S4→5→4): 상 briefly positive then drops → sell opportunity if 중 and 하 remain clearly negative.

### Confidence
Increase: EMA(60) slope aligns with stage direction; MACDs clearly +/− (not near zero); MACD(12,26,9) histogram confirms momentum; volume expands during transitions.
Decrease: any MACD near zero (stage-switching noise); rapid consecutive reversals; sharp gaps distorting EMAs; single-timeframe without multi-TF confirmation.
Caveats: the three signal lines (9-EMA of each MACD) can't be individually computed — imminence inferred from MACD proximity to zero, not direct signal cross. In sideways markets all three converge near zero — extra skepticism when any MACD magnitude small vs recent price range. Gaps (earnings/news) distort EMA order. EMA periods (9,21,60) are system defaults, may differ from original cycle theory.

### AI instructions
Data source check: confirm citing upper/middle/lower/stage from the `MACD cycle` line, NOT computing from `- EMA:`, NOT using `- MA:`. Add skillResults entry:
- skillName: exactly "MACD 대순환 분석"
- trend: "bullish" for Stages 1/5/6, "bearish" for 2/3/4, "neutral" for transition zones (a cited value near zero, mixed signs)
- summary (Korean) must include: (1) cited 상/중/하 (upper/middle/lower) values with signs — never self-computed; (2) cited Stage N + description; (3) stage confirmation — EMA ordering matches expected; (4) transition risk — which cited value closest to zero + what transition; (5) MACD(12,26,9) histogram value+direction; (6) EMA(60) slope (rising/flat/declining → forward vs reverse cycle); (7) entry timing — Normal/Early/Advance met or none (no short signals).
Add skillSignals entry, skillName "MACD 대순환 분석":
- stage transition recent/imminent (any MACD near zero): type "skill", strength "moderate", Korean description of which MACD crossing zero + implied transition (e.g. "MACD(상)가 제로선에 다가가고 있어요. Stage 1→2 전환 위험이 있어요").
- entry timing met: type "skill", strength "strong" Normal / "moderate" Early / "weak" Advance, Korean description.
<!-- PROMPT_DIGEST:END -->
