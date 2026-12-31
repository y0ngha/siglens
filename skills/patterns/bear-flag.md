---
name: 하락깃발
description: 급격한 하락 후 상향 평행 채널에서 조정을 거치는 약세 연속 패턴
type: pattern
category: continuation_bearish
pattern: bear_flag
indicators: []
confidence_weight: 0.5
display:
  chart:
    show: true
    type: line
    color: "#ef5350"
    label: "깃발 하단"
gating:
  tier: gated
  signal_kind: event
  triggers: [bear_flag]
token_cost: 1211
digest_hash: "912ddfd3"
digest_text_hash: "6d19a07f"
---

## Detection Criteria

- A strong, steep downward move (the flagpole) must precede the pattern. The flagpole should show above-average volume and a clear directional decline.
- The flag is an upward or horizontal parallel channel that forms after the flagpole. The upper and lower boundaries of the channel should be roughly parallel.
- The flag should be relatively short in duration compared to the flagpole — 5-20 bars (on daily charts Bulkowski puts flags at under 3 weeks). The flag should retrace no more than 50% of the flagpole.
- Percentage moves are daily-chart figures. On other timeframes count bars (flag 5-20) and judge the pole in ATR; never downgrade a listed candidate for missing a calendar duration or a percentage move.
- Volume should noticeably decline during the flag formation, indicating temporary relief rather than accumulation.
- The flag should slope upward against the prior downtrend, or move sideways. A downward-sloping flag is less reliable as a Bear Flag.
- The pattern is confirmed when price closes below the lower boundary of the flag channel with increased volume.
- Engine rule: Pivots are confirmed swings: a swing counts once price reverses 1.5 ATR from it, measured with the ATR of the bar that confirms it, so a confirmed pivot never moves when bars are added, and no bar is both a swing high and a swing low. The pole is two consecutive confirmed swing pivots (base → bottom) at least 3 ATR and 0.5% (5–30 minute), 1% (1–4 hour), 3% (daily) or 6% (weekly) of price apart within 20 bars; the flag is the 5–20 bars after the pole bottom, pulling back no more than 50% of the pole, with no flag bar running past the pole's end by more than 0.5 ATR, and the channel starts at most 50% of the pole tall. The flag channel is fitted on the flag's own swing highs and lows (at least 2 touches per line that the other line lacks, counted bars at least 2 apart; the two lines must overlap in time). It is a flag when the width ratio (end over start, first to last touch) is above 0.7× and at most 1.15× and neither edge falls with the pole by more than min(0.75 ATR, 1% of price); a narrower (≤0.7×) channel is a pennant, anything else is not a flag; the flag-or-pennant label is fixed by the shortest flag that first qualified, so it does not flip as bars are added. If the newest bars have already left the channel the fit is retried on a shorter flag (down to 5 bars) so the breakout reads as a break; if the flag ends before the last bar, the next bar must be outside the channel (otherwise it is a box, not a flag). The flag's age is counted to its fitted end: it stays listed after its breakout while the last bar is at most max(20 bars, half of the pole-base-to-flag-end span) past that end and the pattern is not spent. The chart continues the breakout-side channel line dashed to the last bar and the opposite line to the flag's end. Status `failed breakout`: after the breakout line's last touch a close went beyond it by more than 0.25 ATR and the last close is back inside — the pattern stays listed and drawn (its structure is intact) but price already broke the line once and came back, so report the breakout as failed and unconfirmed, not as a plain untested `forming` and not as a confirmed break (`broken` means the last close is outside).

## Confidence Weight Rationale

confidence_weight: 0.5 — Bulkowski (thepatternsite.com/flags.html, bull market; flags are measured over the short-term price swing, so they are not ranked): break-even failure rate 45% for downward / 44% for upward breakouts; 46% meet the price target; average decline 8%. The page pools bull and bear flags (breakout upward 60% overall) and gives no bear-flag-specific direction split, so no direction adjustment is applied. Weight: failure > 30% → 0.5. The sharp decline followed by an orderly, low-volume bounce reflects the pause-and-continue nature of downtrending markets.

Factors that increase confidence:
- Flagpole shows a decline of at least 10% (daily bars; on other timeframes judge it in ATR) with above-average volume
- Flag retraces less than 38.2% of the flagpole
- Volume declines by 50%+ during the flag relative to the flagpole
- Flag duration is short (5-10 bars)
- Breakdown occurs with volume returning to flagpole levels

Factors that decrease confidence:
- Flagpole is shallow or slow (less like a panic move)
- Flag retraces more than 50% of the flagpole
- Volume increases during the flag (potential accumulation)
- Flag channel is too wide or loses parallel structure

## Key Signals

- **Flagpole strength**: The flagpole must be a strong, near-vertical decline with high volume. This establishes the bearish momentum context. A gradual decline does not create a valid flagpole. A listed candidate's pole already passed the engine's test (at least 3 ATR within 20 bars).
- **Volume decline in flag**: Volume should drop significantly during the upward flag formation. This shows that the bounce is a technical relief rally, not genuine accumulation.
- **Shallow retracement**: The flag should retrace a relatively small portion of the flagpole (ideally 25-38.2%). Deep retracements weaken the bearish continuation signal.
- **Breakdown with volume return**: When price breaks below the flag's lower channel line, volume should return to levels comparable to the flagpole. This confirms renewed selling pressure.
- **Tight channel structure**: The flag's parallel channel should be well-defined and relatively narrow. A widening channel reduces reliability.

## False Positive Conditions

- **Deep retracement (> 50%)**: If the flag retraces more than half the flagpole, bearish momentum has likely been broken and the pattern may be a potential reversal.
- **High volume in flag**: If volume increases during the upward flag, buyers may be accumulating rather than providing temporary relief, undermining the bearish continuation thesis.
- **Descending flag**: If the flag slopes downward (creating a falling wedge-like structure within a downtrend), it may indicate capitulation rather than consolidation.
- **No clear flagpole**: Without a sharp preceding decline, the "flag" is just an upward channel without the bearish momentum context that makes the pattern valid.
- **Support levels**: If the flagpole ends at a major historical support level, the flag may transition into a reversal base rather than continuing lower.

## Entry/Exit Considerations

- **Pattern geometry (for the `geometry` field)**: `breakoutLevel` = the lower flag channel line's value at the break bar (the first close beyond it; the last bar while unbroken); `extremeLevel` = the breakout level plus the flagpole height (pole base to pole bottom — so it is the pole's start price only when the flag line sits at the pole bottom); `direction` = 'down'; `invalidationLevel` = the flag's highest high after the pole bottom, up to the flag's last fitted bar (a later wick can pass it) — a fixed price. Copy these values from `## Chart Pattern Candidates (computed)` only when this pattern instance is listed there (set its Candidate id as candidateId); when it is not listed, describe it in `summary` only, never as a patternSummaries entry — only listed patterns carry levels and targets, and a detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or risk/reward ratio yourself — the app derives those from `geometry` and appends them to keyPrices (측정 목표가, 보수 목표가(50%)).
- **Target**: Lead with the conservative (50%) target; name the full measured target only as a distance.
- **Stop-loss reference level**: The flag's highest high after the pole bottom, up to its last fitted bar, serves as the invalidation level.
- **Speed of completion**: Bear Flags that resolve quickly (within 5-10 bars) tend to produce the strongest continuation moves, especially in fear-driven markets.

Note: These are analytical reference points for technical analysis, not trading recommendations.

## AI Analysis Instructions

When this pattern is detected, include the following in the analysis response:

- **keyPrices**: Include the flagpole base price, flagpole bottom price, flag upper channel, and flag lower channel.
- **patternSummaries**: Describe the printed status (`forming`: the last close is not beyond the breakout level and no close after the breakout line's last touch went past it by more than 0.25 ATR; `broken`: the last close is beyond it; `failed breakout`: a close after the breakout line's last touch went past it by more than 0.25 ATR and the last close is back inside, so the break is unconfirmed), the flagpole decline percentage and duration, the flag retracement depth relative to the flagpole, the flag slope direction, and the flag duration.
- **Volume context**: State whether volume confirms the pattern — high volume on flagpole, declining volume during the flag, and volume surge on breakdown. Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- **Completion status**: Clearly indicate whether the flag is still forming or confirmed by a close below the lower channel with volume.
- **geometry**: For a listed pattern instance (with a Candidate id), fill `patternSummaries[].geometry` = `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the Entry/Exit Considerations definition above. An unlisted pattern is described in `summary` only; a detected:false entry has `geometry` and `candidateId` null. Never state a computed measured target, conservative target, or risk:reward ratio yourself — the app derives those from `geometry`.

<!-- PROMPT_DIGEST:START -->
### Bear Flag (bearish continuation)

Geometry:
- Flagpole: strong steep near-vertical DOWN move first, with above-average volume. A listed candidate's pole already passed the engine's test (≥3 ATR within 20 bars).
- Flag: upward or horizontal parallel channel after flagpole; boundaries roughly parallel. Should slope UP against downtrend (or sideways); downward-sloping flag less reliable.
- Duration: short vs flagpole — 5–20 bars (Bulkowski: under 3 weeks on daily charts).
- % moves here are daily-chart figures. On other timeframes count bars (flag 5–20) and judge the pole in ATR; never downgrade a listed candidate for missing a calendar duration or a % move.
- Retrace ≤50% of flagpole.
- Volume declines noticeably during flag.
- Confirmed: close BELOW lower flag channel with increased volume.
- Engine: pivots = confirmed swings (1.5 ATR reversal measured with the confirming bar's ATR; fixed once confirmed; one pivot per bar); pole = two consecutive confirmed pivots ≥3 ATR and ≥0.5% (5–30 min) / 1% (1–4 h) / 3% (daily) / 6% (weekly) of price apart within 20 bars; flag = 5–20 bars after the pole bottom, pullback ≤50% of the pole, no bar >0.5 ATR past the pole end, channel start width ≤50% of the pole, channel through the flag's own swing highs/lows (≥2 touches per line that the other lacks, touches ≥2 bars apart); flag = width ratio >0.7× and ≤1.15×, neither edge falls with the pole by more than min(0.75 ATR, 1% price) (≤0.7× = pennant); label fixed by the shortest first-qualifying flag; if the flag ends before the last bar the next bar must be outside the channel (else box); age counted to the fitted end (≤max(20, half the span) bars, not spent). Status `failed breakout` = a close beyond the breakout line by >0.25 ATR after its last touch, last close back inside: structure intact but the break failed — not plain `forming`, not a confirmed break (`broken` = last close outside).

Literature — Bulkowski's study (literature, US stocks; not measured by SIGLENS, so describe it in words: never quote its percentages, call them a probability or restate them as a ratio such as 50% or 반반): down-breakouts failed often, fewer than half met target and the average decline was modest; not ranked (short swing).
- Increase: flagpole decline ≥10% (daily bars) with above-avg volume, flag retrace < 38.2%, volume drops 50%+ vs flagpole, flag duration 5–10 bars, breakdown volume returns to flagpole levels.
- Decrease: shallow/slow flagpole, retrace > 50%, volume rising in flag, channel too wide / loses parallel structure.

Signals: shallow retrace ideal 25–38.2%; breakdown volume should return to flagpole levels.

False positives / invalidation:
- Retrace > 50% = momentum broken, possible reversal.
- High volume in flag = accumulation.
- Descending flag (falling-wedge-like) = possible capitulation not consolidation.
- No clear flagpole = just an upward channel.
- Flagpole ending at major historical support may become reversal base.

### Geometry (do not calculate targets)
`geometry` = { breakoutLevel: the lower flag channel line at the break bar (the last bar while unbroken), extremeLevel: breakout plus the flagpole height (pole base to pole bottom), direction: 'down', invalidationLevel: the flag's highest high after the pole bottom, up to the flag's last fitted bar (a later wick can pass it) }. Copy from `## Chart Pattern Candidates (computed)` only when this instance is listed there (with its Candidate id); when not listed, describe it in `summary` only, never as a patternSummaries entry. A detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or R:R yourself — the app derives them from `geometry` into keyPrices (측정 목표가, 보수 목표가(50%)).
- Lead with the conservative (50%) target; name the full measured target only as a distance.

Output:
- keyPrices: flagpole base, flagpole bottom, flag upper channel, flag lower channel.
- patternSummaries: status as printed (`forming` = the last close is not beyond the breakout level and no close after the breakout line's last touch went past it by more than 0.25 ATR / `broken` / `failed breakout`, as defined under Engine), flagpole decline % & duration, flag retrace depth vs flagpole, flag slope direction, flag duration.
- Volume context: high on flagpole, declining in flag, surge on breakdown. Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- Completion status: forming vs confirmed (close below lower channel with volume).
- geometry: `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the definition above — never a computed target or R:R; only for a listed instance, else `geometry` and `candidateId` null.
- Include analytical-reference (not trading-recommendation) framing.
<!-- PROMPT_DIGEST:END -->
