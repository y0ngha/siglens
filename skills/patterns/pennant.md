---
name: 페넌트
description: 급격한 움직임 후 수렴하는 삼각형 형태의 조정을 거치는 연속 패턴
type: pattern
category: neutral
pattern: pennant
indicators: []
confidence_weight: 0.5
display:
  chart:
    show: true
    type: line
    color: "#78909c"
    label: "페넌트"
gating:
  tier: gated
  signal_kind: event
  triggers: [pennant]
token_cost: 1417
digest_hash: "e052a5a0"
digest_text_hash: "5923eb2e"
---

## Detection Criteria

- A strong, decisive move (the flagpole) must precede the pattern. The flagpole can be either bullish (Bull Pennant) or bearish (Bear Pennant) and must show above-average volume.
- After the flagpole, price consolidates in a converging symmetrical triangle shape (the pennant) — lower highs and higher lows compress the range.
- The pennant must be short in duration relative to the flagpole — typically 5-15 bars, and at most 20 for a listed candidate. The longer it lasts, the weaker its continuation bias.
- Percentage moves are daily-chart figures. On other timeframes count bars (pennant 5-20) and judge the pole in ATR; never downgrade a listed candidate for missing a calendar duration or a percentage move.
- Volume must decline significantly during the pennant formation, indicating a brief pause rather than a directional shift.
- The upper trendline must not rise and the lower must not fall, and both must have at least 2 touch points each.
- The pennant should retrace no more than roughly 38.2% of the flagpole at its widest point. This is a guideline, not a hard limit — some reliable pennants retrace up to 50%, but retracements beyond 50% materially weaken the continuation bias.
- The pattern is confirmed when price closes outside the pennant in the direction of the flagpole, with volume returning to above-average levels.
- Engine rule: Pivots are confirmed swings: a swing counts once price reverses 1.5 ATR from it, measured with the ATR of the bar that confirms it, so a confirmed pivot never moves when bars are added, and no bar is both a swing high and a swing low. The pole is two consecutive confirmed swing pivots (base → end) at least 3 ATR and 0.5% (5–30 minute), 1% (1–4 hour), 3% (daily) or 6% (weekly) of price apart within 20 bars; the flag is the 5–20 bars after the pole's end (top for bull, bottom for bear), pulling back no more than 50% of the pole, with no flag bar running past the pole's end by more than 0.5 ATR, and the channel starts at most 50% of the pole tall. The flag channel is fitted on the flag's own swing highs and lows (at least 2 touches per line that the other line lacks, counted bars at least 2 apart; the two lines must overlap in time). It is a pennant when the channel narrows to at most 0.7× its width (measured from the first to the last touch) with the upper line not rising and the lower line not falling by 1.5 ATR or more; the flag-or-pennant label is fixed by the shortest flag that first qualified, so it does not flip as bars are added. If the newest bars have already left the channel the fit is retried on a shorter flag (down to 5 bars) so the breakout reads as a break; if the flag ends before the last bar, the next bar must be outside the channel (otherwise it is a box, not a flag). The flag's age is counted to its fitted end: it stays listed after its breakout while the last bar is at most max(20 bars, half of the pole-base-to-flag-end span) past that end and the pattern is not spent. The chart continues the breakout-side channel line dashed to the last bar and the opposite line to the flag's end. Status `failed breakout`: after the breakout line's last touch a close went beyond it by more than 0.25 ATR and the last close is back inside — the pattern stays listed and drawn (its structure is intact) but price already broke the line once and came back, so report the breakout as failed and unconfirmed, not as a plain untested `forming` and not as a confirmed break (`broken` means the last close is outside).

## Distinguishing Pennant from Symmetrical Triangle

The key difference between a Pennant and a Symmetrical Triangle is the presence of a preceding flagpole:
- **Pennant**: Always preceded by a strong, sharp move (flagpole). Short duration (5-20 bars). Continuation bias comes from the flagpole's momentum context.
- **Symmetrical Triangle**: Forms independently without a flagpole. Usually longer. Direction bias comes from the prior trend, but with less momentum context.

If no clear flagpole precedes the converging trendlines, classify the pattern as a Symmetrical Triangle instead.

## Confidence Weight Rationale

confidence_weight: 0.5 — Bulkowski (thepatternsite.com/pennants.html, bull market; not ranked, measured over the short-term swing): break-even failure rate 54% for both upward and downward breakouts; 35% / 32% meet the price target; breakout upward 57% of the time (bull and bear pennants pooled). Bulkowski adds that pennants mark the midway point of a move only about 30% of the time. Weight: failure > 30% → 0.5. The mandatory flagpole gives momentum context, but the measured continuation edge is small — confirm with breakout volume and trend context.

Factors that increase confidence:
- Flagpole shows a move of at least 10% (daily bars; on other timeframes judge it in ATR) with significantly above-average volume
- Pennant retraces less than 25% of the flagpole
- Volume drops by 60%+ during the pennant relative to the flagpole
- Pennant duration is very short (5-10 bars)
- Breakout direction matches the flagpole direction with volume surge

Factors that decrease confidence:
- Weak flagpole (gradual move rather than sharp impulse)
- Pennant retraces more than 38.2% of the flagpole
- Volume remains elevated during the pennant
- Pennant lasts longer than 15 bars
- Breakout direction opposes the flagpole direction

## Key Signals

### Bull Pennant
- **Preceding upward flagpole**: A strong upward move with high volume establishes the bullish context.
- **Converging consolidation**: Price forms lower highs and higher lows in a symmetrical triangle shape.
- **Volume dry-up**: Volume declines dramatically during the pennant, showing that sellers are not pressing.
- **Upward breakout**: Price breaks above the pennant's upper trendline with renewed volume, confirming the bullish continuation.

### Bear Pennant
- **Preceding downward flagpole**: A strong downward move with high volume establishes the bearish context.
- **Converging consolidation**: Price forms lower highs and higher lows in a symmetrical triangle shape.
- **Volume dry-up**: Volume declines dramatically during the pennant, showing that buyers are not accumulating.
- **Downward breakdown**: Price breaks below the pennant's lower trendline with renewed volume, confirming the bearish continuation.

### Common Signals
- **Breakout volume surge**: The breakout must be accompanied by a significant return of volume. Low-volume breakouts are unreliable.
- **Tight convergence**: A tightly converging pennant (rapid narrowing) indicates a more imminent and forceful breakout.

## False Positive Conditions

- **No flagpole**: Without a preceding sharp move, the pattern is a symmetrical triangle, not a pennant. The flagpole is the defining feature.
- **Deep retracement**: If the pennant retraces more than 50% of the flagpole, the momentum has been significantly absorbed and continuation is less likely.
- **High volume during formation**: If volume stays elevated during the pennant, the consolidation includes active buying/selling rather than a pause, which may lead to a reversal instead.
- **Counter-direction breakout**: A breakout against the flagpole direction should be treated with extra skepticism. While possible, it requires very strong volume confirmation to be valid.
- **Unequal steepness**: A listed pennant may have lines of unequal steepness; do not relabel it.

## Entry/Exit Considerations

- **Pattern geometry (for the `geometry` field)**: `breakoutLevel` = the pennant trendline's value at the break bar (the first close beyond it; the last bar while unbroken) (the upper trendline for a bull pennant, the lower for a bear pennant); `extremeLevel` = the breakout level minus (bull) or plus (bear) the flagpole height (pole base to pole end); `direction` = 'up' for a bull pennant, 'down' for a bear pennant (the flagpole direction); `invalidationLevel` = the pennant's lowest low (bull) or highest high (bear) after the pole's end (top for bull, bottom for bear), up to the pennant's last fitted bar (a later wick can pass it) — a fixed price. Copy these values from `## Chart Pattern Candidates (computed)` only when this pattern instance is listed there (set its Candidate id as candidateId); when it is not listed, describe it in `summary` only, never as a patternSummaries entry — only listed patterns carry levels and targets, and a detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or risk/reward ratio yourself — the app derives those from `geometry` and appends them to keyPrices (측정 목표가, 보수 목표가(50%)).
- **Target**: Lead with the conservative (50%) target; name the full measured target only as a distance.
- **Stop-loss reference level**: The pennant's lowest low (bull) or highest high (bear) after the pole's end, up to its last fitted bar, serves as the invalidation level.
- **Speed**: Pennants that resolve quickly (within 5-10 bars) with strong volume tend to produce the best continuation moves.

Note: These are analytical reference points for technical analysis, not trading recommendations.

## AI Analysis Instructions

When this pattern is detected, include the following in the analysis response:

- **keyPrices**: Include the printed flagpole base, flagpole top (bull) or flagpole bottom (bear), flag upper channel and flag lower channel; the channel lines are the pennant trendlines.
- **patternSummaries**: Describe the pennant type (Bull or Bear), the printed status (`forming`: the last close is not beyond the breakout level and no close after the breakout line's last touch went past it by more than 0.25 ATR; `broken`: the last close is beyond it; `failed breakout`: a close after the breakout line's last touch went past it by more than 0.25 ATR and the last close is back inside, so the break is unconfirmed), the flagpole move percentage, the pennant retracement depth relative to the flagpole, the convergence tightness, and the pennant duration. Note how the pattern is distinguished from a Symmetrical Triangle.
- **Volume context**: State whether volume confirms the pattern — high volume on flagpole, dramatic volume decline during the pennant, and volume surge on breakout. Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- **Completion status**: Clearly indicate whether the pennant is still forming or confirmed by a close outside the trendline in the flagpole direction.
- **geometry**: For a listed pattern instance (with a Candidate id), fill `patternSummaries[].geometry` = `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the Entry/Exit Considerations definition above. An unlisted pattern is described in `summary` only; a detected:false entry has `geometry` and `candidateId` null. Never state a computed measured target, conservative target, or risk:reward ratio yourself — the app derives those from `geometry`.

<!-- PROMPT_DIGEST:START -->
페넌트 (Pennant): continuation (Bulkowski's study (literature, US stocks; not measured by SIGLENS, so describe it in words: never quote its percentages, call them a probability or restate them as a ratio such as 50% or 반반): failures common, most did not meet target, slightly more broke up than down). Flagpole + converging symmetrical-triangle consolidation. Bull (up flagpole) or Bear (down flagpole).

### Detection
- Strong decisive flagpole must PRECEDE pattern, on above-average volume. Bull = up move, Bear = down move.
- Pennant = converging symmetrical triangle (lower highs + higher lows compress range).
- Duration short vs flagpole: typically 5–15 bars, at most 20 for a listed candidate; the longer, the weaker the continuation bias.
- % moves here are daily-chart figures. On other timeframes count bars (pennant 5–20) and judge the pole in ATR; never downgrade a listed candidate for missing a calendar duration or a % move.
- Volume must decline significantly during pennant (pause, not directional shift).
- Upper line not rising, lower line not falling, ≥2 touches each.
- Retracement ≤~38.2% of flagpole at widest point (guideline; up to 50% can still be reliable; >50% materially weakens bias).
- Confirmed when price CLOSES outside pennant in flagpole direction with volume returning above-average.
- Engine: pivots = confirmed swings (1.5 ATR reversal measured with the confirming bar's ATR; fixed once confirmed; one pivot per bar); pole = two consecutive confirmed pivots ≥3 ATR and ≥0.5% (5–30 min) / 1% (1–4 h) / 3% (daily) / 6% (weekly) of price apart within 20 bars; flag = 5–20 bars after the pole's end (top for bull, bottom for bear), pullback ≤50% of the pole, no bar >0.5 ATR past the pole end, channel start width ≤50% of the pole, channel through the flag's own swing highs/lows (≥2 touches per line that the other lacks, touches ≥2 bars apart); pennant = width ratio ≤0.7× with upper line not rising and lower not falling ≥1.5 ATR; label fixed by the shortest first-qualifying flag; if the flag ends before the last bar the next bar must be outside the channel (else box); age counted to the fitted end (≤max(20, half the span) bars, not spent). Status `failed breakout` = a close beyond the breakout line by >0.25 ATR after its last touch, last close back inside: structure intact but the break failed — not plain `forming`, not a confirmed break (`broken` = last close outside).

### Pennant vs Symmetrical Triangle
- Pennant: always preceded by sharp flagpole; short (5–20 bars); continuation bias from flagpole momentum.
- Symmetrical Triangle: no flagpole; usually longer; bias from prior trend only.
- If NO clear flagpole precedes converging trendlines → classify as Symmetrical Triangle instead.

### Grading
- Increase: flagpole ≥10% move (daily bars) on high volume; retrace <25% of flagpole; volume drops 60%+ vs flagpole; duration 5–10 bars; breakout matches flagpole direction with volume surge.
- Decrease: weak/gradual flagpole; retrace >38.2%; volume stays elevated; lasts >15 bars; breakout opposes flagpole.
- Tight/rapid convergence → more imminent, forceful breakout.

### False positives
- No flagpole → it is a symmetrical triangle, not a pennant.
- Retrace >50% of flagpole (momentum absorbed).
- Elevated volume during formation (active trading, may reverse).
- Counter-flagpole breakout → treat skeptically, needs very strong volume.
- A listed pennant may have lines of unequal steepness; do not relabel it.

### Geometry (do not calculate targets)
`geometry` = { breakoutLevel: the pennant trendline at the break bar (the last bar while unbroken) (the upper trendline for a bull pennant, the lower for a bear pennant), extremeLevel: breakout ∓ the flagpole height (pole base to pole end), direction: 'up' for a bull pennant, 'down' for a bear pennant, invalidationLevel: the pennant's lowest low (bull) / highest high (bear) after the pole's end (top for bull, bottom for bear), up to the pennant's last fitted bar (a later wick can pass it) }. Copy from `## Chart Pattern Candidates (computed)` only when this instance is listed there (with its Candidate id); when not listed, describe it in `summary` only, never as a patternSummaries entry. A detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or R:R yourself — the app derives them from `geometry` into keyPrices (측정 목표가, 보수 목표가(50%)).
- Lead with the conservative (50%) target; name the full measured target only as a distance.

### Output
- keyPrices: flagpole base, flagpole top (bull) or flagpole bottom (bear), flag upper channel, flag lower channel (the printed labels; the channel lines are the pennant trendlines).
- patternSummaries: type (Bull/Bear); status as printed (`forming` = the last close is not beyond the breakout level and no close after the breakout line's last touch went past it by more than 0.25 ATR / `broken` / `failed breakout`, as defined under Engine); flagpole move %; retracement depth vs flagpole; convergence tightness; duration; note distinction from Symmetrical Triangle.
- Volume context: high on flagpole, dramatic decline during pennant, surge on breakout. Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- Completion status: forming vs confirmed by close outside trendline in flagpole direction.
- geometry: `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the definition above — never a computed target or R:R; only for a listed instance, else `geometry` and `candidateId` null.
- trend: bullish (Bull) / bearish (Bear) when confirmed.
<!-- PROMPT_DIGEST:END -->
