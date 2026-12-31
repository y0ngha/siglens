---
name: 직사각형
description: 수평 지지선과 저항선 사이에서 횡보하는 연속 또는 반전 패턴
type: pattern
category: neutral
pattern: rectangle
indicators: []
confidence_weight: 0.7
display:
  chart:
    show: true
    type: line
    color: "#78909c"
    label: "지지/저항선"
gating:
  tier: gated
  signal_kind: event
  triggers: [rectangle]
token_cost: 1300
digest_hash: "3baad9a0"
digest_text_hash: "6f50a665"
---

## Detection Criteria

- A horizontal resistance line must be present, with at least 3 touches for a listed candidate, at approximately the same price level (each within 0.35 ATR of the line).
- A horizontal support line must be present, with at least 3 touches for a listed candidate, at approximately the same price level (each within 0.35 ATR of the line).
- Both lines must be clearly horizontal (each moves at most min(0.75 ATR, 1.5% of price) over the span), distinguishing this from a channel or wedge.
- Height (support to resistance): at least 2.5 ATR and at least 0.5% (5–30 minute), 1% (1–4 hour), 3% (daily) or 6% (weekly) of price. A listed candidate already meets this, so it is not rejected as too shallow.
- Price must oscillate between support and resistance with clear bounces — not a gradual drift.
- The pattern requires a minimum of 15 bars for structural validity.
- A prior trend sets the assumed direction (a listed candidate without one is still valid and prints an undetermined direction), establishing the rectangle as either a continuation (Rectangle Top in uptrend, Rectangle Bottom in downtrend) or potential reversal.
- The pattern is confirmed when price decisively closes outside either boundary with increased volume.
- Engine rule: boundary lines through confirmed swing pivots — the best window of the last 8 down to 5 pivots (the one whose pivots touch their lines most often), grown back to at most 16 pivots while it stays the same pattern and keeps every touch — each line containing every bar of the pattern within 0.25 ATR (a pivot within 0.35 ATR of a line touches it), never a regression fit, and the two lines must interleave (each keeps at least 2 touches from the other line's first touch on). Both lines are flat (each moves no more than min(0.75 ATR, 1.5% of price) over the span — looser than the 1% used elsewhere) with at least 3 touches per side (two per side would also fit a triple top/bottom); no width-ratio rule applies. Direction = the prior trend (a ≥2 ATR close change over the 20 bars before the pattern; none → undetermined, no target). Minimum 15 bars, and a height (width at the first touch) of at least 2.5 ATR and a minimum share of price (0.5% on 5–30 minute, 1% on 1–4 hour, 3% on daily, 6% on weekly bars). The chart draws each line solid from its first to its last confirmed touch and continues it dashed to the bar where the printed value is read (for the breakout-side line, the break bar: the first close beyond it, else the last bar). Status `failed breakout`: after the breakout line's last touch a close went beyond it by more than 0.25 ATR and the last close is back inside — the pattern stays listed and drawn (its structure is intact) but price already broke the line once and came back, so report the breakout as failed and unconfirmed, not as a plain untested `forming` and not as a confirmed break (`broken` means the last close is outside).

## Rectangle Top vs Rectangle Bottom

- **Rectangle Top**: Forms after an uptrend. The horizontal resistance represents a ceiling where the prior advance stalls. If price breaks upward through resistance, the uptrend continues. If it breaks downward through support, the trend reverses.
- **Rectangle Bottom**: Forms after a downtrend. The horizontal support represents a floor where the prior decline stalls. If price breaks downward through support, the downtrend continues. If it breaks upward through resistance, the trend reverses.

## Confidence Weight Rationale

confidence_weight: 0.7 — Bulkowski (thepatternsite.com/recttops.html and rectbots.html, bull market): breakouts are upward 63% of the time for Rectangle Tops and 59% for Rectangle Bottoms — not a coin flip. Break-even failure rates: Tops 15% (up) / 34% (down), Bottoms 15% (up) / 24% (down); 78% / 79% of upward breakouts meet the price target; performance rank 4 of 39 (Tops, up) and 8 of 39 (Bottoms, up). Weight: median of the four variant failure rates (19.5%) → 11–20% → 0.7. Downward breakouts are clearly weaker (Tops rank 32 of 36 down), so weight a downside break less. The pattern's value lies in its clear, objective boundaries and well-defined risk parameters.

Factors that increase confidence:
- 4+ touches on both support and resistance
- Volume declining during the pattern with a surge on breakout
- Breakout direction aligns with the prior trend
- Pattern duration > 20 bars (more established boundaries)
- Previous trend was strong and well-defined

Factors that decrease confidence:
- High, erratic volume during the pattern
- No clear prior trend
- Boundaries are not horizontal (sloping channel instead)
- Multiple false breakouts have already occurred

## Key Signals

- **Volume contraction during formation**: Volume should gradually decline as the rectangle develops. This compression precedes a decisive breakout. Sustained high volume within the range suggests ongoing distribution or accumulation.
- **Breakout with volume surge**: A close outside the rectangle boundary accompanied by significantly increased volume confirms the directional move. This is the most critical signal — low-volume breakouts often fail.
- **Touch count reliability**: More touches on support and resistance increase the significance of a breakout. However, too many touches (> 6-7) without resolution may indicate the pattern is "stale" and losing energy.
- **Prior trend context**: Upward breakouts dominate regardless of the prior trend (Bulkowski: Tops 63%, Bottoms 59% upward) — a Rectangle Top usually continues up, while a Rectangle Bottom more often reverses up than continues down. Upward breakouts also perform far better than downward ones.
- **Accumulation/Distribution signals**: In Rectangle Tops, check for accumulation signs (higher volume on bounces from support). In Rectangle Bottoms, check for distribution signs (higher volume on rejections from resistance).

## False Positive Conditions

- **False breakout**: The most common failure mode. Price briefly closes outside the rectangle then reverses back inside. Wait for a second consecutive close outside the boundary, or require a meaningful extension (1-2% beyond the boundary).
- **Declining touch quality**: If bounces from support or resistance become weaker over time (smaller bounces, quicker reversals), the boundary may be about to fail.
- **No prior trend**: Without a preceding trend, the rectangle is a range-bound market with no continuation or reversal context, reducing its predictive value.

## Entry/Exit Considerations

- **Pattern geometry (for the `geometry` field)**: `direction` = the prior-trend direction ('up' after a rise of at least 2 ATR in the close over the 20 bars before the pattern start, 'down' after a fall) — the computed geometry assumes continuation. `breakoutLevel` = the boundary on that side at the break bar (the first close beyond it; the last bar while unbroken) (resistance for 'up', support for 'down'); `extremeLevel` = the breakout level minus (up) or plus (down) the rectangle height (the width between the boundaries at the first touch); `invalidationLevel` = the last confirmed touch of the opposite boundary (a fixed pivot price); a close back across it negates the breakout. If the candidate is printed as 'Direction: undetermined (no prior trend)', it lists both boundaries and the height only — set `geometry` to null and state no target. Copy these values from `## Chart Pattern Candidates (computed)` only when this pattern instance is listed there (set its Candidate id as candidateId); when it is not listed, describe it in `summary` only, never as a patternSummaries entry — only listed patterns carry levels and targets, and a detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or risk/reward ratio yourself — the app derives those from `geometry` and appends them to keyPrices (측정 목표가, 보수 목표가(50%)).
- **Stop-loss reference level**: The opposite boundary's last confirmed touch (a fixed pivot price) serves as the invalidation level. For an upward breakout, support is the stop reference. For a downward breakdown, resistance is the stop reference.
- **Target reliability**: Bulkowski (recttops.html): 78% of upward breakouts from Rectangle Tops reach the full measure-rule target, but only 54% of downward breakouts — do not treat the target as a minimum expectation.

Note: These are analytical reference points for technical analysis, not trading recommendations.

## AI Analysis Instructions

When this pattern is detected, include the following in the analysis response:

- **keyPrices**: Include the printed breakout level and the printed resistance/support touch prices (undirected candidate: the two printed boundaries). Do not project a trendline value — the prompt does not print one.
- **patternSummaries**: Describe the rectangle type (Top or Bottom based on prior trend), the printed status (`forming`: the last close is not beyond the breakout level and no close after the breakout line's last touch went past it by more than 0.25 ATR; `broken`: the last close is beyond it; `failed breakout`: a close after the breakout line's last touch went past it by more than 0.25 ATR and the last close is back inside, so the break is unconfirmed), the number of touches on each boundary, the rectangle height as a percentage of price, and the pattern duration. Note the prior trend direction and its implication for breakout bias.
- **Volume context**: State whether volume is declining during formation, whether volume favors one direction (accumulation or distribution), and whether a volume surge confirmed the breakout. Note any false breakout attempts. Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- **Completion status**: Clearly indicate whether the rectangle is still forming or confirmed by a decisive close outside a boundary with volume confirmation.
- **geometry**: For a listed pattern instance (with a Candidate id), fill `patternSummaries[].geometry` = `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the Entry/Exit Considerations definition above. An unlisted pattern is described in `summary` only; a detected:false entry has `geometry` and `candidateId` null. Never state a computed measured target, conservative target, or risk:reward ratio yourself — the app derives those from `geometry`.

<!-- PROMPT_DIGEST:START -->
직사각형 (Rectangle): continuation-or-reversal. Horizontal support/resistance range; Bulkowski's study (literature, US stocks; not measured by SIGLENS, so describe it in words: never quote its percentages, call them a probability or restate them as a ratio such as 50% or 반반): most broke up, up-breakouts rarely failed, down-breakouts failed more often.

### Detection
- Horizontal resistance and support: ≥3 touches each for a listed candidate.
- Both lines clearly horizontal (each moves ≤ min(0.75 ATR, 1.5% of price) over the span) — else channel/wedge, not rectangle.
- Height (support → resistance): at least 2.5 ATR and at least 0.5% (5–30 min), 1% (1–4 h), 3% (daily) or 6% (weekly) of price. A listed candidate already meets this; do not reject it as too shallow.
- Price oscillates with clear bounces (not gradual drift). Minimum 15 bars.
- Prior trend up → Rectangle Top, down → Rectangle Bottom; a listed candidate without one is still valid (direction undetermined).
- Confirmed by decisive CLOSE outside either boundary with increased volume.
- Engine: lines through confirmed pivots (window 8→5 pivots, grown back to ≤16 while all touches kept), bars contained within 0.25 ATR, touch = within 0.35 ATR, lines interleave (≥2 touches each from the other's first touch); both lines flat (≤min(0.75 ATR, 1.5% price) move), ≥3 touches per side, no width-ratio rule; direction = the prior trend (a ≥2 ATR close change over the 20 bars before the pattern; none → undetermined, no target); ≥15 bars; height ≥2.5 ATR and the price-share minimum. Lines drawn solid first→last touch, dashed to the bar the printed value is read. Status `failed breakout` = a close beyond the breakout line by >0.25 ATR after its last touch, last close back inside: structure intact but the break failed — not plain `forming`, not a confirmed break (`broken` = last close outside).

### Top vs Bottom
- Rectangle Top: after uptrend; break UP through resistance = continuation, break DOWN through support = reversal.
- Rectangle Bottom: after downtrend; break DOWN through support = continuation, break UP through resistance = reversal.

### Grading
- Increase: 4+ touches on both boundaries; volume declining during pattern with break surge; breakout aligns with prior trend; duration >20 bars; strong prior trend.
- Decrease: high/erratic volume; no clear prior trend; sloping boundaries; prior false breakouts.
- Up-breaks dominate in his study — Tops usually continue up, Bottoms more often reverse up; down-breaks perform worse.
- Too many touches (>6–7) without resolution → pattern stale, losing energy.
- Accumulation (higher volume on support bounces) in Tops; distribution (higher volume on resistance rejections) in Bottoms.

### False positives
- False breakout (most common): brief close outside then back in. Require a 2nd consecutive close outside OR 1–2% extension beyond boundary.
- Weakening bounces over time → boundary about to fail.
- No prior trend → range-bound, reduced predictive value.

### Geometry (do not calculate targets)
`geometry` = { direction: the prior-trend direction (≥2 ATR close change over the 20 bars before the pattern), breakoutLevel: the boundary on that side at the break bar (the last bar while unbroken) (resistance for up, support for down), extremeLevel: breakout ∓ the rectangle height (width at the first touch), invalidationLevel: the last confirmed touch of the opposite boundary; a close back across it negates the breakout }. If the candidate says 'Direction: undetermined (no prior trend)', set geometry to null (no target). Copy from `## Chart Pattern Candidates (computed)` only when this instance is listed there (with its Candidate id); when not listed, describe it in `summary` only, never as a patternSummaries entry. A detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or R:R yourself — the app derives them from `geometry` into keyPrices (측정 목표가, 보수 목표가(50%)).

### Output
- keyPrices: the printed breakout level and the printed resistance/support touch prices (undirected: the two printed boundaries). Do not project a trendline value.
- patternSummaries: type (Top/Bottom by prior trend); status as printed (`forming` = the last close is not beyond the breakout level and no close after the breakout line's last touch went past it by more than 0.25 ATR / `broken` / `failed breakout`, as defined under Engine), naming which boundary broke; touches per boundary; height as % of price; duration; prior trend + breakout bias.
- Volume context: declining during formation? favors accumulation/distribution? break surge? note false-breakout attempts. Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- Completion status: forming vs confirmed by decisive close outside a boundary with volume.
- geometry: `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the definition above — never a computed target or R:R; only for a listed instance, else `geometry` and `candidateId` null.
- trend: set by realized breakout direction (bullish up-break, bearish down-break); neutral while forming.
<!-- PROMPT_DIGEST:END -->
