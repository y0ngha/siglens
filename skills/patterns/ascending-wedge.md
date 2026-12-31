---
name: 상승쐐기
description: 고점과 저점이 모두 상승하지만 폭이 좁아지는 형태. 아래 추세선을 종가로 깨면 약세 신호
type: pattern
category: continuation_bearish
pattern: ascending_wedge
indicators: []
confidence_weight: 0.5
display:
  chart:
    show: true
    type: line
    color: "#ef5350"
    label: "추세선"
gating:
  tier: gated
  signal_kind: event
  triggers: [ascending_wedge]
token_cost: 1011
digest_hash: "818d8890"
digest_text_hash: "e7d913bd"
---

## Detection Criteria

- Both highs and lows must be rising, forming a series of higher highs and higher lows.
- The upper trendline (connecting highs) and lower trendline (connecting lows) must converge, meaning the range between highs and lows narrows over time.
- A minimum of 3 touches on each trendline (3 highs and 3 lows) is required for structural validity.
- The lower trendline must have a steeper slope than the upper trendline for the convergence to be valid.
- The convergence ratio (narrowing of the range from start to end) should be at least 30% for the pattern to be meaningful.
- The pattern requires a minimum of 15 bars for structural validity.
- A close below the lower trendline confirms the bearish signal. The wedge can follow either trend: against the trend into it the break is a reversal, with that trend it is a continuation.
- Engine rule: boundary lines through confirmed swing pivots — the best window of the last 8 down to 5 pivots (the one whose pivots touch their lines most often), grown back to at most 16 pivots while it stays the same pattern and keeps every touch — each line containing every bar of the pattern within 0.25 ATR (a pivot within 0.35 ATR of a line touches it), never a regression fit, and the two lines must interleave (each keeps at least 2 touches from the other line's first touch on). Both lines rise at least 1.5 ATR over the span with at least 3 touches per side, and the end width is at most 0.7× the start width. A converging pair with fewer than 3 touches per side, a width ratio between 0.7 and 0.85, or a line moving less than 1.5 ATR is not drawn; a near-parallel pair (0.85–1.15×) is a channel instead. Direction is fixed: down. Minimum 15 bars, and a height (width at the first touch) of at least 2.5 ATR and a minimum share of price (0.5% on 5–30 minute, 1% on 1–4 hour, 3% on daily, 6% on weekly bars). The chart draws each line solid from its first to its last confirmed touch and continues it dashed to the bar where the printed value is read (for the breakout-side line, the break bar: the first close beyond it, else the last bar). Status `failed breakout`: after the breakout line's last touch a close went beyond it by more than 0.25 ATR and the last close is back inside — the pattern stays listed and drawn (its structure is intact) but price already broke the line once and came back, so report the breakout as failed and unconfirmed, not as a plain untested `forming` and not as a confirmed break (`broken` means the last close is outside).

## Confidence Weight Rationale

confidence_weight: 0.5 — Bulkowski (thepatternsite.com/risewedge.html, bull market): breakouts are downward 60% of the time, but downward breakouts are among the worst performers — break-even failure rate 51%, only 32% meet the price target, performance rank 36 (last) of 36. Weight follows the downward (primary-direction) failure rate: > 30% → 0.5. The converging trendlines can also be subjective in their placement, introducing detection variability.

Factors that increase confidence:
- Clear convergence with at least 4 touches per trendline
- Consistent volume decline as the wedge narrows
- Decisive break below lower trendline with volume surge
- Pattern duration > 25 bars

Factors that decrease confidence:
- No volume decline during pattern formation
- Ambiguous convergence (trendlines nearly parallel)

## Key Signals

- **Decreasing volume**: Volume should progressively decline as the wedge narrows. This indicates diminishing momentum despite rising prices, a hallmark of an unsustainable advance.
- **Break below lower trendline**: A decisive close below the lower trendline confirms the bearish signal.
- **Volume surge on breakdown**: A significant increase in volume accompanying the trendline break confirms selling pressure and validates it.
- **RSI divergence**: An RSI bearish divergence confirms the pattern only when the prompt prints it in the `### Divergences` list of ## Chart Overlay Candidates (computed). The engine lists RSI divergences only, so never infer one by eye from RSI, MACD, Stochastic or volume.

## False Positive Conditions

- **Strong fundamental catalyst**: An ascending wedge forming during a period of strong earnings or sector rotation may break upward instead of the typical downward resolution.

## Entry/Exit Considerations

- **Pattern geometry (for the `geometry` field)**: `breakoutLevel` = the lower (support) trendline's value at the break bar (the first close beyond it; the last bar while unbroken); `extremeLevel` = the breakout level plus the wedge height (the width between the trendlines at the first touch — their widest point); `direction` = 'down'; `invalidationLevel` = the last confirmed touch of the upper trendline, a fixed price (not the line's current value). Copy these values from `## Chart Pattern Candidates (computed)` only when this pattern instance is listed there (set its Candidate id as candidateId); when it is not listed, describe it in `summary` only, never as a patternSummaries entry — only listed patterns carry levels and targets, and a detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or risk/reward ratio yourself — the app derives those from `geometry` and appends them to keyPrices (측정 목표가, 보수 목표가(50%)).
- **Stop-loss reference level**: The last confirmed touch of the upper trendline serves as the invalidation level — a fixed price. A close above this level negates the bearish pattern.
- **Target**: Lead with the conservative (50%) target and name the full measured target only as a distance; the first area to watch is the pattern's own extreme (Bulkowski).

Note: These are analytical reference points for technical analysis, not trading recommendations.

## AI Analysis Instructions

When this pattern is detected, include the following in the analysis response:

- **keyPrices**: Include the printed breakout level and the printed resistance/support touch prices. Do not project an apex or a trendline value — the prompt does not print one.
- **patternSummaries**: Describe the printed status (`forming`: the last close is not beyond the breakout level and no close after the breakout line's last touch went past it by more than 0.25 ATR; `broken`: the last close is beyond it; `failed breakout`: a close after the breakout line's last touch went past it by more than 0.25 ATR and the last close is back inside, so the break is unconfirmed) and the number of trendline touches.
- **Volume context**: State whether volume is declining as expected within the wedge and whether a volume surge accompanied any trendline break. Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- **Completion status**: Clearly indicate whether the wedge is still forming or confirmed by a close below the lower trendline.
- **geometry**: For a listed pattern instance (with a Candidate id), fill `patternSummaries[].geometry` = `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the Entry/Exit Considerations definition above. An unlisted pattern is described in `summary` only; a detected:false entry has `geometry` and `candidateId` null. Never state a computed measured target, conservative target, or risk:reward ratio yourself — the app derives those from `geometry`.

<!-- PROMPT_DIGEST:START -->
### Ascending Wedge (bearish on a lower-line break)

Geometry:
- Can follow either trend: a break against the trend into it reverses that trend, a break with it continues it.
- Both highs and lows rising (higher highs + higher lows).
- Upper trendline (highs) and lower trendline (lows) converge (range narrows). Lower trendline must be STEEPER than upper for valid convergence.
- ≥3 touches on each trendline (3 highs, 3 lows). Convergence ratio ≥30% (narrowing from start to end). Minimum 15 bars.
- Confirmed by break BELOW lower trendline.
- Engine: lines through confirmed pivots (window 8→5 pivots, grown back to ≤16 while all touches kept), bars contained within 0.25 ATR, touch = within 0.35 ATR, lines interleave (≥2 touches each from the other's first touch); both lines rising ≥1.5 ATR, ≥3 touches per side, end width ≤0.7× start (0.7–0.85 or <3 touches = not drawn; 0.85–1.15× = channel); direction fixed down; ≥15 bars; height ≥2.5 ATR and ≥0.5% (5–30 min) / 1% (1–4 h) / 3% (daily) / 6% (weekly) of price (a listed candidate already meets these). Lines drawn solid first→last touch, dashed to the bar the printed value is read. Status `failed breakout` = a close beyond the breakout line by >0.25 ATR after its last touch, last close back inside: structure intact but the break failed — not plain `forming`, not a confirmed break (`broken` = last close outside).

Literature — Bulkowski's study (literature, US stocks; not measured by SIGLENS, so describe it in words: never quote its percentages, call them a probability or restate them as a ratio such as 50% or 반반): most broke down, but down-breakouts failed often and few met their target; he ranked it last among bearish patterns.
- Increase: clear convergence with 4+ touches per line, consistent volume decline as wedge narrows, decisive break below lower trendline with volume surge, duration > 25 bars.
- Decrease: no volume decline, ambiguous convergence (trendlines near parallel).

Signals: declining volume during formation; an RSI bearish divergence printed under `### Divergences` strengthens it (never infer one by eye from RSI, MACD, Stochastic or volume); volume surge on breakdown confirms.

False positives / invalidation:
- Strong fundamental catalyst may break upward.

### Geometry (do not calculate targets)
`geometry` = { breakoutLevel: the lower (support) trendline at the break bar (the last bar while unbroken), extremeLevel: breakout plus the wedge height (width at the first touch, the widest point), direction: 'down', invalidationLevel: the last confirmed touch of the upper trendline, a fixed price }. Copy from `## Chart Pattern Candidates (computed)` only when this instance is listed there (with its Candidate id); when not listed, describe it in `summary` only, never as a patternSummaries entry. A detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or R:R yourself — the app derives them from `geometry` into keyPrices (측정 목표가, 보수 목표가(50%)).
- Lead with the conservative (50%) target; name the full measured target only as a distance.

Output:
- keyPrices: the printed breakout level and the printed resistance/support touch prices. Do not project an apex or a trendline value.
- patternSummaries: status as printed (`forming` = the last close is not beyond the breakout level and no close after the breakout line's last touch went past it by more than 0.25 ATR / `broken` / `failed breakout`, as defined under Engine), touch counts.
- Volume context: declining within wedge; surge on break. Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- Completion status: forming vs confirmed (close below lower trendline).
- geometry: `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the definition above — never a computed target or R:R; only for a listed instance, else `geometry` and `candidateId` null.
- Include analytical-reference (not trading-recommendation) framing.
<!-- PROMPT_DIGEST:END -->
