---
name: 컵앤핸들
description: U자형 바닥과 작은 하향 조정 후 상향 돌파하는 강세 연속 패턴
type: pattern
category: continuation_bullish
pattern: cup_and_handle
indicators: []
confidence_weight: 0.8
display:
  chart:
    show: true
    type: line
    color: "#26a69a"
    label: "핸들 저항선"
gating:
  tier: gated
  signal_kind: event
  triggers: [cup_and_handle]
token_cost: 1174
digest_hash: "00f7450c"
digest_text_hash: "8bcdd7b1"
---

## Detection Criteria

- A rounded U-shaped bottom (the cup) must be present — not a sharp V-shaped bottom. The cup should form gradually — on daily charts over at least 7 weeks (35 bars); the engine requires 30 bars from rim to rim on every timeframe.
- Percentage moves and week durations are daily-chart figures. On other timeframes count bars (cup at least 30 rim to rim, handle 5-20); never downgrade a listed candidate for missing a calendar duration or a percentage move.
- Cup depth: ideally a 12-33% decline from the left rim to the bottom on daily and weekly stock charts (O'Neil's rule); deeper cups are weaker. Report the depth as a percentage below the rim, not as a share of the prior advance, which the prompt does not print.
- After the cup right rim forms at approximately the same level as the left rim, a small downward consolidation (the handle) must form.
- The handle should retrace 5-15% from the cup rim and last 5-20 bars.
- The handle must form in the upper half of the cup — if the handle drops below the cup's midpoint, the pattern is invalidated.
- The left and right rims should stand near the same level: the textbook asks for 5%, the engine lists a cup up to 7% apart if the gap is at most 25% of the depth. A 5-7% gap lowers the grade only.
- The pattern is confirmed when price closes above the handle's upper resistance with significantly increased volume (50%+ above average).
- Engine rule: Pivots are confirmed swings: a swing counts once price reverses 1.5 ATR from it, measured with the ATR of the bar that confirms it, so a confirmed pivot never moves when bars are added, and no bar is both a swing high and a swing low. Both rims are confirmed swing highs at least 30 bars apart (inclusive) and within 7% of the higher rim's price (looser than the 5% textbook figure because a right rim often recovers short of the left), AND the rim gap is at most 25% of the cup depth measured from the lower rim (so a shallow base with a 6% rim gap is not a cup). No bar between the rims may go more than 0.25 ATR above the lower rim once price has left the rims (the higher rim's own leg is not counted), the depth from the lower rim must be at least 2.5 ATR and a minimum share of price (0.5% on 5–30 minute, 1% on 1–4 hour, 3% on daily, 6% on weekly bars), and at least 40% of the closes between the rims must sit in the bottom third of the depth (right rim down to the lowest low) — a U, not a V. The left rim must be the highest high of the bars before it over half the cup's width (price advanced into it, within 0.25 ATR), and the bottom must lie in the middle half of the rim-to-rim span by time (25%–75%). The right rim must be 5–20 bars before the last bar (the earliest right rim in that window, then the earliest left rim, that passes is used, so the cup does not jump to a later high); the handle low is the lowest confirmed swing low after the right rim and must be at or above the cup's midpoint (no more than 50% of the cup depth below the right rim). The pivots drawn run from the left rim to the handle low.

## Confidence Weight Rationale

confidence_weight: 0.8 — Bulkowski (thepatternsite.com/cup.html, bull market): performance rank 3 of 39, break-even failure rate 5%, 61% meet the price target. Weight: failure ≤ 10% → 0.8. Developed by William O'Neil as part of the CANSLIM strategy, it combines price structure with volume confirmation. The gradual U-shape of the cup indicates orderly accumulation, and the handle provides a final shake-out of weak holders before the advance resumes.

Factors that increase confidence:
- Cup forms a smooth, rounded U-shape (not V-shaped)
- Cup depth 12-33% below the left rim (daily and weekly stock charts)
- Handle retracement less than 10% from the rim
- Volume dramatically increases (50%+) on the handle breakout
- Handle forms in the upper third of the cup

Factors that decrease confidence:
- V-shaped bottom instead of U-shaped
- Cup clearly deeper than 33% below the left rim (daily and weekly stock charts)
- No volume surge on breakout
- Flat or declining volume during the breakout attempt

## Key Signals

- **Rounded cup shape**: The cup must form gradually with a rounded bottom, not a sharp V. A rounded shape indicates patient accumulation by institutional buyers. V-shaped bottoms suggest panic selling and recovery, which is a different dynamic.
- **Volume U-shape**: Volume should follow the cup shape — declining during the left side of the cup, reaching a minimum at the bottom, and gradually increasing during the right side. This mirrors the accumulation process.
- **Handle shake-out**: The handle represents a final shake-out of weak holders. Volume should decline during the handle formation, indicating lack of selling pressure.
- **Breakout volume surge**: The breakout above the handle resistance must be accompanied by at least a 50% increase in volume above the recent average. This confirms institutional buying.
- **Prior uptrend**: Cup and Handle is a continuation pattern — a meaningful uptrend should precede the cup. The engine only checks that the left rim tops the bars before it, and the prompt does not print the size of the prior advance, so do not grade on it.

## False Positive Conditions

- **V-shaped cup**: A sharp V-shaped recovery is not a valid cup; a listed candidate already passed the U-shape test. The V-shape indicates a different market dynamic (panic bounce) rather than the gradual accumulation that characterizes a true Cup and Handle. The rounded bottom is a key distinguishing feature.
- **No volume confirmation**: A breakout without a significant volume surge suggests insufficient institutional participation to sustain the advance.

## Entry/Exit Considerations

- **Pattern geometry (for the `geometry` field)**: `breakoutLevel` = the right rim's price (a confirmed swing high — the handle's resistance, the breakout level); `extremeLevel` = the cup bottom price (the lowest low between the rims); `direction` = 'up'; `invalidationLevel` = the handle low (the lowest confirmed swing low after the right rim, never deeper than the cup's midpoint; a close below it negates the pattern; the cup midpoint is a wider alternative stop). Copy these values from `## Chart Pattern Candidates (computed)` only when this pattern instance is listed there (set its Candidate id as candidateId); when it is not listed, describe it in `summary` only, never as a patternSummaries entry — only listed patterns carry levels and targets, and a detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or risk/reward ratio yourself — the app derives those from `geometry` and appends them to keyPrices (측정 목표가, 보수 목표가(50%)).
- **Stop-loss reference level**: The bottom of the handle serves as the primary invalidation level. A close below this negates the bullish pattern. For a wider stop, the cup's midpoint can be used.
- **Target reliability**: Bulkowski (cup.html): 61% reach the measure-rule target, and in his 1990–2024 sample of 300 cups 47% dropped substantially within two months of the breakout — do not treat the target as a minimum expectation.

Note: These are analytical reference points for technical analysis, not trading recommendations.

## AI Analysis Instructions

When this pattern is detected, include the following in the analysis response:

- **keyPrices**: Include the printed left rim, right rim (the breakout level), cup bottom and handle low prices.
- **patternSummaries**: Describe the printed status (`forming`: the last close is not beyond the breakout level and no close after the pattern's last confirmed point went past it by more than 0.25 ATR; `broken`: the last close is beyond it; `failed breakout`: a close after the pattern's last confirmed point went past it by more than 0.25 ATR and the last close is back inside, so the break is unconfirmed); every swing point of a listed candidate is already confirmed, so never describe one as still in progress. Add the cup depth as a percentage below the rim, the handle depth as a percentage of the cup, the cup shape assessment (U vs V), and the handle position within the cup (upper third or upper half).
- **Volume context**: State whether volume follows the expected U-shape during the cup, declines during the handle, and surges on the breakout. Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- **Completion status**: State whether the right rim is unbroken, broken by a close, or broken and then lost again; the cup and handle themselves are already complete.
- **geometry**: For a listed pattern instance (with a Candidate id), fill `patternSummaries[].geometry` = `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the Entry/Exit Considerations definition above. An unlisted pattern is described in `summary` only; a detected:false entry has `geometry` and `candidateId` null. Never state a computed measured target, conservative target, or risk:reward ratio yourself — the app derives those from `geometry`.

<!-- PROMPT_DIGEST:START -->
### Cup and Handle (bullish continuation)

Geometry:
- Cup: rounded U-shaped bottom (NOT sharp V). Forms gradually (daily charts: at least 7 weeks).
- Week durations and % moves here are daily-chart figures. On other timeframes count bars (cup ≥30 rim to rim, handle 5–20); never downgrade a listed candidate for missing a calendar duration or a % move.
- Cup depth: ideally a 12–33% decline from the left rim to the bottom on daily/weekly stock charts; deeper cups are weaker. Report depth as % below the rim, not as a share of the prior advance.
- Handle: small downward consolidation after right rim forms at ~left-rim level. Retrace 5–15% from cup rim, last 5–20 bars.
- Handle must form in UPPER HALF of cup; dropping below cup midpoint invalidates.
- Rims near the same level (textbook 5%; the engine lists up to 7% if the gap is ≤25% of the depth). A 5–7% gap lowers the grade only.
- Confirmed: close ABOVE handle's upper resistance with volume 50%+ above average.
- Engine: pivots = confirmed swings (1.5 ATR reversal measured with the confirming bar's ATR; fixed once confirmed; one pivot per bar); confirmed swing-high rims ≥30 bars apart (inclusive), within 7% of the higher rim AND rim gap ≤25% of the depth (from the lower rim); no bar between >0.25 ATR above the lower rim (the higher rim's own leg excluded); depth ≥2.5 ATR and ≥0.5% (5–30 min) / 1% (1–4 h) / 3% (daily) / 6% (weekly) of price (a listed candidate already meets these); ≥40% of closes in the bottom third of the depth (U not V); left rim = highest high of the bars before it over half the cup width; bottom in the middle half of the span (25–75%); right rim 5–20 bars before the last bar (earliest passing); handle low = lowest confirmed swing low after the right rim, at/above the cup midpoint (≤50% of the depth below the right rim).

Literature — Bulkowski's study (literature, US stocks; not measured by SIGLENS, so describe it in words: never quote its percentages, call them a probability or restate them as a ratio such as 50% or 반반): among his top-ranked patterns, failures very rare, most met target; O'Neil CANSLIM.
- Increase: smooth rounded U (not V), cup depth 12–33% below the left rim, handle retrace < 10% from rim, breakout volume +50%, handle in upper THIRD of cup.
- Decrease: V-shaped bottom, cup clearly deeper than that, no breakout volume surge, flat/declining breakout volume.

Volume profile: U-shaped through cup (declines left side → min at bottom → rises right side); declines during handle; surges 50%+ on breakout.

False positives / invalidation:
- V-shaped cup = invalid (panic bounce not accumulation); a listed candidate already passed the U-shape test.
- No volume surge on breakout.

### Geometry (do not calculate targets)
`geometry` = { breakoutLevel: the right rim's price (a confirmed swing high, the handle's resistance), extremeLevel: the cup bottom price (lowest low between the rims), direction: 'up', invalidationLevel: the handle low (the lowest confirmed swing low after the right rim, never deeper than the cup's midpoint; the cup midpoint is a wider alternative stop) }. Copy from `## Chart Pattern Candidates (computed)` only when this instance is listed there (with its Candidate id); when not listed, describe it in `summary` only, never as a patternSummaries entry. A detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or R:R yourself — the app derives them from `geometry` into keyPrices (측정 목표가, 보수 목표가(50%)).

Output:
- keyPrices: the printed left rim, right rim (the breakout level), cup bottom, handle low.
- patternSummaries: status as printed: `forming` = the last close is not beyond the breakout level and no close after the pattern's last confirmed point went past it by more than 0.25 ATR / `broken` = the last close is beyond it / `failed breakout` = a close after the pattern's last confirmed point went past it by more than 0.25 ATR and the last close is back inside (unconfirmed). Every swing point of a listed candidate is already confirmed: never say one is still in progress. Add cup depth % below the rim, handle depth % of cup, cup shape (U vs V), handle position (upper third / upper half).
- Volume context: U-shape in cup, decline in handle, surge on breakout. Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- geometry: `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the definition above — never a computed target or R:R; only for a listed instance, else `geometry` and `candidateId` null.
- Include analytical-reference (not trading-recommendation) framing.
<!-- PROMPT_DIGEST:END -->
