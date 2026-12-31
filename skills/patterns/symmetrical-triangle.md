---
name: 대칭삼각형
description: 하락하는 저항선과 상승하는 지지선이 수렴하는 중립 연속 패턴
type: pattern
category: neutral
pattern: symmetrical_triangle
indicators: []
confidence_weight: 0.5
display:
  chart:
    show: true
    type: line
    color: "#78909c"
    label: "추세선"
gating:
  tier: gated
  signal_kind: event
  triggers: [symmetrical_triangle]
token_cost: 1298
digest_hash: "bb302b31"
digest_text_hash: "e65a7704"
---

## Detection Criteria

- A descending resistance trendline must be present, connecting at least 2 progressively lower highs.
- An ascending support trendline must be present, connecting at least 2 progressively higher lows.
- The two trendlines must converge — lower highs and higher lows compress the price range toward an apex.
- The pattern requires a minimum of 15 bars for structural validity.
- Both trendlines must have meaningful slopes — if either is nearly horizontal (moves at most min(0.75 ATR, 1% of price) over the span), the pattern is an ascending or descending triangle instead.
- A prior trend sets the assumed direction (the textbook reads the triangle as a continuation pattern); a listed candidate without one is still valid and prints an undetermined direction.
- Percentage moves are daily-chart figures: on every timeframe judge the prior move in ATR, and never downgrade a listed candidate for missing a percentage move or a calendar duration.
- The pattern is confirmed when price decisively closes outside either trendline.
- Engine rule: boundary lines through confirmed swing pivots — the best window of the last 8 down to 5 pivots (the one whose pivots touch their lines most often), grown back to at most 16 pivots while it stays the same pattern and keeps every touch — each line containing every bar of the pattern within 0.25 ATR (a pivot within 0.35 ATR of a line touches it), never a regression fit, and the two lines must interleave (each keeps at least 2 touches from the other line's first touch on). The upper line falls and the lower line rises, each at least 1.5 ATR over the span (a line moving no more than min(0.75 ATR, 1% of price) is flat — an ascending/descending triangle instead; a move in between is not drawn), each with at least 2 touches, and the end width is at most 0.7× the start width. Direction = the prior trend (a ≥2 ATR close change over the 20 bars before the pattern; none → undetermined, no target). Minimum 15 bars, and a height (width at the first touch) of at least 2.5 ATR and a minimum share of price (0.5% on 5–30 minute, 1% on 1–4 hour, 3% on daily, 6% on weekly bars). The chart draws each line solid from its first to its last confirmed touch and continues it dashed to the bar where the printed value is read (for the breakout-side line, the break bar: the first close beyond it, else the last bar). Status `failed breakout`: after the breakout line's last touch a close went beyond it by more than 0.25 ATR and the last close is back inside — the pattern stays listed and drawn (its structure is intact) but price already broke the line once and came back, so report the breakout as failed and unconfirmed, not as a plain untested `forming` and not as a confirmed break (`broken` means the last close is outside).

## Confidence Weight Rationale

confidence_weight: 0.5 — Bulkowski (thepatternsite.com/st.html, bull market): breakouts are upward 60% of the time; break-even failure rate 25% (up) / 37% (down); 58% / 36% meet the price target; performance rank 36 of 39 (up) / 34 of 36 (down) — "performance is awful." Weight: median of the up/down failure rates (31%) → > 30% → 0.5. The pattern provides no reliable directional edge on its own; its value comes primarily from the volatility compression signal; the breakout side is set only by a close outside a trendline.

Factors that increase confidence:
- Strong prior trend present before the triangle
- 3+ touches on each trendline
- Clear volume decline as the triangle narrows
- Breakout direction aligns with the prior trend

Factors that decrease confidence:
- No clear prior trend (range-bound market)
- Breakout direction opposes the prior trend
- High volume maintained during the pattern without resolution

## Key Signals

- **Volume contraction**: Volume should decline progressively as the triangle narrows. This is the primary indicator that a decisive breakout is approaching — the compression of both price and volume precedes expansion.
- **Breakout with volume surge**: A close outside either trendline accompanied by a significant volume increase confirms the directional move. Low-volume breakouts are prone to reversal.
- **Prior trend alignment**: The breakout is most reliable when it occurs in the direction of the trend that preceded the triangle formation. A breakout against the prior trend requires stronger volume confirmation.
- **Breakout timing**: Breakouts typically come around three-quarters of the way to the apex (Bulkowski st.html). The prompt does not print the apex, so do not state how far along the triangle is.
- **Momentum buildup**: RSI or MACD showing a trend within the triangle (even while price consolidates) can foreshadow the breakout direction.

## False Positive Conditions

- **No prior trend**: Without a move of at least 2 ATR over the 20 bars before the pattern the direction is undetermined and `geometry` is null. With one, it sets the assumed direction, but the breakout side is still open — Bulkowski (st.html) measures breakouts up 60% / down 40%.
- **Low-volume breakout**: A breakout without volume confirmation is unreliable. Price often reverses back into the triangle, creating a false breakout trap.
- **Whipsaw in narrow range**: As the triangle narrows, small moves can breach a trendline within a bar without confirming a true breakout. Wait for a closing break.
- **Confusion with wedge**: A wedge has both lines sloping the same way. Unequal steepness alone does not disqualify a listed triangle.

## Entry/Exit Considerations

- **Pattern geometry (for the `geometry` field)**: `direction` = the prior-trend direction ('up' after a rise of at least 2 ATR in the close over the 20 bars before the pattern start, 'down' after a fall) — a symmetrical triangle is a continuation pattern, and the computed geometry assumes it. `breakoutLevel` = the trendline on that side at the break bar (the first close beyond it; the last bar while unbroken) (the upper trendline for 'up', the lower for 'down'); `extremeLevel` = the breakout level minus (up) or plus (down) the triangle height (the width between the trendlines at the first touch — their widest point); `invalidationLevel` = the last confirmed touch of the opposite trendline (a fixed pivot price, not the line's current value). If the candidate is printed as 'Direction: undetermined (no prior trend)', it lists both boundaries and the height only — set `geometry` to null and state no target. Copy these values from `## Chart Pattern Candidates (computed)` only when this pattern instance is listed there (set its Candidate id as candidateId); when it is not listed, describe it in `summary` only, never as a patternSummaries entry — only listed patterns carry levels and targets, and a detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or risk/reward ratio yourself — the app derives those from `geometry` and appends them to keyPrices (측정 목표가, 보수 목표가(50%)).
- **Stop-loss reference level**: The opposite trendline's last confirmed touch (a fixed pivot price, not the line's current value) serves as the invalidation level. For an upward breakout, the ascending support trendline is the stop reference. For a downward breakdown, the descending resistance trendline is the stop reference.
- **Direction uncertainty**: When the breakout direction is uncertain, the triangle itself signals an impending volatility expansion — prepare for both scenarios.

Note: These are analytical reference points for technical analysis, not trading recommendations.

## AI Analysis Instructions

When this pattern is detected, include the following in the analysis response:

- **keyPrices**: Include the printed breakout level and the printed resistance/support touch prices (undirected candidate: the two printed boundaries). Do not project an apex or a trendline value — the prompt does not print one.
- **patternSummaries**: Describe the printed status (`forming`: the last close is not beyond the breakout level and no close after the breakout line's last touch went past it by more than 0.25 ATR; `broken`: the last close is beyond it; `failed breakout`: a close after the breakout line's last touch went past it by more than 0.25 ATR and the last close is back inside, so the break is unconfirmed), the number of trendline touches on each side, and the prior trend direction (context only — do not forecast the breakout side from it; Bulkowski's measured split is up 60% / down 40%).
- **Volume context**: State whether volume is declining as expected during formation and whether a volume surge confirmed the breakout. Note the volume level relative to the recent average. Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- **Completion status**: Clearly indicate whether the triangle is still forming (direction unresolved — measured split up 60% / down 40%) or confirmed by a close outside a trendline.
- **geometry**: For a listed pattern instance (with a Candidate id), fill `patternSummaries[].geometry` = `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the Entry/Exit Considerations definition above. An unlisted pattern is described in `summary` only; a detected:false entry has `geometry` and `candidateId` null. Never state a computed measured target, conservative target, or risk:reward ratio yourself — the app derives those from `geometry`.

<!-- PROMPT_DIGEST:START -->
대칭삼각형 (Symmetrical Triangle) — neutral continuation. Bulkowski's study (literature, US stocks; not measured by SIGLENS, so describe it in words: never quote its percentages, call them a probability or restate them as a ratio such as 50% or 반반): it broke up somewhat more often than down, failures were common (more after down-breaks) and it ranked near the bottom — weak on its own.

### Detection
- Descending resistance trendline connecting ≥2 progressively lower highs.
- Ascending support trendline connecting ≥2 progressively higher lows.
- Two trendlines converge toward an apex (range compresses).
- Minimum 15 bars for validity.
- Both trendlines need meaningful slopes — if either nearly horizontal (moves ≤ min(0.75 ATR, 1% of price) over the span) it is an ascending/descending triangle instead.
- Prior trend sets the assumed direction (textbook continuation); a listed candidate without one is still valid (direction undetermined).
- % moves on daily charts do not carry over: judge the prior move in ATR on every timeframe, and never downgrade a listed candidate for missing a % move or a calendar duration.
- Confirmed when price decisively CLOSES outside either trendline.
- Engine: lines through confirmed pivots (window 8→5 pivots, grown back to ≤16 while all touches kept), bars contained within 0.25 ATR, touch = within 0.35 ATR, lines interleave (≥2 touches each from the other's first touch); upper falling and lower rising, each ≥1.5 ATR (flat = ≤min(0.75 ATR, 1% price) → other triangle; in between = not drawn), ≥2 touches each, end width ≤0.7× start; direction = the prior trend (a ≥2 ATR close change over the 20 bars before the pattern; none → undetermined, no target); ≥15 bars; height ≥2.5 ATR and ≥0.5% (5–30 min) / 1% (1–4 h) / 3% (daily) / 6% (weekly) of price (a listed candidate already meets these). Lines drawn solid first→last touch, dashed to the bar the printed value is read. Status `failed breakout` = a close beyond the breakout line by >0.25 ATR after its last touch, last close back inside: structure intact but the break failed — not plain `forming`, not a confirmed break (`broken` = last close outside).

### Grading
- Increase: strong prior trend; 3+ touches per trendline; clear volume decline as triangle narrows; breakout aligns with prior trend.
- Decrease: no clear prior trend (range-bound); breakout opposes prior trend; high volume maintained without resolution.
- In his study breakouts typically came around three-quarters of the way to the apex; the apex is not printed, so do not state how far along the triangle is.
- Volume contraction as it narrows is the primary tell that a decisive breakout nears.

### False positives
- No move of ≥2 ATR over the 20 bars before the pattern → direction undetermined, `geometry` null. With one, it sets the assumed direction, but the breakout side is still open (Bulkowski: only mildly tilted up).
- Low-volume breakout → often reverses (false-breakout trap).
- Narrow-range whipsaw: within-bar breach without close → wait for closing break.
- Both lines sloping the same way → wedge; unequal steepness alone does not disqualify a listed triangle.

### Geometry (do not calculate targets)
`geometry` = { direction: the prior-trend direction (≥2 ATR close change over the 20 bars before the pattern), breakoutLevel: the trendline on that side at the break bar (the last bar while unbroken) (upper for up, lower for down), extremeLevel: breakout ∓ the triangle height (width at the first touch), invalidationLevel: the last confirmed touch of the opposite trendline }. If the candidate says 'Direction: undetermined (no prior trend)', set geometry to null (no target). Copy from `## Chart Pattern Candidates (computed)` only when this instance is listed there (with its Candidate id); when not listed, describe it in `summary` only, never as a patternSummaries entry. A detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or R:R yourself — the app derives them from `geometry` into keyPrices (측정 목표가, 보수 목표가(50%)).

### Output
- keyPrices: the printed breakout level and the printed resistance/support touch prices (undirected: the two printed boundaries). Do not project an apex or a trendline value.
- patternSummaries: status as printed (`forming` = the last close is not beyond the breakout level and no close after the breakout line's last touch went past it by more than 0.25 ATR / `broken` / `failed breakout`, as defined under Engine); touches per side; prior trend direction (context only, not a breakout forecast).
- Volume context: declining during formation? surge confirmed breakout? volume vs recent average. Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- Completion status: forming (direction unresolved) vs confirmed by close outside a trendline.
- geometry: `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the definition above — never a computed target or R:R; only for a listed instance, else `geometry` and `candidateId` null.
- trend: neutral until breakout; set by realized breakout direction.
<!-- PROMPT_DIGEST:END -->
