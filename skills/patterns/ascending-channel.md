---
name: 상승 채널
description: 고점과 저점이 평행하게 함께 높아지는 우상향 추세 통로. 어느 쪽 추세선을 종가로 이탈하느냐로 방향이 정해지는 패턴
type: pattern
category: neutral
pattern: ascending_channel
indicators: []
confidence_weight: 0.5
display:
  chart:
    show: true
    type: line
    color: "#78909c"
    label: "채널 추세선"
gating:
  tier: gated
  signal_kind: event
  triggers: [ascending_channel]
token_cost: 965
digest_hash: "b98a9854"
digest_text_hash: "5833e67e"
---

## Detection Criteria

- Price trends upward between two parallel (or nearly parallel) rising trendlines — a pipe tilted up. A horizontal pipe is a rectangle, not a channel.
- Engine rule: boundary lines through confirmed swing pivots — the best window of the last 8 down to 5 pivots (the one whose pivots touch their lines most often), grown back to at most 16 pivots while it stays the same pattern and keeps every touch — each line containing every bar of the pattern within 0.25 ATR (a pivot within 0.35 ATR of a line touches it), never a regression fit, and the two lines must interleave (each keeps at least 2 touches from the other line's first touch on). Both lines rise at least 1.5 ATR over the span with at least 2 touches each, and the end width stays within 0.85–1.15× the start width (parallel). If the two independently fitted lines do not qualify, the engine also tries one line and its parallel through the opposite side's extreme pivot (same containment and touch rules, channels only). A converging pair (≤0.7×) with at least 3 touches per side is an ascending wedge instead; a pair in between is not drawn. Direction = the prior trend (a ≥2 ATR close change over the 20 bars before the pattern; none → undetermined, no target). Minimum 15 bars, and a height (width at the first touch) of at least 2.5 ATR and a minimum share of price (0.5% on 5–30 minute, 1% on 1–4 hour, 3% on daily, 6% on weekly bars). The chart draws each line solid from its first to its last confirmed touch and continues it dashed to the bar where the printed value is read (for the breakout-side line, the break bar: the first close beyond it, else the last bar). Status `failed breakout`: after the breakout line's last touch a close went beyond it by more than 0.25 ATR and the last close is back inside — the pattern stays listed and drawn (its structure is intact) but price already broke the line once and came back, so report the breakout as failed and unconfirmed, not as a plain untested `forming` and not as a confirmed break (`broken` means the last close is outside).
- Bulkowski (channels.html): "Price should touch each trendline at least twice as distinct peaks or valleys" and "should cross the pattern from trendline to trendline, nearly filling the available space."
- Breakout: a CLOSE outside either trendline; Bulkowski: it "can be in any direction."

## Confidence Weight Rationale

confidence_weight: 0.5 — no published rate. Bulkowski (thepatternsite.com/channels.html): "I haven't studied channels for performance (statistics). My feeling is that they are a lot like rectangles." With no measured break-even failure rate, the weight takes the lowest pattern tier (0.5). Treat the channel as a trend description, not a directional signal.

Factors that increase confidence:
- ≥2 distinct touches on each trendline, with price crossing the full width
- Tall channel relative to price (room between the lines)

Factors that decrease confidence:
- Touches that come "close" but do not reach a line
- A channel at a shallower angle than the move before it — Bulkowski's example calls that "momentum loss" a warning
- Thin channel: breaks are noise-dominated

## Key Signals

- **Inside the channel**: the rising trend is intact. The read is bullish while price stays inside. If the printed direction is opposite to the channel's slope, the geometry assumes the earlier trend resumes. Present its target as conditional on a close outside that line.
- **Close below the lower trendline**: the up-trend channel is broken — Bulkowski's example treats that as the sell signal. This is the more informative break for an ascending channel.
- **Close above the upper trendline**: acceleration of the up-trend.
- **Partial decline** (a drop that turns before reaching the lower line): Bulkowski — expect an upward breakout. **Partial rise**: expect a downward breakout.

## False Positive Conditions

- **Converging lines**: that is an ascending wedge (different skill).
- **Horizontal lines**: that is a rectangle.
- **Single spike**: one outlier high/low skews the fit; check that each line has at least two genuine touches.
- **Unconfirmed break**: an intrabar poke without a close outside is not a breakout.

## Entry/Exit Considerations

- **Pattern geometry (for the `geometry` field)**: `direction` = the prior-trend direction ('up' after a rise of at least 2 ATR in the close over the 20 bars before the pattern start, 'down' after a fall) — the computed geometry assumes continuation. `breakoutLevel` = that side's trendline value at the break bar (the first close beyond it; the last bar while unbroken) (the upper line for 'up', the lower for 'down'); `extremeLevel` = the breakout level minus (up) or plus (down) the channel height; `invalidationLevel` = the last confirmed touch of the opposite boundary (a fixed pivot price, not the line's current value). If the candidate is printed as 'Direction: undetermined (no prior trend)', it lists both boundaries and the height only — set `geometry` to null and state no target. Copy these values from `## Chart Pattern Candidates (computed)` only when this pattern instance is listed there (set its Candidate id as candidateId); when it is not listed, describe it in `summary` only, never as a patternSummaries entry — only listed patterns carry levels and targets, and a detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or risk/reward ratio yourself — the app derives those from `geometry` and appends them to keyPrices (측정 목표가, 보수 목표가(50%)).
- **Stops**: Bulkowski: "If price closes outside the channel in the adverse direction, then close out the trade."

Note: These are analytical reference points for technical analysis, not trading recommendations.

## AI Analysis Instructions

When this pattern is detected, include the following in the analysis response:

- **keyPrices**: Include the printed breakout level and the printed resistance/support touch prices (undirected candidate: the two printed boundaries). Do not project a trendline value — the prompt does not print one.
- **patternSummaries**: Give the printed status (`forming`: the last close is not beyond the breakout level and no close after the breakout line's last touch went past it by more than 0.25 ATR; `broken`: the last close is beyond it; `failed breakout`: a close after the breakout line's last touch went past it by more than 0.25 ATR and the last close is back inside, so the break is unconfirmed), touches per line, printed height as % of price, slope relative to the prior move.
- **Volume context**: Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- **Completion status**: Inside the channel is a trend state, not a signal; only a close outside a line is a breakout.
- **geometry**: For a listed pattern instance (with a Candidate id), fill `patternSummaries[].geometry` = `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the Entry/Exit Considerations definition above. An unlisted pattern is described in `summary` only; a detected:false entry has `geometry` and `candidateId` null. Never state a computed measured target, conservative target, or risk:reward ratio yourself — the app derives those from `geometry`.

<!-- PROMPT_DIGEST:START -->
상승 채널 (Ascending Channel) — neutral trend pipe. No published rate: Bulkowski channels.html "I haven't studied channels for performance (statistics)."

### Detection
- Two parallel rising boundary lines through confirmed swing pivots (each ≥2 touches, containing all bars within 0.25 ATR): both rise ≥1.5 ATR over the span, end width 0.85–1.15× the start. Converging (≤0.7×) with ≥3 touches per side = ascending wedge; flat = rectangle.
- ≥2 distinct touches per line; price crosses the full width.
- Breakout = CLOSE outside either line; any direction.
- Engine: lines through confirmed pivots (window 8→5 pivots, grown back to ≤16 while all touches kept), bars contained within 0.25 ATR, touch = within 0.35 ATR, lines interleave (≥2 touches each from the other's first touch); both lines rising ≥1.5 ATR, ≥2 touches each, end width 0.85–1.15× start (also tried: one line + its parallel through the opposite extreme pivot); ≤0.7× with ≥3 touches = wedge; between = not drawn; direction = the prior trend (a ≥2 ATR close change over the 20 bars before the pattern; none → undetermined, no target); ≥15 bars; height ≥2.5 ATR and ≥0.5% (5–30 min) / 1% (1–4 h) / 3% (daily) / 6% (weekly) of price (a listed candidate already meets these). Lines drawn solid first→last touch, dashed to the bar the printed value is read. Status `failed breakout` = a close beyond the breakout line by >0.25 ATR after its last touch, last close back inside: structure intact but the break failed — not plain `forming`, not a confirmed break (`broken` = last close outside).

### Reading
- Inside: up-trend intact, so the read is bullish while price stays inside.
- If the printed direction is opposite to the channel's slope, the geometry assumes the earlier trend resumes. Present its target as conditional on a close outside that line.
- Close below the lower line: channel broken — the key bearish event for this pattern.
- Close above the upper line: acceleration.
- Partial decline (turns before lower line) → expect up-break; partial rise → expect down-break.
- Warnings: channel flatter than the prior move (momentum loss); near-miss touches; thin channel.

### Geometry (do not calculate targets)
`geometry` = { direction: the prior-trend direction (≥2 ATR close change over the 20 bars before the pattern), breakoutLevel: that side's trendline at the break bar (the last bar while unbroken) (upper for up, lower for down), extremeLevel: breakout ∓ channel height, invalidationLevel: the last confirmed touch of the opposite boundary }. If the candidate says 'Direction: undetermined (no prior trend)', set geometry to null (no target). Copy from `## Chart Pattern Candidates (computed)` only when this instance is listed there (with its Candidate id); when not listed, describe it in `summary` only, never as a patternSummaries entry. A detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or R:R — the app derives them from `geometry` into keyPrices (측정 목표가, 보수 목표가(50%)).

### Output
- keyPrices: the printed breakout level and the printed resistance/support touch prices (undirected: the two printed boundaries). Do not project a trendline value.
- patternSummaries: status as printed (`forming` = the last close is not beyond the breakout level and no close after the breakout line's last touch went past it by more than 0.25 ATR / `broken` / `failed breakout`, as defined under Engine); touches; height as % of price; slope vs prior move.
- Volume: Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- geometry per above — never a computed target or R:R; only for a listed instance, else `geometry` and `candidateId` null.
- trend: describe as up-trend while inside; bearish only after a close below the lower line.
<!-- PROMPT_DIGEST:END -->
