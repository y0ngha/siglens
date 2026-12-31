---
name: 원형바닥
description: 점진적으로 U자 형태를 그리며 바닥을 형성하는 장기 강세 반전 패턴
type: pattern
category: reversal_bullish
pattern: rounding_bottom
indicators: []
confidence_weight: 0.8
display:
  chart:
    show: true
    type: line
    color: "#26a69a"
    label: "림 저항선"
gating:
  tier: gated
  signal_kind: event
  triggers: [rounding_bottom]
token_cost: 1095
digest_hash: "642d6f25"
digest_text_hash: "44b2ed99"
---

## Detection Criteria

- Price must form a gradual, rounded U-shape over an extended period — not a V-shaped bottom or a flat base.
- The pattern consists of three phases: gradual decline (left side), stabilization (bottom), and gradual rise (right side). The transition between phases should be smooth, not abrupt.
- The left rim and right rim should be at approximately similar price levels (within 5%). The right rim reaching the left rim level completes the visual "saucer" shape.
- Volume should follow a U-shaped pattern as well: declining during the left side, reaching a minimum at the bottom, and gradually increasing during the right side.
- On daily bars the pattern typically forms over several months to years. That is a daily-chart figure: on other timeframes count bars, and never downgrade a listed candidate for missing a calendar duration.
- The pattern requires a minimum of 30 bars for structural validity, but reliable formations typically span 50+ bars.
- The pattern is confirmed when price closes above the lip — the higher of the two rims — with increased volume. Bulkowski uses the left peak; the printed breakout level is the higher rim, so follow that.
- Engine rule: Pivots are confirmed swings: a swing counts once price reverses 1.5 ATR from it, measured with the ATR of the bar that confirms it, so a confirmed pivot never moves when bars are added, and no bar is both a swing high and a swing low. A quadratic curve fitted to the closes between two confirmed swing-high rims (rims at least 30 bars apart, counted inclusively, within 5% of each other in price AND at most 25% of the depth apart, depth measured from the lower rim). No bar between the rims may go above the lower rim by more than 0.25 ATR once price has left the rims (the other rim's own leg is not counted). The curve must open upward with its vertex in the middle half of the span (25%–75%), where the actual lowest bar must also lie, explain at least 60% of the closes' variance (R² ≥ 0.6), and have at least 40% of the closes in the bottom third of the saucer's depth (a U, not a V). Depth (from the lower rim to the saucer bottom) is at least 2.5× ATR and a minimum share of price (0.5% on 5–30 minute, 1% on 1–4 hour, 3% on daily, 6% on weekly bars); the right rim must be no more than max(20 bars, half the span) before the last bar. Unlike a cup, the rim match stays at 5% (a looser match turned W-shaped bases into rounding bottoms) and no prior advance is required.

## Confidence Weight Rationale

confidence_weight: 0.8 — Bulkowski (thepatternsite.com/roundb.html, bull market): performance rank 7 of 39, break-even failure rate 4%, 65% meet the price target. Weight: failure ≤ 10% → 0.8. Its gradual formation reflects a slow shift from distribution to accumulation. The extended formation period introduces timing challenges (the pattern may take months to complete, and early identification can be premature), so wait for the rim breakout before treating it as complete. A prior downtrend is not required: Bulkowski finds price "trends upward to the pattern 67% of the time (that is, 67% act as continuation patterns)."

Factors that increase confidence:
- Formation period of 60+ bars
- Volume follows a clear U-shape matching the price pattern
- Smooth, gradual curves without sharp moves
- Breakout above the rim with significant volume increase

Factors that decrease confidence:
- V-shaped bottom rather than gradual U-shape
- No volume U-shape (flat or erratic volume)
- Sharp moves within the pattern (disrupting the rounded shape)

## Key Signals

- **Volume U-shape**: This is the most important confirmation signal. Volume should mirror the price pattern — declining as the left side forms, reaching its lowest point at the bottom, and gradually increasing as the right side develops. This volume pattern reflects the shift from distribution to accumulation.
- **Gradual slope transition**: The rate of decline should gradually slow, reach zero at the bottom, and then gradually accelerate upward. Abrupt transitions suggest different pattern dynamics.
- **Rim breakout with volume surge**: A close above the lip (the higher rim) accompanied by a notable volume increase confirms the pattern. The rim serves as the resistance/neckline level.
- **Time symmetry**: The left and right sides of the saucer should be roughly equal in duration. Asymmetry is acceptable but significant lopsidedness reduces pattern reliability.
- **Sector or market rotation**: Rounding Bottoms often coincide with sector rotation — smart money gradually accumulating during a period when the broader market or sector is out of favor.

## False Positive Conditions

- **V-shaped recovery**: A sharp, rapid bounce from the low is not a Rounding Bottom. The gradual, rounded shape is essential — it reflects patient accumulation, not panic buying or short covering.
- **No volume confirmation**: If volume does not follow the U-shape — particularly if volume does not increase during the right side — the accumulation thesis is weakened.
- **Sharp disruptions**: If the rounded shape is interrupted by sharp moves (gaps, spikes, or sharp selloffs), the pattern's gradual sentiment shift thesis is compromised.

## Entry/Exit Considerations

- **Pattern geometry (for the `geometry` field)**: `breakoutLevel` = the lip — the higher of the two rim highs (the breakout level); `extremeLevel` = the saucer bottom (the lowest low between the rims); `direction` = 'up'; `invalidationLevel` = the most recent confirmed swing low after the saucer bottom, or the bottom itself when none (the saucer bottom is a wider alternative stop). Copy these values from `## Chart Pattern Candidates (computed)` only when this pattern instance is listed there (set its Candidate id as candidateId); when it is not listed, describe it in `summary` only, never as a patternSummaries entry — only listed patterns carry levels and targets, and a detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or risk/reward ratio yourself — the app derives those from `geometry` and appends them to keyPrices (측정 목표가, 보수 목표가(50%)).
- **Stop-loss reference level**: The most recent trough within the right side of the saucer, or the bottom of the saucer for a wider stop, serves as the invalidation level.
- **Target reliability**: Bulkowski (roundb.html): 65% reach the measure-rule target — do not treat it as a minimum expectation.
- **Patience**: The pattern's long formation period means confirmation can take months. Early positioning before rim breakout carries higher risk.

Note: These are analytical reference points for technical analysis, not trading recommendations.

## AI Analysis Instructions

When this pattern is detected, include the following in the analysis response:

- **keyPrices**: Include the left rim price, right rim price (the higher rim is the breakout level), and the bottom price.
- **patternSummaries**: Describe the printed status (`forming`: the last close is not beyond the breakout level and no close after the pattern's last confirmed point went past it by more than 0.25 ATR; `broken`: the last close is beyond it; `failed breakout`: a close after the pattern's last confirmed point went past it by more than 0.25 ATR and the last close is back inside, so the break is unconfirmed); every swing point of a listed candidate is already confirmed, so never describe one as still in progress. Add the saucer depth as a percentage of the rim price, the formation duration, the symmetry between left and right sides, and the shape assessment (smooth U vs irregular).
- **Volume context**: State whether volume follows the expected U-shape — declining on the left side, minimum at the bottom, and increasing on the right side. Note the volume level at the breakout relative to the average. Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- **Completion status**: State whether the lip is unbroken, broken by a close, or broken and then lost again; both rims are already in place.
- **geometry**: For a listed pattern instance (with a Candidate id), fill `patternSummaries[].geometry` = `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the Entry/Exit Considerations definition above. An unlisted pattern is described in `summary` only; a detected:false entry has `geometry` and `candidateId` null. Never state a computed measured target, conservative target, or risk:reward ratio yourself — the app derives those from `geometry`.

<!-- PROMPT_DIGEST:START -->
원형바닥 (Rounding Bottom / Saucer) — long-term bullish reversal (Bulkowski's study (literature, US stocks; not measured by SIGLENS, so describe it in words: never quote its percentages, call them a probability or restate them as a ratio such as 50% or 반반): top-ranked, failures very rare, most met target). Often coincides with sector/market rotation into the stock.

### Detection
- Gradual rounded U-shape over extended period — NOT V-shaped bottom nor flat base.
- Three phases: gradual decline (left), stabilization (bottom), gradual rise (right); smooth transitions, not abrupt.
- Left rim & right rim at ~similar price levels (within 5%). Right rim reaching left-rim level completes the saucer.
- Volume follows U-shape: declining left, minimum at bottom, gradually increasing right.
- Minimum 30 bars, reliable formations 50+ bars. Months–years is a daily-chart figure: on other timeframes count bars, and never downgrade a listed candidate for missing a calendar duration.
- Confirmed when price CLOSES above the lip (the higher of the two rims) with increased volume.
- Engine: pivots = confirmed swings (1.5 ATR reversal measured with the confirming bar's ATR; fixed once confirmed; one pivot per bar); quadratic fit on the closes between two confirmed swing-high rims (≥30 bars apart, counted inclusively, within 5% AND ≤25% of the depth apart), no bar between above the lower rim by >0.25 ATR (the other rim's own leg excluded), both the fitted vertex and the actual lowest bar in the middle half of the span, R² ≥ 0.6, ≥40% of closes in the bottom third (U not V), depth from the lower rim ≥2.5× ATR and ≥0.5% (5–30 min) / 1% (1–4 h) / 3% (daily) / 6% (weekly) of price (a listed candidate already meets these), right rim ≤ max(20 bars, half the span) before the last bar.

### Grading
- Increase: formation of 60+ bars; clear volume U-shape; smooth curves without sharp moves; rim breakout with significant volume.
- Decrease: V-shape not U; flat/erratic volume; sharp moves within pattern.
- Prior trend: not required — Bulkowski roundb.html: price usually trends UP into the pattern (most act as continuations).
- Volume U-shape is the MOST important confirmation (distribution→accumulation).
- Left & right sides roughly equal duration (time symmetry); large lopsidedness reduces reliability.

### False positives
- V-shaped rapid bounce (not patient accumulation).
- No volume increase on right side → accumulation thesis weak.
- Sharp disruptions (gaps/spikes/selloffs) break the gradual thesis.

### Geometry (do not calculate targets)
`geometry` = { breakoutLevel: the lip (the higher of the two rim highs), extremeLevel: the saucer bottom (lowest low between the rims), direction: 'up', invalidationLevel: the most recent confirmed swing low after the bottom (the bottom itself when none) }. Copy from `## Chart Pattern Candidates (computed)` only when this instance is listed there (with its Candidate id); when not listed, describe it in `summary` only, never as a patternSummaries entry. A detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or R:R yourself — the app derives them from `geometry` into keyPrices (측정 목표가, 보수 목표가(50%)).

### Output
- keyPrices: left rim, right rim, bottom (all printed; the higher rim is the breakout level).
- patternSummaries: status as printed: `forming` = the last close is not beyond the breakout level and no close after the pattern's last confirmed point went past it by more than 0.25 ATR / `broken` = the last close is beyond it / `failed breakout` = a close after the pattern's last confirmed point went past it by more than 0.25 ATR and the last close is back inside (unconfirmed). Every swing point of a listed candidate is already confirmed: never say one is still in progress. Add saucer depth as % of rim; formation duration; left/right symmetry; shape (smooth U vs irregular).
- Volume context: whether volume follows U-shape (decline left, min bottom, increase right). Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- geometry: `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the definition above — never a computed target or R:R; only for a listed instance, else `geometry` and `candidateId` null.
- trend: bullish when confirmed.
<!-- PROMPT_DIGEST:END -->
