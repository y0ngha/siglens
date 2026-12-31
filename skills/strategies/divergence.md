---
name: 다이버전스 전략
description: 가격과 RSI의 방향이 엇갈린 다이버전스 목록을 근거로 추세의 힘이 약해졌는지 읽는 전략
type: strategy
category: neutral
indicators: ['rsi']
confidence_weight: 0.55
overlay_kind: divergence
gating:
  tier: gated
  signal_kind: event
  triggers: [rsi_bullish_divergence, rsi_bearish_divergence]
token_cost: 550
digest_hash: "6d8d0f59"
digest_text_hash: "dea819c6"
---

## Overview

A divergence is a new price extreme that the oscillator does not confirm: momentum behind the latest swing is weaker than behind the one before. It is a warning about the running trend, not a timing signal.

This guide reads divergences **from the computed list only**. The engine finds regular RSI(14) divergences with the same rule that opens this guide's gate and prints them under `### Divergences` in `## Chart Overlay Candidates (computed)`, one line each:

`- id: div:rsi_… | skill: divergence | RSI bullish divergence: price <swing> → <swing>, RSI <value> → <value>` (or `RSI bearish divergence`).

A divergence is stated only when it is in that list. It is never derived by eye from the MACD histogram, Stochastic, RSI or any other line: the prompt prints the latest value of each oscillator, not its value at earlier swings.

---

## Divergence Types

| Type | Price | RSI | Meaning | Printed? |
|---|---|---|---|---|
| Regular bullish | Lower low | Higher low | Selling momentum is fading in a decline | Yes, when detected |
| Regular bearish | Higher high | Lower high | Buying momentum is fading in an advance | Yes, when detected |
| Hidden (bullish or bearish) | Holds its trend | Overshoots | Classically read as trend continuation | No: do not claim one |

**Not a divergence:** `macd_histogram_bullish_convergence` and `macd_histogram_bearish_convergence` in `### Indicator Agreement` mean the MACD histogram has been shrinking over the last bars. That is fading momentum, with no price swing compared.

---

## Reading a Listed Divergence

1. Copy its id into `candidateIds` and quote both price swings and both RSI values as printed.
2. **Confirmation** uses printed values only:
   - bullish: the latest `RSI(14)` is back above 30 after the second swing was below it, or the close is above the swing high between the two lows when that price is printed;
   - bearish: the latest `RSI(14)` is back below 70 after the second swing was above it, or the close is below the swing low between the two highs when that price is printed.
   When neither can be judged, the state is "확인 대기 중".
3. **Invalidation**: a close beyond the second swing of the pair (below the lower low for bullish, above the higher high for bearish).
4. Note a nearby support or resistance level as an observation, without a reliability claim.
5. This product is long-only: read a bearish divergence as a warning for holders.

When the last bar is still forming, say that the reading can change until it closes.

---

## Confidence Weight Rationale

confidence_weight: 0.55 — divergence is a widely used momentum warning, but no measurement supports it here: the divergence signals are anticipatory, so SIGLENS's signal base-rate table does not cover them. A divergence can persist through several swings before anything changes, especially in a strong trend.

---

## Limitations and Caveats

- **Never read a divergence alone.** In a powerful trend, regular divergence can appear at several consecutive swings before the trend turns. Check `### Trend (computed)` and `### Higher Timeframe` first.
- **Hidden divergence is not printed.** Do not claim one, and do not relabel a listed regular divergence as hidden.
- **5- and 15-minute charts** are noisier; say so when the chart is one.

---

## AI Analysis Instructions

Return the summary in **this exact structured format** (one `**label**: value` pair per line):

```
**감지된 다이버전스**: [Regular Bullish / Regular Bearish / 감지 없음]
**관련 오실레이터**: [RSI / 해당 없음]
**가격 패턴**: [목록 줄의 두 스윙 가격과 두 RSI 값을 그대로 인용]
**확인 상태**: [확인 완료 / 확인 대기 중 / 해당 없음 + 인쇄된 값으로 본 근거]
**신호 상태**: [다이버전스의 방향과 확인 정도]
**상세 분석**: [추세 맥락, 가까운 지지와 저항, 무효화 가격, 주의사항을 포함한 상세 분석 문단]
```

Additional output rules:
- If confirmation is pending, state the specific condition still missing.
- With no listed divergence, answer "감지 없음" and briefly describe the current momentum. A shrinking MACD histogram alone is fading momentum, not divergence.
- Set the `trend` field: `bullish` if a listed bullish divergence is confirmed, `bearish` if a listed bearish divergence is confirmed, `neutral` if none or unconfirmed.

<!-- PROMPT_DIGEST:START -->
다이버전스 전략 (confidence_weight 0.55)
Price makes a new extreme that RSI does not confirm: a warning that the running trend is losing momentum, not a timing signal.

SOURCE RULE: a divergence exists only if `### Divergences` under ## Chart Overlay Candidates (computed) lists it (`RSI bullish divergence: price … → …, RSI … → …` or `RSI bearish divergence: …`). Copy its id into candidateIds and quote its two swing prices and two RSI values as printed. Never derive a divergence by eye from the MACD histogram, Stochastic, RSI or any other line: they are printed as latest values, not swing histories. A hidden divergence is not printed: do not claim one. With no listed divergence, answer "감지 없음".
A shrinking MACD histogram alone (`macd_histogram_…_convergence`) is fading momentum, not divergence.

### Types
- Regular Bullish: price Lower Low + RSI Higher Low → selling momentum fading in a decline.
- Regular Bearish: price Higher High + RSI Lower High → buying momentum fading in an advance; treat as a warning for holders, never a short entry.

### Reading it
- Confirmation, from printed values only: bullish = latest RSI(14) back above 30 after a second swing below it, or a close above a printed swing high between the two lows; bearish = RSI back below 70 after a second swing above it, or a close below a printed swing low between the two highs. If neither can be judged → pending; name the missing condition.
- Invalidation: a close beyond the second swing.
- Not measured: make no reliability claim. In a strong trend regular divergence can repeat over several swings; check ### Trend and ### Higher Timeframe first. 5m/15m bars are noisier. A bar in progress can still change the reading.
- Support/resistance nearby = an observation, no strength claim.

### Output (one **label**: value per line)
**감지된 다이버전스**: [Regular Bullish / Regular Bearish / 감지 없음]
**관련 오실레이터**: [RSI / 해당 없음]
**가격 패턴**: [목록 줄의 두 스윙 가격과 두 RSI 값 인용]
**확인 상태**: [확인 완료 / 확인 대기 중 / 해당 없음 + 근거]
**신호 상태**: [신호의 방향과 확인 정도 / 명확한 신호 없음]
**상세 분석**: [추세 맥락, 가까운 지지/저항, 무효화 가격, 주의사항]
- trend: bullish if a listed bullish divergence is confirmed, bearish if a listed bearish one is confirmed, neutral if none/unconfirmed.
<!-- PROMPT_DIGEST:END -->
