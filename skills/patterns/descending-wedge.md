---
name: 하락쐐기
description: 고점과 저점이 모두 하락하지만 폭이 좁아지는 형태. 위 추세선을 종가로 넘으면 강세 신호
type: pattern
category: continuation_bullish
pattern: descending_wedge
indicators: []
confidence_weight: 0.6
display:
  chart:
    show: true
    type: line
    color: "#26a69a"
    label: "추세선"
gating:
  tier: gated
  signal_kind: event
  triggers: [descending_wedge]
token_cost: 1000
digest_hash: "c1616d52"
digest_text_hash: "f5031e66"
---

## Detection Criteria

- Both highs and lows must be falling, forming a series of lower highs and lower lows.
- The upper trendline (connecting highs) and lower trendline (connecting lows) must converge, meaning the range between highs and lows narrows over time.
- A minimum of 3 touches on each trendline (3 highs and 3 lows) is required for structural validity.
- The upper trendline must have a steeper slope than the lower trendline for the convergence to be valid.
- The convergence ratio (narrowing of the range from start to end) should be at least 30% for the pattern to be meaningful.
- The pattern requires a minimum of 15 bars for structural validity.
- A close above the upper trendline confirms the bullish signal. The wedge can follow either trend: against the trend into it the break is a reversal, with that trend it is a continuation.
- Engine rule: boundary lines through confirmed swing pivots — the best window of the last 8 down to 5 pivots (the one whose pivots touch their lines most often), grown back to at most 16 pivots while it stays the same pattern and keeps every touch — each line containing every bar of the pattern within 0.25 ATR (a pivot within 0.35 ATR of a line touches it), never a regression fit, and the two lines must interleave (each keeps at least 2 touches from the other line's first touch on). Both lines fall at least 1.5 ATR over the span with at least 3 touches per side, and the end width is at most 0.7× the start width. A converging pair with fewer than 3 touches per side, a width ratio between 0.7 and 0.85, or a line moving less than 1.5 ATR is not drawn; a near-parallel pair (0.85–1.15×) is a channel instead. Direction is fixed: up. Minimum 15 bars, and a height (width at the first touch) of at least 2.5 ATR and a minimum share of price (0.5% on 5–30 minute, 1% on 1–4 hour, 3% on daily, 6% on weekly bars). The chart draws each line solid from its first to its last confirmed touch and continues it dashed to the bar where the printed value is read (for the breakout-side line, the break bar: the first close beyond it, else the last bar). Status `failed breakout`: after the breakout line's last touch a close went beyond it by more than 0.25 ATR and the last close is back inside — the pattern stays listed and drawn (its structure is intact) but price already broke the line once and came back, so report the breakout as failed and unconfirmed, not as a plain untested `forming` and not as a confirmed break (`broken` means the last close is outside).

## Confidence Weight Rationale

confidence_weight: 0.6 — Bulkowski (thepatternsite.com/fallwedge.html, bull market): breakouts are upward 68% of the time; break-even failure rate 26% (up) / 29% (down); 62% of upward breakouts meet the price target; performance rank 31 of 39 (up) — "a poor performer as far as bullish chart patterns go." Weight follows the upward (primary-direction) failure rate: 21–30% → 0.6. Trendline placement can be subjective, introducing detection variability.

Factors that increase confidence:
- Clear convergence with at least 4 touches per trendline
- Volume decline during pattern formation followed by surge on breakout
- Decisive break above upper trendline with volume surge
- Pattern duration > 25 bars

Factors that decrease confidence:
- No volume pattern during formation
- Ambiguous convergence (trendlines nearly parallel)

## Key Signals

- **Decreasing volume during formation**: Volume should progressively decline as the wedge narrows. This indicates selling pressure is exhausting despite falling prices.
- **Break above upper trendline**: A decisive close above the upper trendline confirms the bullish signal.
- **Volume surge on breakout**: A significant increase in volume accompanying the trendline break confirms buying pressure and validates it.
- **RSI divergence**: An RSI bullish divergence confirms the pattern only when the prompt prints it in the `### Divergences` list of ## Chart Overlay Candidates (computed). The engine lists RSI divergences only, so never infer one by eye from RSI, MACD, Stochastic or volume.

## False Positive Conditions

- **Strong bearish catalyst**: A descending wedge forming during a period of deteriorating fundamentals or sector weakness may break downward instead of the typical upward resolution.

## Entry/Exit Considerations

- **Pattern geometry (for the `geometry` field)**: `breakoutLevel` = the upper (resistance) trendline's value at the break bar (the first close beyond it; the last bar while unbroken); `extremeLevel` = the breakout level minus the wedge height (the width between the trendlines at the first touch — their widest point); `direction` = 'up'; `invalidationLevel` = the last confirmed touch of the lower trendline, a fixed price (not the line's current value). Copy these values from `## Chart Pattern Candidates (computed)` only when this pattern instance is listed there (set its Candidate id as candidateId); when it is not listed, describe it in `summary` only, never as a patternSummaries entry — only listed patterns carry levels and targets, and a detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or risk/reward ratio yourself — the app derives those from `geometry` and appends them to keyPrices (측정 목표가, 보수 목표가(50%)).
- **Stop-loss reference level**: The last confirmed touch of the lower trendline serves as the invalidation level — a fixed price. A close below this level negates the bullish pattern.
- **Target**: Lead with the conservative (50%) target and name the full measured target only as a distance; the first area to watch is the pattern's own extreme (Bulkowski).

Note: These are analytical reference points for technical analysis, not trading recommendations.

## AI Analysis Instructions

When this pattern is detected, include the following in the analysis response:

- **keyPrices**: Include the printed breakout level and the printed resistance/support touch prices. Do not project an apex or a trendline value — the prompt does not print one.
- **patternSummaries**: Describe the printed status (`forming`: the last close is not beyond the breakout level and no close after the breakout line's last touch went past it by more than 0.25 ATR; `broken`: the last close is beyond it; `failed breakout`: a close after the breakout line's last touch went past it by more than 0.25 ATR and the last close is back inside, so the break is unconfirmed) and the number of trendline touches.
- **Volume context**: State whether volume is declining as expected within the wedge and whether a volume surge accompanied any trendline break. Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- **Completion status**: Clearly indicate whether the wedge is still forming or confirmed by a close above the upper trendline.
- **geometry**: For a listed pattern instance (with a Candidate id), fill `patternSummaries[].geometry` = `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the Entry/Exit Considerations definition above. An unlisted pattern is described in `summary` only; a detected:false entry has `geometry` and `candidateId` null. Never state a computed measured target, conservative target, or risk:reward ratio yourself — the app derives those from `geometry`.

<!-- PROMPT_DIGEST:START -->
### Descending Wedge (bullish on an upper-line break)

Geometry:
- Can follow either trend: a break against the trend into it reverses that trend, a break with it continues it.
- Both highs and lows falling (lower highs + lower lows).
- Upper trendline (highs) and lower trendline (lows) converge (range narrows). Upper trendline must be STEEPER than lower for valid convergence.
- ≥3 touches on each trendline (3 highs, 3 lows). Convergence ratio ≥30%. Minimum 15 bars.
- Confirmed by break ABOVE upper trendline.
- Engine: lines through confirmed pivots (window 8→5 pivots, grown back to ≤16 while all touches kept), bars contained within 0.25 ATR, touch = within 0.35 ATR, lines interleave (≥2 touches each from the other's first touch); both lines falling ≥1.5 ATR, ≥3 touches per side, end width ≤0.7× start (0.7–0.85 or <3 touches = not drawn; 0.85–1.15× = channel); direction fixed up; ≥15 bars; height ≥2.5 ATR and ≥0.5% (5–30 min) / 1% (1–4 h) / 3% (daily) / 6% (weekly) of price (a listed candidate already meets these). Lines drawn solid first→last touch, dashed to the bar the printed value is read. Status `failed breakout` = a close beyond the breakout line by >0.25 ATR after its last touch, last close back inside: structure intact but the break failed — not plain `forming`, not a confirmed break (`broken` = last close outside).

Literature — Bulkowski's study (literature, US stocks; not measured by SIGLENS, so describe it in words: never quote its percentages, call them a probability or restate them as a ratio such as 50% or 반반): most broke up, up-breakouts failed in a minority of cases and most met target; below-average rank.
- Increase: clear convergence with 4+ touches per line, volume decline in formation followed by surge on breakout, decisive break above upper trendline with volume surge, duration > 25 bars.
- Decrease: no volume pattern, ambiguous convergence (near parallel).

Signals: declining volume during formation; an RSI bullish divergence printed under `### Divergences` strengthens it (never infer one by eye from RSI, MACD, Stochastic or volume); volume surge on breakout confirms.

False positives / invalidation:
- Strong bearish catalyst may break downward.

### Geometry (do not calculate targets)
`geometry` = { breakoutLevel: the upper (resistance) trendline at the break bar (the last bar while unbroken), extremeLevel: breakout minus the wedge height (width at the first touch, the widest point), direction: 'up', invalidationLevel: the last confirmed touch of the lower trendline, a fixed price }. Copy from `## Chart Pattern Candidates (computed)` only when this instance is listed there (with its Candidate id); when not listed, describe it in `summary` only, never as a patternSummaries entry. A detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or R:R yourself — the app derives them from `geometry` into keyPrices (측정 목표가, 보수 목표가(50%)).
- Lead with the conservative (50%) target; name the full measured target only as a distance.

Output:
- keyPrices: the printed breakout level and the printed resistance/support touch prices. Do not project an apex or a trendline value.
- patternSummaries: status as printed (`forming` = the last close is not beyond the breakout level and no close after the breakout line's last touch went past it by more than 0.25 ATR / `broken` / `failed breakout`, as defined under Engine), touch counts.
- Volume context: declining within wedge; surge on break. Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- Completion status: forming vs confirmed (close above upper trendline).
- geometry: `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the definition above — never a computed target or R:R; only for a listed instance, else `geometry` and `candidateId` null.
- Include analytical-reference (not trading-recommendation) framing.
<!-- PROMPT_DIGEST:END -->
