---
name: 역헤드앤숄더
description: 세 개의 저점 중 가운데가 가장 낮은 형태로 상승 반전 신호
type: pattern
category: reversal_bullish
pattern: inverse_head_and_shoulders
indicators: []
confidence_weight: 0.75
display:
  chart:
    show: true
    type: line
    color: "#26a69a"
    label: "넥라인"
gating:
  tier: gated
  signal_kind: event
  triggers: [inverse_head_and_shoulders]
token_cost: 1252
digest_hash: "9d62bb2c"
digest_text_hash: "33b28da6"
---

## Detection Criteria

- Three distinct troughs must be present: left shoulder, head (center), and right shoulder.
- The head must be the lowest trough, clearly below both shoulders.
- Left and right shoulder lows must be within 5% of each other in price.
- The neckline is drawn by connecting the two peaks between the three troughs.
- A neckline slope closer to horizontal increases pattern reliability.
- The textbook figure spans at least 20 bars from left shoulder to right shoulder for structural validity; the engine lists a candidate from 15 bars (looser than the textbook figure so a compact figure is not missed), so grade a 15-19 bar figure lower.
- Height (neckline to head): at least 2.5 ATR and at least 0.5% (5–30 minute), 1% (1–4 hour), 3% (daily) or 6% (weekly) of price. A listed candidate already meets this, so it is not rejected as too shallow.
- Engine rule: Pivots are confirmed swings: a swing counts once price reverses 1.5 ATR from it, measured with the ATR of the bar that confirms it, so a confirmed pivot never moves when bars are added, and no bar is both a swing high and a swing low. Five consecutive confirmed swing pivots (shoulder low, peak, head low, peak, shoulder low), each on its own bar, spanning at least 15 bars from left to right shoulder, with the head clearing both shoulders by at least 1 ATR and the two shoulders within 5% of the higher shoulder's price. The neckline is the line through the two peaks (containing the bars between them within 0.25 ATR) and may slope, but it may not move 1.5 ATR or more with the prior trend (a neckline falling that far is just the trend's own falling highs, not an H&S). Both shoulders must stand at least 1 ATR on the pattern's side of the neckline, and from the second peak to the right shoulder no close may go through the neckline by more than 0.25 ATR (that would be a rebound after the break, not a shoulder). The head must top its move: a prior downtrend (a ≥2 ATR close change over the 20 bars before the left shoulder) leads into the left shoulder, and no bar from 20 bars before the left shoulder to the right shoulder goes beyond the head by more than 0.25 ATR. The pattern height is measured from the neckline at the head's bar and must be at least 2.5 ATR and a minimum share of price (0.5% on 5–30 minute, 1% on 1–4 hour, 3% on daily, 6% on weekly bars). The right shoulder may be up to 2 confirmed pivots old, so the pattern stays listed while price works through the neckline. The chart draws the neckline solid between the two peaks and dashed on to the break bar (the first close beyond it, else the last bar), where the printed breakout level is read.

## Confidence Weight Rationale

confidence_weight: 0.75 — Bulkowski (thepatternsite.com/hsb.html, bull market): performance rank 13 of 39, break-even failure rate 11%, 71% meet the price target. Weight: failure 11–20% → 0.7, +0.05 for academic work on H&S (Savin, Weller & Zvingelis 2007), which is only indirect support: the paper does not discuss the inverse pattern, and a stand-alone strategy showed little or no profit. Its three-trough structure with a defined neckline provides clear, objective detection criteria; volume confirmation on the neckline break still matters.

Factors that increase confidence:
- Near-horizontal neckline (slope < 2%)
- Symmetric shoulders (price difference < 3%)
- Volume confirmation on neckline break
- Pattern duration > 30 bars

Factors that decrease confidence:
- Steeply sloped neckline (slope > 5%)
- Pattern forming within a strong downtrend with no prior support

## Key Signals

- **Right shoulder volume**: Bulkowski (thepatternsite.com/hsb.html) finds volume "highest on the left shoulder or head, diminished on the right shoulder" and trending downward 65% of the time — a quiet right shoulder is normal, not a warning. The buying confirmation to look for is the volume surge on the neckline break.
- **Neckline break with volume surge**: A decisive close above the neckline accompanied by above-average volume confirms the pattern. A break on low volume may indicate a false breakout.
- **Retest of neckline as support**: After the initial break, price often retests the neckline from above. Holding above the neckline reinforces the bullish signal.
- **RSI divergence**: An RSI bullish divergence confirms the pattern only when the prompt prints it in the `### Divergences` list of ## Chart Overlay Candidates (computed). The engine lists RSI divergences only, so never infer one by eye from RSI, MACD, Stochastic or volume.

## False Positive Conditions

- **Downtrend continuation bounce**: In a strong downtrend, a temporary three-trough bounce may resemble inverse H&S but is merely a consolidation before further decline. Check if the broader trend context supports reversal.
- **Premature neckline break**: A brief within-bar break above the neckline that immediately reverses (wick only, no close above) is not a confirmed break.
- **Declining volume throughout**: If volume continues to decline through the right shoulder and neckline break without any surge, the bullish signal lacks conviction.

## Entry/Exit Considerations

- **Pattern geometry (for the `geometry` field)**: `breakoutLevel` = the sloped neckline's value at the break bar (the first close above it; the last bar while it has not broken) — the neckline is a line through the two peaks, not necessarily a horizontal level; `extremeLevel` = the breakout level minus the pattern height (the head's distance from the neckline measured at the head's own bar — equal to the head price only for a flat neckline); `direction` = 'up'; `invalidationLevel` = the right shoulder low (a close below it negates the pattern). Copy these values from `## Chart Pattern Candidates (computed)` only when this pattern instance is listed there (set its Candidate id as candidateId); when it is not listed, describe it in `summary` only, never as a patternSummaries entry — only listed patterns carry levels and targets, and a detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or risk/reward ratio yourself — the app derives those from `geometry` and appends them to keyPrices (측정 목표가, 보수 목표가(50%)).
- **Stop-loss reference level**: The right shoulder low serves as the invalidation level. A close below this level negates the bullish pattern.
- **Time factor**: Patterns that take longer to form (> 40 bars) tend to produce larger projected moves.

Note: These are analytical reference points for technical analysis, not trading recommendations.

## AI Analysis Instructions

When this pattern is detected, include the following in the analysis response:

- **keyPrices**: Include the neckline price level, head price, left shoulder price, and right shoulder price.
- **patternSummaries**: Describe the printed status (`forming`: the last close is not beyond the breakout level and no close after the pattern's last confirmed point went past it by more than 0.25 ATR; `broken`: the last close is beyond it; `failed breakout`: a close after the pattern's last confirmed point went past it by more than 0.25 ATR and the last close is back inside, so the break is unconfirmed); every swing point of a listed candidate is already confirmed, so never describe one as still in progress. Add the neckline slope direction, and shoulder symmetry assessment.
- **Volume context**: State whether volume behavior confirms or contradicts the pattern (volume highest on the left shoulder or head and diminished on the right shoulder, volume surge on break). Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- **Completion status**: State whether the neckline is unbroken, broken by a close, or broken and then lost again; the structure itself is already complete.
- **geometry**: For a listed pattern instance (with a Candidate id), fill `patternSummaries[].geometry` = `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the Entry/Exit Considerations definition above. An unlisted pattern is described in `summary` only; a detected:false entry has `geometry` and `candidateId` null. Never state a computed measured target, conservative target, or risk:reward ratio yourself — the app derives those from `geometry`.

<!-- PROMPT_DIGEST:START -->
역헤드앤숄더 (Inverse Head & Shoulders) — bullish reversal (Bulkowski's study (literature, US stocks; not measured by SIGLENS, so describe it in words: never quote its percentages, call them a probability or restate them as a ratio such as 50% or 반반): highly ranked, failures uncommon, most met target). Three troughs: left shoulder, head (center), right shoulder.

### Detection
- Head must be lowest trough, clearly below both shoulders.
- Left & right shoulder lows within 5% of each other in price.
- Neckline = line connecting the two peaks between the three troughs.
- Near-horizontal neckline → higher reliability.
- Textbook: ≥20 bars from left to right shoulder; the engine lists from 15 bars (looser), so grade a 15-19 bar figure lower.
- Height (neckline → head): at least 2.5 ATR and at least 0.5% (5–30 min), 1% (1–4 h), 3% (daily) or 6% (weekly) of price. A listed candidate already meets this; do not reject it as too shallow.
- Engine: pivots = confirmed swings (1.5 ATR reversal measured with the confirming bar's ATR; fixed once confirmed; one pivot per bar); five consecutive confirmed pivots (shoulder, peak, head, peak, shoulder) each on its own bar, ≥15 bars left to right shoulder, head clears both shoulders by ≥1 ATR, shoulders within 5% of the higher shoulder's price; neckline through the two peaks (bars within 0.25 ATR), may slope but not ≥1.5 ATR with the prior trend; both shoulders ≥1 ATR on the pattern side of the neckline and no close through the neckline (>0.25 ATR) from the second peak to the right shoulder; prior downtrend (≥2 ATR over 20 bars) into the left shoulder and no bar from 20 bars before it to the right shoulder beyond the head (>0.25 ATR); height measured from the neckline at the head, ≥2.5 ATR and the price-share minimum; right shoulder may be up to 2 confirmed pivots old; neckline drawn dashed on to the break bar.

### Grading
- Increase: near-horizontal neckline (slope <2%); symmetric shoulders (price diff <3%); volume confirmation on neckline break; duration >30 bars.
- Decrease: steep neckline (slope >5%); forming in strong downtrend with no prior support.
- Volume: typically highest on left shoulder or head, diminished on right shoulder (Bulkowski hsb.html: volume usually trends down across the pattern) — quiet right shoulder is normal; the confirmation is the break-volume surge.
- Divergence: an RSI bullish divergence printed under `### Divergences` strengthens it (never infer one by eye from RSI, MACD, Stochastic or volume).

### Confirmation / invalidation
- Confirmed by decisive CLOSE above neckline on above-average volume. Low-volume break may be false.
- Retest: price often retests neckline from above; holding above it reinforces bullish signal.
- Invalidation: close BELOW right shoulder low negates the pattern (stop reference).
- Wick-only within-bar break with no close above = not confirmed.

### False positives (do NOT classify as inverse H&S)
- Three-trough bounce within a strong downtrend that is mere consolidation before further decline.
- Volume keeps declining through right shoulder & break with no surge (lacks conviction).

### Geometry (do not calculate targets)
`geometry` = { breakoutLevel: the sloped neckline's value at the break bar (the last bar while unbroken), extremeLevel: breakout minus the pattern height (the head's distance from the neckline at the head's bar), direction: 'up', invalidationLevel: the right shoulder low (a close below it negates the pattern) }. Copy from `## Chart Pattern Candidates (computed)` only when this instance is listed there (with its Candidate id); when not listed, describe it in `summary` only, never as a patternSummaries entry. A detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or R:R yourself — the app derives them from `geometry` into keyPrices (측정 목표가, 보수 목표가(50%)).

### Output
- keyPrices: neckline, head, left shoulder, right shoulder prices.
- patternSummaries: status as printed: `forming` = the last close is not beyond the breakout level and no close after the pattern's last confirmed point went past it by more than 0.25 ATR / `broken` = the last close is beyond it / `failed breakout` = a close after the pattern's last confirmed point went past it by more than 0.25 ATR and the last close is back inside (unconfirmed). Every swing point of a listed candidate is already confirmed: never say one is still in progress. Add neckline slope direction, shoulder symmetry.
- Volume context: whether volume confirms (highest on left shoulder/head, diminished right shoulder; break surge) or contradicts. Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- geometry: `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the definition above — never a computed target or R:R; only for a listed instance, else `geometry` and `candidateId` null.
- trend: bullish when pattern confirmed.
<!-- PROMPT_DIGEST:END -->
