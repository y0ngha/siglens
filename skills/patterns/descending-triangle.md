---
name: 하락삼각형
description: 수평 지지선과 하락하는 저항 추세선이 수렴하는 패턴. 측정상 방향 중립에 가깝고(상방 53%) 지지선 종가 이탈 시에만 약세 확정
type: pattern
category: neutral
pattern: descending_triangle
indicators: []
confidence_weight: 0.55
display:
  chart:
    show: true
    type: line
    color: "#ef5350"
    label: "지지선"
gating:
  tier: gated
  signal_kind: event
  triggers: [descending_triangle]
token_cost: 1053
digest_hash: "0950ba95"
digest_text_hash: "e4912a47"
---

## Detection Criteria

- A horizontal support line must be present, with at least 2 touches at approximately the same price level (a touch lies within 0.35 ATR of a line that moves at most min(0.75 ATR, 1% of price) over the span).
- A descending resistance trendline must be present, connecting at least 2 progressively lower highs.
- Price must be converging within the triangle — the range between the falling resistance and the horizontal support narrows over time.
- The pattern requires a minimum of 15 bars for structural validity.
- The horizontal support must be clearly flat, distinguishing this from a symmetrical triangle.
- The descending trendline must show a clear downward slope with each successive high being meaningfully lower than the previous one.
- The pattern is confirmed when price closes below the horizontal support with increased volume.
- Engine rule: boundary lines through confirmed swing pivots — the best window of the last 8 down to 5 pivots (the one whose pivots touch their lines most often), grown back to at most 16 pivots while it stays the same pattern and keeps every touch — each line containing every bar of the pattern within 0.25 ATR (a pivot within 0.35 ATR of a line touches it), never a regression fit, and the two lines must interleave (each keeps at least 2 touches from the other line's first touch on). The upper line falls at least 1.5 ATR and the lower line is flat (moves no more than min(0.75 ATR, 1% of price) over the span) (a move in between is not drawn), each with at least 2 touches, and the end width is at most 0.7× the start width. Direction is fixed: down. Minimum 15 bars, and a height (width at the first touch) of at least 2.5 ATR and a minimum share of price (0.5% on 5–30 minute, 1% on 1–4 hour, 3% on daily, 6% on weekly bars). The chart draws each line solid from its first to its last confirmed touch and continues it dashed to the bar where the printed value is read (for the breakout-side line, the break bar: the first close beyond it, else the last bar). Status `failed breakout`: after the breakout line's last touch a close went beyond it by more than 0.25 ATR and the last close is back inside — the pattern stays listed and drawn (its structure is intact) but price already broke the line once and came back, so report the breakout as failed and unconfirmed, not as a plain untested `forming` and not as a confirmed break (`broken` means the last close is outside).

## Confidence Weight Rationale

confidence_weight: 0.55 — Bulkowski (thepatternsite.com/dt.html, bull market): despite the textbook bearish label, breakouts are upward 53% of the time — the pattern is close to direction-neutral. Break-even failure rate 22% (up) / 23% (down); 64% / 50% meet the price target; performance rank 33 of 39 (up) / 15 of 36 (down). Bulkowski also notes its performance has dropped almost in half since the 1990s. Weight: 21–30% failure → 0.6, −0.05 because neither breakout direction reaches 55%. Treat it as bearish only after a close below the horizontal support; until then both directions are live.

Factors that increase confidence:
- 3+ touches on the horizontal support
- 3+ touches on the descending resistance line
- Volume declining as the triangle narrows
- Prior downtrend present before the pattern formed

Factors that decrease confidence:
- No prior trend (pattern forming in a range-bound market)
- Volume remaining high during the pattern without breakdown
- Descending trendline with only marginal lower highs

## Key Signals

- **Volume contraction during formation**: Volume should progressively decline as the triangle narrows. This compression precedes the decisive breakdown move.
- **Support breakdown with volume surge**: A close below the horizontal support accompanied by significantly increased volume confirms the bearish breakdown.
- **Falling highs acceleration**: If the descending resistance trendline shows accelerating lower highs (the rate of decline steepens), selling pressure is intensifying.
- **Breakdown timing**: Breakouts typically come around two-thirds of the way to the apex (Bulkowski dt.html). The prompt does not print the apex, so do not state how far along the triangle is.
- **Retest of support as resistance**: After the breakdown, a rally back to the former support level that fails to reclaim it confirms the bearish pattern.

## False Positive Conditions

- **Upward breakout (bull trap risk)**: Upward breakouts are not a rare exception — Bulkowski (dt.html) measures 53% upward. A close above the descending trendline is a legitimate bullish resolution, not merely a failed bearish pattern. However, beware of false breakouts — check volume confirmation.
- **No volume confirmation**: A breakdown below support without a volume surge may be a false breakdown. Price may quickly reverse back inside the triangle.
- **Strong support context**: If the horizontal support coincides with a major historical support level and is being tested for the first time, a bounce becomes more plausible.
- **Premature breakdown**: A within-bar wick below support without a closing break is not confirmation.

## Entry/Exit Considerations

- **Pattern geometry (for the `geometry` field)**: `breakoutLevel` = the flat support trendline's value at the break bar (the first close beyond it; the last bar while unbroken); `extremeLevel` = the breakout level plus the triangle height (the width between the two trendlines at the first touch — their widest point); `direction` = 'down'; `invalidationLevel` = the last confirmed touch of the descending resistance line, a fixed swing-high price (not the trendline's current value). Copy these values from `## Chart Pattern Candidates (computed)` only when this pattern instance is listed there (set its Candidate id as candidateId); when it is not listed, describe it in `summary` only, never as a patternSummaries entry — only listed patterns carry levels and targets, and a detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or risk/reward ratio yourself — the app derives those from `geometry` and appends them to keyPrices (측정 목표가, 보수 목표가(50%)).
- **Stop-loss reference level**: The last confirmed touch of the descending trendline serves as the invalidation level — a fixed price. A close above this negates the bearish pattern.
- **Breakout scenario**: If price closes above the descending trendline instead, treat the pattern as having failed/reversed to bullish (a bear trap) — this alternate scenario is not in `## Chart Pattern Candidates (computed)`, so do not compute a target for it yourself; describe the reversal qualitatively.

Note: These are analytical reference points for technical analysis, not trading recommendations.

## AI Analysis Instructions

When this pattern is detected, include the following in the analysis response:

- **keyPrices**: Include the printed breakout level and the printed resistance/support touch prices. Do not project an apex or a trendline value — the prompt does not print one.
- **patternSummaries**: Describe the printed status (`forming`: the last close is not beyond the breakout level and no close after the breakout line's last touch went past it by more than 0.25 ATR; `broken`: the last close is beyond it; `failed breakout`: a close after the breakout line's last touch went past it by more than 0.25 ATR and the last close is back inside, so the break is unconfirmed), the number of touches on support and resistance, and the prior trend direction.
- **Volume context**: State whether volume is contracting as expected during formation and whether a volume surge accompanied any breakdown or breakout. Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- **Completion status**: Clearly indicate whether the triangle is still forming or confirmed by a decisive close below the horizontal support.
- **geometry**: For a listed pattern instance (with a Candidate id), fill `patternSummaries[].geometry` = `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the Entry/Exit Considerations definition above. An unlisted pattern is described in `summary` only; a detected:false entry has `geometry` and `candidateId` null. Never state a computed measured target, conservative target, or risk:reward ratio yourself — the app derives those from `geometry`.

<!-- PROMPT_DIGEST:START -->
### Descending Triangle (near direction-neutral; bearish only after a close below support)

Geometry:
- Horizontal support line: ≥2 touches (a touch lies within 0.35 ATR of a line that moves at most min(0.75 ATR, 1% of price) over the span).
- Descending resistance trendline: ≥2 progressively lower highs, clear downward slope.
- Price converges (range narrows) toward apex. Minimum 15 bars.
- Engine: lines through confirmed pivots (window 8→5 pivots, grown back to ≤16 while all touches kept), bars contained within 0.25 ATR, touch = within 0.35 ATR, lines interleave (≥2 touches each from the other's first touch); upper falling ≥1.5 ATR + flat lower (≤min(0.75 ATR, 1% price) move) (in between = not drawn), ≥2 touches each, end width ≤0.7× start; direction fixed down; ≥15 bars; height ≥2.5 ATR and ≥0.5% (5–30 min) / 1% (1–4 h) / 3% (daily) / 6% (weekly) of price (a listed candidate already meets these). Lines drawn solid first→last touch, dashed to the bar the printed value is read. Status `failed breakout` = a close beyond the breakout line by >0.25 ATR after its last touch, last close back inside: structure intact but the break failed — not plain `forming`, not a confirmed break (`broken` = last close outside).

Confirmation: close BELOW horizontal support with increased volume. Within-bar wick below support without a close = not confirmed. Volume should decline as triangle narrows.

Literature — Bulkowski's study (literature, US stocks; not measured by SIGLENS, so describe it in words: never quote its percentages, call them a probability or restate them as a ratio such as 50% or 반반): its breakout direction showed no reliable lean (no usable edge either way), failures were uncommon either way, and down-breakouts met their target inconsistently; performance has weakened markedly since the 1990s.
- Increase: 3+ touches on support, 3+ on resistance, declining volume, prior downtrend.
- Decrease: no prior trend, volume high without breakdown, only marginal lower highs.

False positives / invalidation:
- An upward break is a normal bullish resolution in his study, not a rare failure — check volume (bull trap risk).
- In his study breakouts typically came around two-thirds of the way to the apex; the apex is not printed, so do not state how far along the triangle is.
- Breakdown without volume surge may be false.
- Support at major historical level tested first time → a bounce is more plausible.

### Geometry (do not calculate targets)
`geometry` = { breakoutLevel: the flat support trendline at the break bar (the last bar while unbroken), extremeLevel: breakout plus the triangle height (width at the first touch, the widest point), direction: 'down', invalidationLevel: the last confirmed touch of the descending resistance line, a fixed price }. Copy from `## Chart Pattern Candidates (computed)` only when this instance is listed there (with its Candidate id); when not listed, describe it in `summary` only, never as a patternSummaries entry. A detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or R:R yourself — the app derives them from `geometry` into keyPrices (측정 목표가, 보수 목표가(50%)).

Output:
- keyPrices: the printed breakout level and the printed resistance/support touch prices. Do not project an apex or a trendline value.
- patternSummaries: status as printed (`forming` = the last close is not beyond the breakout level and no close after the breakout line's last touch went past it by more than 0.25 ATR / `broken` / `failed breakout`, as defined under Engine), touch counts on support & resistance, prior trend direction.
- Volume context: contraction during formation; volume surge on breakdown/breakout. Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- Completion status: forming vs confirmed (decisive close below support).
- geometry: `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the definition above — never a computed target or R:R; only for a listed instance, else `geometry` and `candidateId` null.
- Include analytical-reference (not trading-recommendation) framing.
<!-- PROMPT_DIGEST:END -->
