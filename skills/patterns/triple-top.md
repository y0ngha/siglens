---
name: 삼중천장
description: 세 개의 고점이 거의 같은 가격 수준에서 형성되는 하락 반전 신호
type: pattern
category: reversal_bearish
pattern: triple_top
indicators: []
confidence_weight: 0.6
display:
  chart:
    show: true
    type: line
    color: "#ef5350"
    label: "넥라인"
gating:
  tier: gated
  signal_kind: event
  triggers: [triple_top]
token_cost: 1172
digest_hash: "f963ad88"
digest_text_hash: "40f8a235"
---

## Detection Criteria

- Three distinct peaks must form at approximately the same price level, within min(1 ATR, 3% of price) of each other.
- Two clear troughs must exist between the three peaks; the lowest one sets the horizontal neckline.
- Each peak must be separated by a meaningful retracement. Height (average peak to neckline): at least 2.5 ATR and at least 0.5% (5–30 minute), 1% (1–4 hour), 3% (daily) or 6% (weekly) of price. A listed candidate already meets this, so it is not rejected as too shallow.
- The three peaks must span a minimum of 20 bars to ensure structural validity — Triple Top requires more time to form than Double Top.
- The closer the three peak prices are to each other, the higher the pattern reliability.
- The pattern is confirmed when price closes below the neckline (a horizontal level at the lowest confirmed trough between the peaks).
- Engine rule: Pivots are confirmed swings: a swing counts once price reverses 1.5 ATR from it, measured with the ATR of the bar that confirms it, so a confirmed pivot never moves when bars are added, and no bar is both a swing high and a swing low. The peaks are the last three confirmed swing highs (a peak still in progress is not one); the spread between the highest and lowest of the three is at most min(1 ATR, 3% of their average price), each consecutive pair is at least 10 bars apart, and no bar between the first and the last goes beyond the matched peaks by more than 0.25 ATR. The neckline is the lowest confirmed trough between them. The pattern height (average peak to neckline) must be at least 2.5 ATR and a minimum share of price (0.5% on 5–30 minute, 1% on 1–4 hour, 3% on daily, 6% on weekly bars). If the troughs between the run of equal highs clearly rise toward them (the line through the first and last of them moves up 1.5 ATR or more) it is an ascending triangle, not a triple top. The last peak must be no more than max(20 bars, half the first-to-last span) before the last bar — an older pattern is not listed.

## Confidence Weight Rationale

confidence_weight: 0.6 — Bulkowski (thepatternsite.com/tt.html, bull market): performance rank 24 of 36, break-even failure rate 25%, only 49% meet the price target — "performance toward the bottom of the list." Weight: failure 21–30% → 0.6, the same as Double Top. A third failed test of resistance adds structure but not measured reliability; volume behavior and a decisive neckline close still decide.

Factors that increase confidence:
- All three peak prices within 1.5% of each other
- Volume progressively declining on each successive peak
- Neckline break with volume surge
- Pattern duration > 30 bars
- Clear volume decline on the third peak compared to the first

Factors that decrease confidence:
- No progressive volume decline across peaks
- Pattern forming in a choppy, directionless market
- Third peak significantly lower than first two (may indicate gradual downtrend instead)

## Key Signals

- **Progressive volume decline**: Volume should decrease on each successive peak. The third peak should show the lowest volume, indicating exhausted buying pressure after three failed attempts to break resistance.
- **Neckline break with volume**: A close below the neckline accompanied by increased volume confirms the bearish reversal. The neckline is a horizontal level at the lowest confirmed trough between the peaks.
- **RSI divergence**: An RSI bearish divergence confirms the pattern only when the prompt prints it in the `### Divergences` list of ## Chart Overlay Candidates (computed). The engine lists RSI divergences only, so never infer one by eye from RSI, MACD, Stochastic or volume.
- **Failed retest**: After the neckline break, a retest that fails to reclaim the neckline level strengthens the bearish case.
- **Third peak weakness**: The third peak showing noticeably weaker momentum (shorter time at the high, quicker rejection) reinforces the pattern.

## False Positive Conditions

- **Strong uptrend consolidation**: In a powerful uptrend, three peaks at similar levels may represent extended consolidation (a rectangle pattern) rather than a reversal. Check the broader trend context and volume behavior.
- **No volume decline**: If volume remains consistent or increases across the three peaks, buying pressure has not weakened and the pattern may resolve upward as a rectangle breakout.
- **Insufficient time between peaks**: If the three peaks form too quickly (< 20 bars total), the structure may be noise rather than a meaningful reversal pattern.
- **Ascending peaks**: If each successive peak is notably higher than the previous one (> 3% difference), this is a rising channel, not a Triple Top.
- **Premature neckline break**: A within-bar wick below the neckline without a closing break is not confirmation. Wait for a decisive close below.
- **Confusion with Head and Shoulders**: If the middle peak is significantly higher than the other two, the pattern is Head and Shoulders, not Triple Top. All three peaks must be at approximately the same level.

## Entry/Exit Considerations

- **Pattern geometry (for the `geometry` field)**: `breakoutLevel` = the neckline price (the lowest confirmed trough between the peaks; all three peaks must be confirmed swing highs); `extremeLevel` = the average of the three peak prices; `direction` = 'down'; `invalidationLevel` = the highest of the three peaks (a close above it negates the pattern). Copy these values from `## Chart Pattern Candidates (computed)` only when this pattern instance is listed there (set its Candidate id as candidateId); when it is not listed, describe it in `summary` only, never as a patternSummaries entry — only listed patterns carry levels and targets, and a detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or risk/reward ratio yourself — the app derives those from `geometry` and appends them to keyPrices (측정 목표가, 보수 목표가(50%)).
- **Stop-loss reference level**: The highest of the three peaks serves as the invalidation level. A close above this level negates the bearish pattern.
- **Time factor**: Triple Tops that take longer to form (> 40 bars) tend to produce larger projected moves due to greater distribution.

Note: These are analytical reference points for technical analysis, not trading recommendations.

## AI Analysis Instructions

When this pattern is detected, include the following in the analysis response:

- **keyPrices**: Include all three peak prices and the neckline price level (the lowest confirmed trough between them).
- **patternSummaries**: Describe the printed status (`forming`: the last close is not beyond the breakout level and no close after the pattern's last confirmed point went past it by more than 0.25 ATR; `broken`: the last close is beyond it; `failed breakout`: a close after the pattern's last confirmed point went past it by more than 0.25 ATR and the last close is back inside, so the break is unconfirmed); every swing point of a listed candidate is already confirmed, so never describe one as still in progress. Add the price difference percentage among the three peaks, the spacing between them, and how it differs from Double Top or Head and Shoulders.
- **Volume context**: State whether volume behavior confirms the pattern (progressive decline across peaks, volume surge on neckline break). Note volume comparison between each successive peak. Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- **Completion status**: State whether the neckline is unbroken, broken by a close, or broken and then lost again; the structure itself is already complete.
- **geometry**: For a listed pattern instance (with a Candidate id), fill `patternSummaries[].geometry` = `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the Entry/Exit Considerations definition above. An unlisted pattern is described in `summary` only; a detected:false entry has `geometry` and `candidateId` null. Never state a computed measured target, conservative target, or risk:reward ratio yourself — the app derives those from `geometry`.

<!-- PROMPT_DIGEST:START -->
삼중천장 (Triple Top) — bearish reversal (Bulkowski's study (literature, US stocks; not measured by SIGLENS, so describe it in words: never quote its percentages, call them a probability or restate them as a ratio such as 50% or 반반): below-average rank, failures in a minority of cases, target met inconsistently). Three peaks at ~equal resistance; neckline = a horizontal level at the lowest confirmed trough between the peaks.

### Detection
- Three distinct peaks at ~same price, within min(1 ATR, 3% of price) of each other.
- Two clear troughs between the peaks; the lowest one sets the neckline.
- Each peak separated by a meaningful retracement. Height (peak average → neckline): at least 2.5 ATR and at least 0.5% (5–30 min), 1% (1–4 h), 3% (daily) or 6% (weekly) of price. A listed candidate already meets this; do not reject it as too shallow.
- Three peaks span minimum 20 bars (needs more time than Double Top).
- Closer peak prices → higher reliability.
- Confirmed when price CLOSES below neckline.
- Engine: pivots = confirmed swings (1.5 ATR reversal measured with the confirming bar's ATR; fixed once confirmed; one pivot per bar); last three confirmed swing highs; spread ≤ min(1 ATR, 3% of average price); consecutive peaks ≥10 bars apart; no bar between them beyond the matched peaks by >0.25 ATR; neckline = lowest confirmed trough between them; height ≥2.5 ATR and the price-share minimum; rejected if the troughs under the equal highs clearly rise (≥1.5 ATR, = triangle); last peak ≤ max(20 bars, half the span) before the last bar.

### Grading
- Increase: all three peaks within 1.5% of each other; progressive volume decline on each successive peak; neckline break with volume surge; duration >30 bars; clear volume decline on third peak vs first.
- Decrease: no progressive volume decline; choppy/directionless market; third peak significantly lower than first two (gradual downtrend instead).
- Ideal: volume decreases on each successive peak; third peak lowest volume (exhausted buying after three failed resistance tests).
- An RSI bearish divergence printed under `### Divergences` strengthens it (never infer one by eye from RSI, MACD, Stochastic or volume).
- Third peak weakness (shorter time at high, quicker rejection) reinforces pattern.
- Failed retest that cannot reclaim neckline strengthens bearish case.

### False positives
- Powerful uptrend: three similar peaks may be extended consolidation (rectangle), not reversal.
- Volume consistent/increasing across peaks → buying not weakened, may resolve up as rectangle breakout.
- Peaks form too quickly (<20 bars total) → likely noise.
- Each peak notably higher than previous (>3%) → rising channel, not Triple Top.
- Within-bar wick below neckline without closing break = not confirmed.
- Middle peak significantly HIGHER than the other two → Head & Shoulders, not Triple Top.

### Geometry (do not calculate targets)
`geometry` = { breakoutLevel: the neckline price (the lowest confirmed trough between the extremes), extremeLevel: the average of the three peak prices, direction: 'down', invalidationLevel: the highest of the three peaks (a close above it negates the pattern) }. Copy from `## Chart Pattern Candidates (computed)` only when this instance is listed there (with its Candidate id); when not listed, describe it in `summary` only, never as a patternSummaries entry. A detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or R:R yourself — the app derives them from `geometry` into keyPrices (측정 목표가, 보수 목표가(50%)).

### Output
- keyPrices: all three peak prices, neckline price.
- patternSummaries: status as printed: `forming` = the last close is not beyond the breakout level and no close after the pattern's last confirmed point went past it by more than 0.25 ATR / `broken` = the last close is beyond it / `failed breakout` = a close after the pattern's last confirmed point went past it by more than 0.25 ATR and the last close is back inside (unconfirmed). Every swing point of a listed candidate is already confirmed: never say one is still in progress. Add price-diff % among peaks; spacing; how it differs from Double Top or Head & Shoulders.
- Volume context: progressive decline across peaks; surge on break; compare successive peaks. Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- geometry: `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the definition above — never a computed target or R:R; only for a listed instance, else `geometry` and `candidateId` null.
- trend: bearish when confirmed.
<!-- PROMPT_DIGEST:END -->
