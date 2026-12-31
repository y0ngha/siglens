---
name: 이중바닥
description: 두 개의 저점이 거의 같은 가격 수준에서 형성되는 상승 반전 신호
type: pattern
category: reversal_bullish
pattern: double_bottom
indicators: []
confidence_weight: 0.7
display:
  chart:
    show: true
    type: line
    color: "#26a69a"
    label: "넥라인"
gating:
  tier: gated
  signal_kind: event
  triggers: [double_bottom]
token_cost: 1003
digest_hash: "32247c27"
digest_text_hash: "a6f8aab2"
---

## Detection Criteria

- Two distinct troughs must form at approximately the same price level, within 3% of each other.
- A clear peak (neckline) must exist between the two troughs. Height (average trough to neckline): at least 2.5 ATR and at least 0.5% (5–30 minute), 1% (1–4 hour), 3% (daily) or 6% (weekly) of price. A listed candidate already meets this, so it is not rejected as too shallow.
- The two troughs must be separated by a minimum of 10 bars to distinguish the pattern from short-term noise.
- The closer the two trough prices are to each other, the higher the pattern reliability.
- The pattern is confirmed when price closes above the neckline (the peak between the two troughs).
- Engine rule: Pivots are confirmed swings: a swing counts once price reverses 1.5 ATR from it, measured with the ATR of the bar that confirms it, so a confirmed pivot never moves when bars are added, and no bar is both a swing high and a swing low. The troughs are the last two confirmed swing lows (a trough still in progress is not one); their prices differ by no more than min(1 ATR, 3% of their average price), they are at least 10 bars apart, and no bar between the first and the last goes beyond the matched troughs by more than 0.25 ATR. The neckline is the highest confirmed peak between them, and it must sit in the middle half of the span (at least 25% of the first-to-last distance from either trough) — a peak right after the first trough followed by a slow climb to the second is a leg, not two bottoms. The pattern height (average trough to neckline) must be at least 2.5 ATR and a minimum share of price (0.5% on 5–30 minute, 1% on 1–4 hour, 3% on daily, 6% on weekly bars). If the peaks between the run of equal lows clearly fall toward them (the line through the first and last of them moves down 1.5 ATR or more) it is a descending triangle, not a double bottom. The last trough must be no more than max(20 bars, half the first-to-last span) before the last bar — an older pattern is not listed.

## Confidence Weight Rationale

confidence_weight: 0.7 — Bulkowski (thepatternsite.com/aadb.html, aedb.html, eadb.html, eedb.html, bull market) splits double bottoms into four Adam/Eve variants: break-even failure rates 16% (Adam & Adam), 12% (Adam & Eve), 12% (Eve & Adam), 12% (Eve & Eve); performance ranks 26, 17, 20, 5 of 39; 65–73% meet the price target. Weight: median variant failure rate 12% → 0.7. Its two-trough structure is simpler than Head and Shoulders, so volume confirmation and a decisive neckline close matter.

Factors that increase confidence:
- Trough prices within 1% of each other
- Lighter volume on the second trough than on the first
- Neckline break with volume surge
- Sufficient spacing between troughs (> 15 bars)

Factors that decrease confidence:
- Trough prices differing by more than 2.5%
- Pattern forming in a narrow trading range

## Key Signals

- **Quieter second trough**: Volume is usually higher on the first trough (Bulkowski, aadb.html, aedb.html, eedb.html), so a quieter second trough is normal — selling is drying up — and not a warning. The confirmation is rising volume on the rally and on the neckline break.
- **Neckline break with volume**: A close above the neckline accompanied by increased volume confirms the bullish reversal. Low-volume breaks are less reliable.
- **RSI divergence**: An RSI bullish divergence confirms the pattern only when the prompt prints it in the `### Divergences` list of ## Chart Overlay Candidates (computed). The engine lists RSI divergences only, so never infer one by eye from RSI, MACD, Stochastic or volume.
- **Successful retest**: After the neckline break, a pullback that holds above the neckline level strengthens the bullish case.

## False Positive Conditions

- **Downtrend continuation**: In a strong downtrend, two troughs at similar levels may simply represent a pause before further decline. Examine the broader trend context.
- **Troughs too close together (< 10 bars)**: When troughs form within a very short timeframe, the pattern may just be short-term volatility rather than a structural reversal signal.
- **Premature neckline break**: A within-bar wick above the neckline without a closing break is not confirmation.

## Entry/Exit Considerations

- **Pattern geometry (for the `geometry` field)**: `breakoutLevel` = the neckline price (the highest confirmed peak between the troughs; both troughs must be confirmed swing lows, so a second trough still in progress is not a listed candidate); `extremeLevel` = the average of the two trough prices; `direction` = 'up'; `invalidationLevel` = the lower of the two troughs (a close below it negates the pattern). Copy these values from `## Chart Pattern Candidates (computed)` only when this pattern instance is listed there (set its Candidate id as candidateId); when it is not listed, describe it in `summary` only, never as a patternSummaries entry — only listed patterns carry levels and targets, and a detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or risk/reward ratio yourself — the app derives those from `geometry` and appends them to keyPrices (측정 목표가, 보수 목표가(50%)).
- **Stop-loss reference level**: The lower of the two troughs serves as the invalidation level. A close below this level negates the bullish pattern.
- **Time symmetry**: Patterns where the two troughs are roughly equidistant in time from the neckline tend to be more reliable.

Note: These are analytical reference points for technical analysis, not trading recommendations.

## AI Analysis Instructions

When this pattern is detected, include the following in the analysis response:

- **keyPrices**: Include both trough prices and the neckline price level.
- **patternSummaries**: Describe the printed status (`forming`: the last close is not beyond the breakout level and no close after the pattern's last confirmed point went past it by more than 0.25 ATR; `broken`: the last close is beyond it; `failed breakout`: a close after the pattern's last confirmed point went past it by more than 0.25 ATR and the last close is back inside, so the break is unconfirmed); every swing point of a listed candidate is already confirmed, so never describe one as still in progress. Add the price difference percentage between the two troughs, and spacing between them.
- **Volume context**: State whether volume behavior confirms the pattern (lighter volume on the second trough is normal; look for a volume increase on the neckline break). Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- **Completion status**: State whether the neckline is unbroken, broken by a close, or broken and then lost again; the structure itself is already complete.
- **geometry**: For a listed pattern instance (with a Candidate id), fill `patternSummaries[].geometry` = `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the Entry/Exit Considerations definition above. An unlisted pattern is described in `summary` only; a detected:false entry has `geometry` and `candidateId` null. Never state a computed measured target, conservative target, or risk:reward ratio yourself — the app derives those from `geometry`.

<!-- PROMPT_DIGEST:START -->
### Double Bottom (bullish reversal)

Geometry:
- Two distinct troughs at ~same price, within 3% of each other (closer = more reliable).
- Clear peak (neckline) between troughs. Height (trough average → neckline): at least 2.5 ATR and at least 0.5% (5–30 min), 1% (1–4 h), 3% (daily) or 6% (weekly) of price. A listed candidate already meets this; do not reject it as too shallow.
- Troughs separated by minimum 10 bars.
- Confirmed: close ABOVE neckline (the peak between troughs).
- Engine: pivots = confirmed swings (1.5 ATR reversal measured with the confirming bar's ATR; fixed once confirmed; one pivot per bar); last two confirmed swing lows; price difference ≤ min(1 ATR, 3% of average price); troughs ≥10 bars apart; no bar between them beyond the matched troughs by >0.25 ATR; neckline = highest confirmed peak between them, in the middle half of the span (≥25% of the distance from either trough); height ≥2.5 ATR and the price-share minimum; rejected if the peaks above the equal lows clearly fall (≥1.5 ATR, = triangle); last trough ≤ max(20 bars, half the span) before the last bar.

Literature — Bulkowski's study (literature, US stocks; not measured by SIGLENS, so describe it in words: never quote its percentages, call them a probability or restate them as a ratio such as 50% or 반반) (Adam/Eve double-bottom pages): failures uncommon, ranks from near the top to the middle, most met target.
- Increase: trough prices within 1%, lighter volume on second trough, neckline break with volume surge, spacing > 15 bars.
- Decrease: troughs differ > 2.5%, pattern in narrow range.

Signals: volume is usually higher on the first trough; a quieter second trough is normal (selling drying up), not a warning. The confirmation is rising volume on the rally and the neckline break; an RSI bullish divergence printed under `### Divergences` strengthens it (never infer one by eye from RSI, MACD, Stochastic or volume); successful retest holds above neckline.

False positives / invalidation:
- Strong downtrend: two troughs may be a pause before further decline — check trend context.
- Troughs < 10 bars apart = short-term noise.
- Within-bar wick above neckline without close = not confirmed.

### Geometry (do not calculate targets)
`geometry` = { breakoutLevel: the neckline price (the highest confirmed peak between the extremes), extremeLevel: the average of the two trough prices, direction: 'up', invalidationLevel: the lower of the two troughs (a close below it negates the pattern) }. Copy from `## Chart Pattern Candidates (computed)` only when this instance is listed there (with its Candidate id); when not listed, describe it in `summary` only, never as a patternSummaries entry. A detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or R:R yourself — the app derives them from `geometry` into keyPrices (측정 목표가, 보수 목표가(50%)).

Output:
- keyPrices: both trough prices, neckline price.
- patternSummaries: status as printed: `forming` = the last close is not beyond the breakout level and no close after the pattern's last confirmed point went past it by more than 0.25 ATR / `broken` = the last close is beyond it / `failed breakout` = a close after the pattern's last confirmed point went past it by more than 0.25 ATR and the last close is back inside (unconfirmed). Every swing point of a listed candidate is already confirmed: never say one is still in progress. Add price difference % between troughs, spacing.
- Volume context: lighter on the second trough is normal; look for an increase on the neckline break. Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- geometry: `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the definition above — never a computed target or R:R; only for a listed instance, else `geometry` and `candidateId` null.
- Include analytical-reference (not trading-recommendation) framing.
<!-- PROMPT_DIGEST:END -->
