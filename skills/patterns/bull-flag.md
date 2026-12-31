---
name: 상승깃발
description: 급격한 상승 후 하향 평행 채널에서 조정을 거치는 강세 연속 패턴
type: pattern
category: continuation_bullish
pattern: bull_flag
indicators: []
confidence_weight: 0.5
display:
  chart:
    show: true
    type: line
    color: "#26a69a"
    label: "깃발 상단"
gating:
  tier: gated
  signal_kind: event
  triggers: [bull_flag]
token_cost: 1185
digest_hash: "e2841f5c"
digest_text_hash: "d75ad2fd"
---

## Detection Criteria

- A strong, steep upward move (the flagpole) must precede the pattern. The flagpole should show above-average volume and a clear directional move.
- The flag is a downward or horizontal parallel channel that forms after the flagpole. The upper and lower boundaries of the channel should be roughly parallel.
- The flag should be relatively short in duration compared to the flagpole — 5-20 bars (on daily charts Bulkowski puts flags at under 3 weeks). The flag should retrace no more than 50% of the flagpole.
- Percentage moves are daily-chart figures. On other timeframes count bars (flag 5-20) and judge the pole in ATR; never downgrade a listed candidate for missing a calendar duration or a percentage move.
- Volume should noticeably decline during the flag formation, indicating consolidation rather than distribution.
- The flag should slope downward against the prior uptrend, or move sideways. An upward-sloping flag is less reliable.
- The pattern is confirmed when price closes above the upper boundary of the flag channel with increased volume.
- Engine rule: Pivots are confirmed swings: a swing counts once price reverses 1.5 ATR from it, measured with the ATR of the bar that confirms it, so a confirmed pivot never moves when bars are added, and no bar is both a swing high and a swing low. The pole is two consecutive confirmed swing pivots (base → top) at least 3 ATR and 0.5% (5–30 minute), 1% (1–4 hour), 3% (daily) or 6% (weekly) of price apart within 20 bars; the flag is the 5–20 bars after the pole top, pulling back no more than 50% of the pole, with no flag bar running past the pole's end by more than 0.5 ATR, and the channel starts at most 50% of the pole tall. The flag channel is fitted on the flag's own swing highs and lows (at least 2 touches per line that the other line lacks, counted bars at least 2 apart; the two lines must overlap in time). It is a flag when the width ratio (end over start, first to last touch) is above 0.7× and at most 1.15× and neither edge rises with the pole by more than min(0.75 ATR, 1% of price); a narrower (≤0.7×) channel is a pennant, anything else is not a flag; the flag-or-pennant label is fixed by the shortest flag that first qualified, so it does not flip as bars are added. If the newest bars have already left the channel the fit is retried on a shorter flag (down to 5 bars) so the breakout reads as a break; if the flag ends before the last bar, the next bar must be outside the channel (otherwise it is a box, not a flag). The flag's age is counted to its fitted end: it stays listed after its breakout while the last bar is at most max(20 bars, half of the pole-base-to-flag-end span) past that end and the pattern is not spent. The chart continues the breakout-side channel line dashed to the last bar and the opposite line to the flag's end. Status `failed breakout`: after the breakout line's last touch a close went beyond it by more than 0.25 ATR and the last close is back inside — the pattern stays listed and drawn (its structure is intact) but price already broke the line once and came back, so report the breakout as failed and unconfirmed, not as a plain untested `forming` and not as a confirmed break (`broken` means the last close is outside).

## Confidence Weight Rationale

confidence_weight: 0.5 — Bulkowski (thepatternsite.com/flags.html, bull market; flags are measured over the short-term price swing, so they are not ranked): break-even failure rate 44% for upward / 45% for downward breakouts; 46% meet the price target; average rise 9%; breakout upward 60% of the time (all flags pooled). Weight: failure > 30% → 0.5. The structure — a sharp advance followed by an orderly, low-volume pullback — is clear and objective to detect, but the measured edge after the breakout is small.

Factors that increase confidence:
- Flagpole shows a gain of at least 10% (daily bars; on other timeframes judge it in ATR) with above-average volume
- Flag retraces less than 38.2% of the flagpole
- Volume declines by 50%+ during the flag relative to the flagpole
- Flag duration is short (5-10 bars)
- Breakout occurs with volume returning to flagpole levels

Factors that decrease confidence:
- Flagpole is shallow or slow (less like an impulse move)
- Flag retraces more than 50% of the flagpole
- Volume remains high during the flag (potential distribution)
- Flag channel is too wide or loses parallel structure

## Key Signals

- **Flagpole strength**: The flagpole must be a strong, near-vertical move with high volume. This establishes the momentum context. A weak, gradual advance does not create a valid flagpole. A listed candidate's pole already passed the engine's test (at least 3 ATR within 20 bars).
- **Volume decline in flag**: Volume should drop significantly during the flag formation. This shows that the pullback is orderly profit-taking, not aggressive selling.
- **Shallow retracement**: The flag should retrace a relatively small portion of the flagpole (ideally 25-38.2%). Deep retracements weaken the continuation signal.
- **Breakout with volume return**: When price breaks above the flag's upper channel line, volume should return to levels comparable to the flagpole. This confirms renewed buying interest.
- **Tight channel structure**: The flag's parallel channel should be well-defined and relatively narrow. A widening or chaotic flag structure reduces reliability.

## False Positive Conditions

- **Deep retracement (> 50%)**: If the flag retraces more than half the flagpole, the momentum has likely been broken and the pattern should be reclassified as a potential reversal setup.
- **High volume in flag**: If volume remains elevated during the flag, sellers are actively distributing rather than resting, which undermines the continuation thesis.
- **Ascending flag**: If the flag slopes upward (creating a rising wedge-like structure), the pattern is less reliable and may indicate a weakening trend rather than a healthy consolidation.
- **No clear flagpole**: Without a sharp preceding advance, the "flag" is just a downward channel without the momentum context that makes the pattern valid.

## Entry/Exit Considerations

- **Pattern geometry (for the `geometry` field)**: `breakoutLevel` = the upper flag channel line's value at the break bar (the first close beyond it; the last bar while unbroken); `extremeLevel` = the breakout level minus the flagpole height (pole base to pole top — so it is the pole's start price only when the flag line sits at the pole top); `direction` = 'up'; `invalidationLevel` = the flag's lowest low after the pole top, up to the flag's last fitted bar (a later wick can pass it) — a fixed price. Copy these values from `## Chart Pattern Candidates (computed)` only when this pattern instance is listed there (set its Candidate id as candidateId); when it is not listed, describe it in `summary` only, never as a patternSummaries entry — only listed patterns carry levels and targets, and a detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or risk/reward ratio yourself — the app derives those from `geometry` and appends them to keyPrices (측정 목표가, 보수 목표가(50%)).
- **Target**: Lead with the conservative (50%) target; name the full measured target only as a distance.
- **Stop-loss reference level**: The flag's lowest low after the pole top, up to its last fitted bar, serves as the invalidation level.
- **Speed of completion**: Bull Flags that resolve quickly (within 5-10 bars) tend to produce the strongest continuation moves.

Note: These are analytical reference points for technical analysis, not trading recommendations.

## AI Analysis Instructions

When this pattern is detected, include the following in the analysis response:

- **keyPrices**: Include the flagpole base price, flagpole top price, flag upper channel, and flag lower channel.
- **patternSummaries**: Describe the printed status (`forming`: the last close is not beyond the breakout level and no close after the breakout line's last touch went past it by more than 0.25 ATR; `broken`: the last close is beyond it; `failed breakout`: a close after the breakout line's last touch went past it by more than 0.25 ATR and the last close is back inside, so the break is unconfirmed), the flagpole gain percentage and duration, the flag retracement depth relative to the flagpole, the flag slope direction, and the flag duration.
- **Volume context**: State whether volume confirms the pattern — high volume on flagpole, declining volume during the flag, and volume surge on breakout. Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- **Completion status**: Clearly indicate whether the flag is still forming or confirmed by a close above the upper channel with volume.
- **geometry**: For a listed pattern instance (with a Candidate id), fill `patternSummaries[].geometry` = `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the Entry/Exit Considerations definition above. An unlisted pattern is described in `summary` only; a detected:false entry has `geometry` and `candidateId` null. Never state a computed measured target, conservative target, or risk:reward ratio yourself — the app derives those from `geometry`.

<!-- PROMPT_DIGEST:START -->
### Bull Flag (bullish continuation)

Geometry:
- Flagpole: strong steep near-vertical UP move first, with above-average volume. A listed candidate's pole already passed the engine's test (≥3 ATR within 20 bars).
- Flag: downward or horizontal parallel channel after flagpole; boundaries roughly parallel. Should slope DOWN against uptrend (or sideways); upward-sloping flag less reliable.
- Duration: short vs flagpole — 5–20 bars (Bulkowski: under 3 weeks on daily charts).
- % moves here are daily-chart figures. On other timeframes count bars (flag 5–20) and judge the pole in ATR; never downgrade a listed candidate for missing a calendar duration or a % move.
- Retrace ≤50% of flagpole.
- Volume declines noticeably during flag.
- Confirmed: close ABOVE upper flag channel with increased volume.
- Engine: pivots = confirmed swings (1.5 ATR reversal measured with the confirming bar's ATR; fixed once confirmed; one pivot per bar); pole = two consecutive confirmed pivots ≥3 ATR and ≥0.5% (5–30 min) / 1% (1–4 h) / 3% (daily) / 6% (weekly) of price apart within 20 bars; flag = 5–20 bars after the pole top, pullback ≤50% of the pole, no bar >0.5 ATR past the pole end, channel start width ≤50% of the pole, channel through the flag's own swing highs/lows (≥2 touches per line that the other lacks, touches ≥2 bars apart); flag = width ratio >0.7× and ≤1.15×, neither edge rises with the pole by more than min(0.75 ATR, 1% price) (≤0.7× = pennant); label fixed by the shortest first-qualifying flag; if the flag ends before the last bar the next bar must be outside the channel (else box); age counted to the fitted end (≤max(20, half the span) bars, not spent). Status `failed breakout` = a close beyond the breakout line by >0.25 ATR after its last touch, last close back inside: structure intact but the break failed — not plain `forming`, not a confirmed break (`broken` = last close outside).

Literature — Bulkowski's study (literature, US stocks; not measured by SIGLENS, so describe it in words: never quote its percentages, call them a probability or restate them as a ratio such as 50% or 반반): up-breakouts failed often, fewer than half met target and the average rise was modest; not ranked (short swing).
- Increase: flagpole gain ≥10% (daily bars) with above-avg volume, flag retrace < 38.2%, volume drops 50%+ vs flagpole, flag duration 5–10 bars, breakout volume returns to flagpole levels.
- Decrease: shallow/slow flagpole, retrace > 50%, volume high in flag (distribution), channel too wide / loses parallel structure.

Signals: shallow retrace ideal 25–38.2%; breakout volume should return to flagpole levels.

False positives / invalidation:
- Retrace > 50% = momentum broken, reclassify as potential reversal.
- High volume in flag = distribution.
- Ascending flag (rising-wedge-like) = less reliable.
- No clear flagpole = just a downward channel.

### Geometry (do not calculate targets)
`geometry` = { breakoutLevel: the upper flag channel line at the break bar (the last bar while unbroken), extremeLevel: breakout minus the flagpole height (pole base to pole top), direction: 'up', invalidationLevel: the flag's lowest low after the pole top, up to the flag's last fitted bar (a later wick can pass it) }. Copy from `## Chart Pattern Candidates (computed)` only when this instance is listed there (with its Candidate id); when not listed, describe it in `summary` only, never as a patternSummaries entry. A detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or R:R yourself — the app derives them from `geometry` into keyPrices (측정 목표가, 보수 목표가(50%)).
- Lead with the conservative (50%) target; name the full measured target only as a distance.

Output:
- keyPrices: flagpole base, flagpole top, flag upper channel, flag lower channel.
- patternSummaries: status as printed (`forming` = the last close is not beyond the breakout level and no close after the breakout line's last touch went past it by more than 0.25 ATR / `broken` / `failed breakout`, as defined under Engine), flagpole gain % & duration, flag retrace depth vs flagpole, flag slope direction, flag duration.
- Volume context: high on flagpole, declining in flag, surge on breakout. Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- Completion status: forming vs confirmed (close above upper channel with volume).
- geometry: `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the definition above — never a computed target or R:R; only for a listed instance, else `geometry` and `candidateId` null.
- Include analytical-reference (not trading-recommendation) framing.
<!-- PROMPT_DIGEST:END -->
