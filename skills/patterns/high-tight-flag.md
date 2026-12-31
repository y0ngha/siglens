---
name: 하이 타이트 플래그
description: 봉 40개 안에 90% 이상 급등한 뒤 얕게 쉬어가는 강세 지속 패턴. 깃대 고점 상향 돌파로 확정
type: pattern
category: continuation_bullish
pattern: high_tight_flag
indicators: []
confidence_weight: 0.7
display:
  chart:
    show: true
    type: line
    color: "#26a69a"
    label: "깃대 고점"
gating:
  tier: gated
  signal_kind: event
  triggers: [high_tight_flag]
token_cost: 818
digest_hash: "68e1dc74"
digest_text_hash: "b57bc4db"
---

## Detection Criteria

- **Pole**: a rise of at least 90% from the pole base (lowest low) to the pole top (highest high) within 40 bars. Bulkowski (htf.html): "Price must rise at least 90% (shoot for a double) in 2 months or less." The rule fires realistically only on bars long enough for a 90% rise to occur within 40 bars (daily or longer); on short bar timeframes it effectively never does. The engine counts bars: 40 daily bars are about two months, 40 weekly bars are far longer than Bulkowski's limit.
- **Pole top**: the highest high among the last 31 bars, not exceeded by any earlier bar in its pole lookback (otherwise it is a lower high inside a longer consolidation).
- **Flag**: at least 3 bars after the pole top, giving back no more than 25% of the pole top. Bulkowski: it "usually doesn't look like a flag or pennant, just a pause in the price rise."
- **Confirmation**: a CLOSE above the highest peak in the pattern — usually the pole top. Bulkowski: "Only buy when price closes above the highest peak in the chart pattern (including the flagpole)" — his newer research found that a flag-trendline break "fail[s] too often."
- When this pattern matches, the engine reports it instead of bull_flag / pennant for the same pause.
- Engine rule: the pole and flag rules above (including the 31-bar window and the 3-bar minimum) are evaluated on the bars up to the last confirmed swing pivot rather than the last bar, so a breakout leg above the pole top does not replace the top. In addition the pole top must be a confirmed swing high and the flag low is a confirmed swing low after it; without one the pattern is not listed.

## Confidence Weight Rationale

confidence_weight: 0.7 — Bulkowski (thepatternsite.com/htf.html, bull market): break-even failure rate 15%; overall performance rank 30 of 39; *82% meet the price target, where "* Uses a half-height target"; throwback rate 67%. Weight: failure 15% → 11–20% → 0.7. Single-direction pattern (upward confirmation only), so no breakout-direction share applies. The low performance rank (30/39) despite the low failure rate means the post-breakout rise is often modest relative to the pole.

Factors that increase confidence:
- Tight flag — Bulkowski: "Tight flags perform better than loose ones"
- Receding volume in the flag (Bulkowski: "Recedes for best performance")
- Down-sloping top trendline in the flag (Bulkowski: tends to outperform)
- A pole near 45 degrees rather than near-vertical (Bulkowski: better post-breakout rise)

Factors that decrease confidence:
- Loose flag: price meanders, pokes outside the boundary, contains white space, or looks jagged (Bulkowski's definition)
- Pullback approaching the 25% give-back limit
- No close above the pole top yet — price may "drop or move horizontally for months" (Bulkowski)

## Key Signals

- **Close above the pole top**: the only confirmation.
- **Throwbacks are common**: 67% throw back after the breakout (Bulkowski) — a return toward the pole top is normal, not a failure by itself.
- **Pole extension**: a +90% pole means the stock is extended; volatility inside the flag is large in absolute terms.

## False Positive Conditions

- **Pole too small or too slow**: under +90%, or taking longer than ~40 bars — that is a regular bull flag or a trend, not a high tight flag.
- **Deep flag**: more than 25% give-back from the pole top.
- **Unconfirmed**: no close above the highest peak — Bulkowski warns early entries risk the pattern never confirming.
- **Short bar timeframes**: a +90% pole within 40 bars is implausible; treat a hit there with suspicion.

## Entry/Exit Considerations

- **Pattern geometry (for the `geometry` field)**: `breakoutLevel` = the pole top (a confirmed swing high — the flag's upper edge); `extremeLevel` = the pole base (lowest low within the pole lookback); `direction` = 'up'; `invalidationLevel` = the flag low (the lowest confirmed swing low after the pole top). Copy these values from `## Chart Pattern Candidates (computed)` only when this pattern instance is listed there (set its Candidate id as candidateId); when it is not listed, describe it in `summary` only, never as a patternSummaries entry — only listed patterns carry levels and targets, and a detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or risk/reward ratio yourself — the app derives those from `geometry` and appends them to keyPrices (측정 목표가, 보수 목표가(50%)).
- **Target**: Lead with the conservative (50%) target; name the full measured target only as a distance. The full pole height added at the pole top is an extreme target.
- **Target reliability**: Bulkowski's 82% figure uses a half-height target, not the full pole height — the conservative (50%) level is the realistic reference.

Note: These are analytical reference points for technical analysis, not trading recommendations.

## AI Analysis Instructions

When this pattern is detected, include the following in the analysis response:

- **keyPrices**: Flagpole base, flagpole top, flag low (printed as `flag lower channel`).
- **patternSummaries**: Pole gain (%) and length (bars), flag depth as % of the pole top, flag length, tight vs loose, and the printed status (`forming`: the last close is not beyond the breakout level and no close after the pattern's last confirmed point went past it by more than 0.25 ATR; `broken`: the last close is beyond it; `failed breakout`: a close after the pattern's last confirmed point went past it by more than 0.25 ATR and the last close is back inside, so the break is unconfirmed).
- **Volume context**: Whether volume receded during the flag and expanded on the breakout. Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- **Completion status**: Candidate until a close above the pole top.
- **geometry**: For a listed pattern instance (with a Candidate id), fill `patternSummaries[].geometry` = `{ breakoutLevel, extremeLevel, direction, invalidationLevel }` per the Entry/Exit Considerations definition above. An unlisted pattern is described in `summary` only; a detected:false entry has `geometry` and `candidateId` null. Never state a computed measured target, conservative target, or risk:reward ratio yourself — the app derives those from `geometry`.

<!-- PROMPT_DIGEST:START -->
하이 타이트 플래그 (High Tight Flag) — bullish continuation (Bulkowski's study (literature, US stocks; not measured by SIGLENS, so describe it in words: never quote its percentages, call them a probability or restate them as a ratio such as 50% or 반반): failures uncommon, below-average rank, most met a HALF-height target, throwbacks common).

### Detection
- Pole: ≥+90% from pole base (lowest low) to pole top (highest high) within 40 bars (Bulkowski: ≥90% in ≤2 months). Realistic only on daily or longer bars; 40 weekly bars are far longer than his limit.
- Flag: ≥3 bars after the pole top, give-back ≤25% of the pole top; usually just a pause, not a neat flag.
- Engine: the pole/flag rules are evaluated on bars up to the last confirmed pivot (not the last bar); pole top must be a confirmed swing high, flag low = a confirmed swing low after it (none yet → not listed).
- Replaces bull_flag / pennant for the same pause.
- Confirmed ONLY by a CLOSE above the highest peak (usually the pole top) — Bulkowski: flag-trendline breaks fail too often.

### Grading
- Increase: tight flag; receding flag volume; down-sloping flag top; pole near 45° rather than vertical.
- Decrease: loose flag (meanders, pokes outside, white space, jagged); give-back near 25%; no close above pole top yet (may drift for months).
- Throwback toward the pole top after breakout is common, not failure by itself.

### Geometry (do not calculate targets)
`geometry` = { breakoutLevel: the pole top (a confirmed swing high), extremeLevel: the pole base, direction: 'up', invalidationLevel: the flag low (the lowest confirmed swing low after the pole top) }. Copy from `## Chart Pattern Candidates (computed)` only when this instance is listed there (with its Candidate id); when not listed, describe it in `summary` only, never as a patternSummaries entry. A detected:false entry has `geometry` and `candidateId` null. Never compute a measured target, conservative target, or R:R — the app derives them from `geometry` into keyPrices (측정 목표가, 보수 목표가(50%)). Bulkowski's target result is for a half-height target, not the full one.
- Lead with the conservative (50%) target; name the full measured target only as a distance. The full pole height added at the pole top is an extreme target.

### Output
- keyPrices: flagpole base, flagpole top, flag low (printed as `flag lower channel`).
- patternSummaries: pole gain % & bars; flag depth % & bars; tight vs loose; status as printed: `forming` = the last close is not beyond the breakout level and no close after the pattern's last confirmed point went past it by more than 0.25 ATR / `broken` = the last close is beyond it / `failed breakout` = a close after the pattern's last confirmed point went past it by more than 0.25 ATR and the last close is back inside (unconfirmed). Every swing point of a listed candidate is already confirmed: never say one is still in progress.
- Volume: receding in flag, expanding on breakout. Compare volume only between bars shown in ## Recent Bar Data; if an earlier swing is outside it, say the volume comparison is not available.
- geometry per above — never a computed target or R:R; only for a listed instance, else `geometry` and `candidateId` null.
- trend: bullish; candidate until close above the pole top.
<!-- PROMPT_DIGEST:END -->
