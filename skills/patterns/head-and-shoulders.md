---
name: 헤드앤숄더
description: 세 개의 고점 중 가운데가 가장 높은 형태로 하락 반전 신호
type: pattern
category: reversal_bearish
pattern: head_and_shoulders
indicators: []
confidence_weight: 0.75
display:
  chart:
    show: true
    type: line
    color: "#ef5350"
    label: "넥라인"
gating:
  tier: gated
  signal_kind: event
  triggers: [head_and_shoulders]
token_cost: 1234
digest_hash: "2d693900"
digest_text_hash: "3ffbd68a"
---

## Detection Criteria

- Three distinct peaks must be present: left shoulder, head (center), and right shoulder.
- The head must be the highest peak, clearly exceeding both shoulders.
- Left and right shoulder highs must be within 5% of each other in price.
- The neckline is drawn by connecting the two troughs between the three peaks.
- A neckline slope closer to horizontal increases pattern reliability.
- The textbook figure spans at least 20 bars from left shoulder to right shoulder for structural validity; the engine lists a candidate from 15 bars (looser than the textbook figure so a compact figure is not missed), so grade a 15-19 bar figure lower.
- Height (head to neckline): at least 2.5 ATR and at least 0.5% (5–30 minute), 1% (1–4 hour), 3% (daily) or 6% (weekly) of price. A listed candidate already meets this, so it is not rejected as too shallow.
- Engine rule: Pivots are confirmed swings: a swing counts once price reverses 1.5 ATR from it, measured with the ATR of the bar that confirms it, so a confirmed pivot never moves when bars are added, and no bar is both a swing high and a swing low. Five consecutive confirmed swing pivots (shoulder high, trough, head high, trough, shoulder high), each on its own bar, spanning at least 15 bars from left to right shoulder, with the head clearing both shoulders by at least 1 ATR and the two shoulders within 5% of the higher shoulder's price. The neckline is the line through the two troughs (containing the bars between them within 0.25 ATR) and may slope, but it may not move 1.5 ATR or more with the prior trend (a neckline rising that far is just the trend's own rising lows, not an H&S). Both shoulders must stand at least 1 ATR on the pattern's side of the neckline, and from the second trough to the right shoulder no close may go through the neckline by more than 0.25 ATR (that would be a rebound after the break, not a shoulder). The head must top its move: a prior uptrend (a ≥2 ATR close change over the 20 bars before the left shoulder) leads into the left shoulder, and no bar from 20 bars before the left shoulder to the right shoulder goes beyond the head by more than 0.25 ATR. The pattern height is measured from the neckline at the head's bar and must be at least 2.5 ATR and a minimum share of price (0.5% on 5–30 minute, 1% on 1–4 hour, 3% on daily, 6% on weekly bars). The right shoulder may be up to 2 confirmed pivots old, so the pattern stays listed while price works through the neckline. The chart draws the neckline solid between the two troughs and dashed on to the break bar (the first close beyond it, else the last bar), where the printed breakout level is read.

## Confidence Weight Rationale

confidence_weight: 0.75 — Bulkowski (thepatternsite.com/hst.html, bull market): performance rank 9 of 36, break-even failure rate 19%, 51% meet the price target. Weight: failure 11–20% → 0.7, +0.05 for independent academic support (Savin, Weller & Zvingelis 2007: the pattern had power to predict excess returns, but a stand-alone strategy showed little or no profit). Its three-peak structure with a defined neckline provides clear, objective detection criteria; volume confirmation on the neckline break still matters.

Factors that increase confidence:
- Near-horizontal neckline (slope < 2%)
- Symmetric shoulders (price difference < 3%)
- Volume confirmation on neckline break
- Pattern duration > 30 bars

Factors that decrease confidence:
- Steeply sloped neckline (slope > 5%)
- No volume decline on right shoulder
- Pattern forming within a strong uptrend with no prior resistance

## Key Signals

- **Right shoulder volume decline**: Volume during right shoulder formation should be noticeably lower than during left shoulder and head formation. This indicates weakening buying pressure.
- **Neckline break with volume surge**: A decisive close below the neckline accompanied by above-average volume confirms the pattern. A break on low volume may indicate a false breakdown.
- **Retest of neckline as resistance**: After the initial break, price often retests the neckline from below. Failure to reclaim the neckline reinforces the bearish signal.
- **RSI divergence**: An RSI bearish divergence confirms the pattern only when the prompt prints it in the `### Divergences` list of ## Chart Overlay Candidates (computed). The engine lists RSI divergences only, so never infer one by eye from RSI, MACD, Stochastic or volume.

## False Positive Conditions

- **Trending market pullback**: In a strong uptrend, a temporary three-peak pullback may resemble H&S but is merely a consolidation. Check if the broader trend context supports reversal.
- **Premature neckline break**: A brief within-bar break below the neckline that immediately reverses (wick only, no close below) is not a confirmed break.
- **Low-volume pattern formation**: If the entire pattern forms on declining volume without a volume surge on the neckline break, the signal is unreliable.

## Entry/Exit Considerations

- **Pattern geometry (for the `geometry` field)**: `breakoutLevel` = the sloped neckline's value at the break bar (the first close below it; the last bar while it has not broken) — the neckline is a line through the two troughs, not necessarily a horizontal level; `extremeLevel` = the breakout level plus the pattern height (the head's distance from the neckline measured at the head's own bar — equal to the head price only for a flat neckline); `direction` = 'down'; `invalidationLevel` = the right shoulder high (a close above it negates the pattern). Copy these values from `## Chart Pattern Candidates (computed)` only when this pattern instance is listed there (set its Candidate id as candidateId); when it is not listed, describe it in `summary` only, never as a patternSummaries entry — only listed patterns carry levels and targets, and a detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or risk/reward ratio yourself — the app derives those from `geometry` and appends them to keyPrices (측정 목표가, 보수 목표가(50%)).
- **Stop-loss reference level**: The right shoulder high serves as the invalidation level. A close above this level negates the bearish pattern.
- **Time factor**: Patterns that take longer to form (> 40 bars) tend to produce larger projected moves.

Note: These are analytical reference points for technical analysis, not trading recommendations.

## AI Analysis Instructions

When this pattern is detected, include the following in the analysis response:

- **keyPrices**: Include the neckline price level, head price, left shoulder price, and right shoulder price.
- **patternSummaries**: Describe the printed status (`forming`: the last close is not beyond the breakout level and no close after the pattern's last confirmed point went past it by more than 0.25 ATR; `broken`: the last close is beyond it; `failed breakout`: a close after the pattern's last confirmed point went past it by more than 0.25 ATR and the last close is back inside, so the break is unconfirmed); every swing point of a listed candidate is already confirmed, so never describe one as still in progress. Add the neckline slope direction, and shoulder symmetry assessment.
- **Volume context**: State whether volume behavior confirms or contradicts the pattern (declining volume on right shoulder, volume surge on break). Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- **Completion status**: State whether the neckline is unbroken, broken by a close, or broken and then lost again; the structure itself is already complete.
- **geometry**: For a listed pattern instance (with a Candidate id), fill `patternSummaries[].geometry` = `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the Entry/Exit Considerations definition above. An unlisted pattern is described in `summary` only; a detected:false entry has `geometry` and `candidateId` null. Never state a computed measured target, conservative target, or risk:reward ratio yourself — the app derives those from `geometry`.

<!-- PROMPT_DIGEST:START -->
헤드앤숄더 (Head & Shoulders) — bearish reversal (Bulkowski's study (literature, US stocks; not measured by SIGLENS, so describe it in words: never quote its percentages, call them a probability or restate them as a ratio such as 50% or 반반): highly ranked, failures uncommon, target met inconsistently; Savin et al. 2007: predictive power, but little or no profit from a stand-alone strategy). Three peaks: left shoulder, head (center), right shoulder.

### Detection
- Head must be highest peak, clearly above both shoulders.
- Left & right shoulder highs within 5% of each other in price.
- Neckline = line connecting the two troughs between the three peaks.
- Near-horizontal neckline → higher reliability.
- Textbook: ≥20 bars from left to right shoulder; the engine lists from 15 bars (looser), so grade a 15-19 bar figure lower.
- Height (head → neckline): at least 2.5 ATR and at least 0.5% (5–30 min), 1% (1–4 h), 3% (daily) or 6% (weekly) of price. A listed candidate already meets this; do not reject it as too shallow.
- Engine: pivots = confirmed swings (1.5 ATR reversal measured with the confirming bar's ATR; fixed once confirmed; one pivot per bar); five consecutive confirmed pivots (shoulder, trough, head, trough, shoulder) each on its own bar, ≥15 bars left to right shoulder, head clears both shoulders by ≥1 ATR, shoulders within 5% of the higher shoulder's price; neckline through the two troughs (bars within 0.25 ATR), may slope but not ≥1.5 ATR with the prior trend; both shoulders ≥1 ATR on the pattern side of the neckline and no close through the neckline (>0.25 ATR) from the second trough to the right shoulder; prior uptrend (≥2 ATR over 20 bars) into the left shoulder and no bar from 20 bars before it to the right shoulder beyond the head (>0.25 ATR); height measured from the neckline at the head, ≥2.5 ATR and the price-share minimum; right shoulder may be up to 2 confirmed pivots old; neckline drawn dashed on to the break bar.

### Grading
- Increase: near-horizontal neckline (slope <2%); symmetric shoulders (price diff <3%); volume confirmation on neckline break; duration >30 bars.
- Decrease: steep neckline (slope >5%); no volume decline on right shoulder; forming in strong uptrend with no prior resistance.
- Right shoulder volume should be noticeably LOWER than left shoulder and head (weakening buying).
- Divergence: an RSI bearish divergence printed under `### Divergences` strengthens it (never infer one by eye from RSI, MACD, Stochastic or volume).

### Confirmation / invalidation
- Confirmed by decisive CLOSE below neckline on above-average volume. Low-volume break may be false.
- Retest: price often retests neckline from below; failure to reclaim it reinforces bearish signal.
- Invalidation: close ABOVE right shoulder high negates the pattern (stop reference).
- Wick-only within-bar break with no close below = not confirmed.

### False positives (do NOT classify as H&S)
- Three-peak pullback within a strong uptrend that is mere consolidation.
- Entire pattern on declining volume with no break-volume surge.

### Geometry (do not calculate targets)
`geometry` = { breakoutLevel: the sloped neckline's value at the break bar (the last bar while unbroken), extremeLevel: breakout plus the pattern height (the head's distance from the neckline at the head's bar), direction: 'down', invalidationLevel: the right shoulder high (a close above it negates the pattern) }. Copy from `## Chart Pattern Candidates (computed)` only when this instance is listed there (with its Candidate id); when not listed, describe it in `summary` only, never as a patternSummaries entry. A detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or R:R yourself — the app derives them from `geometry` into keyPrices (측정 목표가, 보수 목표가(50%)).

### Output
- keyPrices: neckline, head, left shoulder, right shoulder prices.
- patternSummaries: status as printed: `forming` = the last close is not beyond the breakout level and no close after the pattern's last confirmed point went past it by more than 0.25 ATR / `broken` = the last close is beyond it / `failed breakout` = a close after the pattern's last confirmed point went past it by more than 0.25 ATR and the last close is back inside (unconfirmed). Every swing point of a listed candidate is already confirmed: never say one is still in progress. Add neckline slope direction, shoulder symmetry.
- Volume context: whether volume confirms (declining right-shoulder volume, break surge) or contradicts. Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- geometry: `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the definition above — never a computed target or R:R; only for a listed instance, else `geometry` and `candidateId` null.
- trend: bearish when pattern confirmed.
<!-- PROMPT_DIGEST:END -->
