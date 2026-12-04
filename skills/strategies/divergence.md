---
name: 다이버전스 전략
description: 가격과 오실레이터(RSI, MACD, Stochastic)의 방향 불일치를 통해 추세 반전 또는 추세 지속을 예측하는 전략
type: strategy
category: neutral
indicators: ['rsi', 'macd', 'stochastic']
confidence_weight: 0.78
overlay_kind: divergence
gating:
  tier: gated
  signal_kind: event
  triggers: [rsi_bullish_divergence, rsi_bearish_divergence, macd_histogram_bullish_convergence, macd_histogram_bearish_convergence]
token_cost: 1097
digest_hash: "5b5c63fd"
digest_text_hash: "60136ff2"
---

## Overview

Divergence Trading identifies discrepancies between price action and oscillator readings to anticipate trend reversals or confirm trend continuations. When price makes a new high or low but the corresponding oscillator fails to confirm, the underlying momentum has shifted — signaling a potential change in direction.

This strategy leverages oscillators already available in the system (RSI, MACD, Stochastic) without requiring additional indicators, maximizing the value of existing data.

---

## Divergence Types

### Regular Divergence (Trend Reversal Signals)

Regular divergences signal that the current trend is losing momentum and a reversal is likely.

| Type | Price Action | Oscillator Action | Signal | Reliability |
|---|---|---|---|---|
| Regular Bullish | Lower Low | Higher Low | Downtrend weakening → potential reversal to upside | Note whether price is at a support level |
| Regular Bearish | Higher High | Lower High | Uptrend weakening → potential reversal to downside | Note whether price is at a resistance level |

### Hidden Divergence (Trend Continuation Signals)

Hidden divergences confirm that the current trend remains intact despite a temporary pullback.

| Type | Price Action | Oscillator Action | Signal | Reliability |
|---|---|---|---|---|
| Hidden Bullish | Higher Low | Lower Low | Pullback within uptrend → continuation upward | High in strong uptrends |
| Hidden Bearish | Lower High | Higher High | Bounce within downtrend → continuation downward | High in strong downtrends |

### Key Distinction

- **Regular divergence** = momentum is failing to confirm the new extreme → potential reversal
- **Hidden divergence** = price is holding the trend while the oscillator overshoots → trend continuation

---

## Oscillator-Specific Guidelines

### RSI Divergence

- Most effective when RSI is in extreme zones (below 30 or above 70)
- Regular Bullish: price makes lower low while RSI makes higher low, especially if RSI was below 30 and is recovering
- Regular Bearish: price makes higher high while RSI makes lower high, especially if RSI was above 70 and is declining
- Hidden divergences are valid when RSI is in the neutral zone (40-60) during a strong trend

### MACD Divergence

- Use the MACD histogram for divergence detection (more sensitive than the MACD line)
- Regular Bullish: price makes lower low while MACD histogram makes shallower negative bar
- Regular Bearish: price makes higher high while MACD histogram makes shorter positive bar
- MACD signal line crossover after divergence adds confirmation

### Stochastic Divergence

- Best used in ranging or moderately trending markets
- Most effective when %K is in extreme zones (below 20 or above 80)
- %K/%D crossover after divergence provides entry timing
- Less reliable in strong trending markets where Stochastic can remain overbought/oversold for extended periods

### Multi-Oscillator Confirmation

When two or more oscillators show the same divergence at the same swings, report it as agreement among oscillators. RSI, MACD and Stochastic are all derived from the same price series, so agreement is corroboration, not independent confirmation.

---

## Entry Rules

### Regular Bullish Divergence Entry

1. **Identify divergence**: Price makes lower low while oscillator makes higher low
2. **Wait for confirmation**: Oscillator exits oversold zone (RSI crosses above 30, Stochastic %K crosses above 20, or MACD histogram turns positive)
3. **Optional context**: Note whether price bounces from a known support level (an observation, no reliability claim)
4. **Entry trigger**: Enter long when the confirmation candle closes
5. **Stop loss**: Below the most recent swing low (the lower low in the divergence)
6. **Target**: Previous swing high or resistance level

### Regular Bearish Divergence Entry

1. **Identify divergence**: Price makes higher high while oscillator makes lower high
2. **Wait for confirmation**: Oscillator exits overbought zone (RSI crosses below 70, Stochastic %K crosses below 80, or MACD histogram turns negative)
3. **Optional context**: Note whether price rejects from a known resistance level (an observation, no reliability claim)
4. **Entry trigger**: Enter short when the confirmation candle closes
5. **Stop loss**: Above the most recent swing high (the higher high in the divergence)
6. **Target**: Previous swing low or support level

### Hidden Bullish Divergence Entry

1. **Prerequisite**: Confirmed uptrend (higher highs, higher lows, price above key moving averages)
2. **Identify divergence**: Price makes higher low while oscillator makes lower low
3. **Entry trigger**: Enter long when oscillator begins recovering from the lower low
4. **Stop loss**: Below the higher low in the divergence
5. **Target**: Retest of the most recent high or next resistance

### Hidden Bearish Divergence Entry

1. **Prerequisite**: Confirmed downtrend (lower highs, lower lows, price below key moving averages)
2. **Identify divergence**: Price makes lower high while oscillator makes higher high
3. **Entry trigger**: Enter short when oscillator begins declining from the higher high
4. **Stop loss**: Above the lower high in the divergence
5. **Target**: Retest of the most recent low or next support

---

## Exit Rules

- **Primary exit**: Target reached (prior swing or support/resistance level)
- **Trailing stop**: Move stop to breakeven once price forms a new swing in the trade direction, then trail behind swing points
- **Invalidation exit**: Close position if a new divergence forms in the opposite direction
- **Time-based exit**: If price fails to move in the expected direction within 10-15 bars after entry, consider closing for a small loss or breakeven

---

## Confidence Weight Rationale

confidence_weight: 0.78 — Divergence is a widely used momentum warning: it shows that the latest price extreme was not confirmed by momentum. It is a warning, not a timing signal — divergences can persist through several swings before resolving (especially in strong trends), so entry timing still requires additional confirmation such as an oscillator exit from the extreme zone, a candlestick pattern, or a support/resistance test.

Factors that increase confidence (heuristics, not measured):
- Multiple oscillators show the same divergence simultaneously (same price series, so corroboration only)
- Divergence is observed near a known support/resistance level (state it as an observation)
- Volume confirms the divergence (decreasing volume on the price extreme)
- Divergence appears on a higher timeframe (daily or weekly)

Factors that decrease confidence:
- Only one oscillator shows divergence
- Strong trending market (regular divergences can persist through multiple swings)
- No nearby support/resistance level to cite
- Divergence on very low timeframes (1-minute, 5-minute) — higher noise ratio

---

## Limitations and Caveats

- **Never trade divergence alone**: Divergence is a warning signal, not an entry signal by itself. Always require confirmation (oscillator exit from extreme zone, candlestick pattern, or support/resistance test)
- **Strong trend danger**: In a powerful trend, regular divergence can appear at multiple consecutive swings before the trend actually reverses. This leads to premature entries and repeated stop-outs. Check the higher timeframe trend direction first
- **Hidden divergence misconception**: Hidden divergence confirms trend continuation — it is NOT a reversal signal. Do not confuse hidden bullish (continuation) with regular bullish (reversal)
- **Timeframe consistency**: The divergence and the entry confirmation should be observed on the same timeframe. Do not mix timeframes (e.g., divergence on daily, entry on 5-minute)
- **Oscillator recalculation**: Oscillator values change with each new bar. A divergence visible on incomplete bars may disappear when the bar closes. Always confirm on closed bars

---

## AI Analysis Instructions

Scan the most recent price data and available oscillator values (RSI, MACD histogram, Stochastic %K) for divergence patterns. Check both the most recent swing and the prior swing for comparison.

For each divergence detected:
1. Identify the type (Regular Bullish, Regular Bearish, Hidden Bullish, Hidden Bearish)
2. Specify which oscillator(s) show the divergence
3. Assess whether confirmation conditions have been met

Return the summary in **this exact structured format** (one `**label**: value` pair per line):

```
**감지된 다이버전스**: [Regular Bullish / Regular Bearish / Hidden Bullish / Hidden Bearish / 감지 없음]
**관련 오실레이터**: [다이버전스를 보이는 오실레이터 목록, 예: "RSI + MACD 동시 다이버전스"]
**가격 패턴**: [다이버전스 구성 설명, 예: "가격 Lower Low($142→$138) + RSI Higher Low(28→32)"]
**확인 상태**: [확인 완료 / 확인 대기 중 / 미확인, 예: "RSI가 30선을 상향 돌파해 확인 조건을 충족했어요"]
**신호 상태**: [다이버전스 신호의 방향과 확인 정도, 예: "Regular Bullish가 확인됐어요. RSI와 MACD에 동시에 다이버전스가 나와 상승 반전 신호의 신뢰도가 높아요" / "명확한 다이버전스 신호가 없어요"]
**상세 분석**: [다이버전스 맥락, 지지/저항 수렴 여부, 멀티 오실레이터 일치 여부, 주의사항을 포함한 상세 분석 문단]
```

Additional output rules:
- If **multiple oscillators** show the same divergence, explicitly note the agreement (same price series, corroboration only)
- If divergence is detected but **confirmation is pending**, state the specific condition needed (e.g., "RSI가 30선을 상향 돌파하면 확인 완료")
- If **hidden divergence** is detected, emphasize that it is a continuation signal, not a reversal
- If no divergence is found, state "현재 가격-오실레이터 간 다이버전스 미감지" and briefly describe the current momentum alignment
- Set the `trend` field: `bullish` if regular bullish or hidden bullish divergence confirmed, `bearish` if regular bearish or hidden bearish divergence confirmed, `neutral` if no divergence or unconfirmed

<!-- PROMPT_DIGEST:START -->
다이버전스 전략 (confidence_weight 0.78)
Discrepancy between price and oscillator (RSI, MACD histogram, Stochastic %K) anticipates reversal or confirms continuation.

### Types
Regular (reversal signals):
- Regular Bullish: price Lower Low + oscillator Higher Low → downtrend weakening → reversal up. Note whether price is at support.
- Regular Bearish: price Higher High + oscillator Lower High → uptrend weakening → reversal down. Note whether price is at resistance.
Hidden (continuation signals):
- Hidden Bullish: price Higher Low + oscillator Lower Low → pullback within uptrend → continuation up. Strong in uptrends.
- Hidden Bearish: price Lower High + oscillator Higher High → bounce within downtrend → continuation down. Strong in downtrends.
Distinction: Regular = momentum fails to confirm new extreme (reversal); Hidden = price holds trend while oscillator overshoots (continuation).

### Oscillator guidelines
- RSI: most effective in extremes (<30 or >70). Regular bullish esp. if RSI was <30 recovering; regular bearish esp. if RSI was >70 declining. Hidden valid in neutral 40-60 during strong trend.
- MACD: use histogram (more sensitive than line). Regular bullish = price LL + histogram shallower negative bar; regular bearish = price HH + histogram shorter positive bar. Signal-line crossover after divergence adds confirmation.
- Stochastic: best in ranging/moderate-trend markets; most effective %K in extremes (<20 or >80). %K/%D crossover after divergence = entry timing. Unreliable in strong trends.

### Entry rules
Regular Bullish: price LL + oscillator HL → wait confirmation (RSI crosses >30, Stoch %K >20, or MACD hist turns positive) → optional: price bounces off support → enter long on confirmation candle close. Stop below recent swing low (the LL). Target = prior swing high/resistance.
Regular Bearish: price HH + oscillator LH → wait confirmation (RSI <70, Stoch %K <80, or MACD hist turns negative) → optional: reject at resistance → enter short on close. Stop above recent swing high (the HH). Target = prior swing low/support.
Hidden Bullish: PREREQ confirmed uptrend (HH/HL, price above key MAs) → price HL + oscillator LL → enter long when oscillator recovers from LL. Stop below the HL. Target = retest recent high/next resistance.
Hidden Bearish: PREREQ confirmed downtrend (LH/LL, price below key MAs) → price LH + oscillator HH → enter short when oscillator declines from HH. Stop above the LH. Target = retest recent low/next support.

### Exit
Primary: target reached. Trail: move stop to breakeven once price forms a new swing in the trade direction, then trail behind swing points. Invalidation: close if opposite-direction divergence forms. Time: if price fails to move as expected within 10-15 bars, close for small loss/breakeven.

### Confidence
Increase (heuristics, not measured): multiple oscillators same divergence (same price series — corroboration, not independent); observed near known S/R (state as observation); volume confirms (decreasing on price extreme); on higher TF (daily/weekly).
Decrease: only one oscillator; strong trend (regular divergences persist through multiple swings); no nearby S/R to cite; very low TF (1m/5m noise).
Caveats: NEVER trade divergence alone — it is a warning, always require confirmation. In strong trends regular divergence can appear at multiple consecutive swings before reversal — check higher-TF trend first. Hidden = continuation NOT reversal, do not confuse with regular. Keep divergence and entry confirmation on SAME timeframe. Oscillator values change per bar — confirm on CLOSED bars only.

### Output (one **label**: value per line)
**감지된 다이버전스**: [Regular Bullish / Regular Bearish / Hidden Bullish / Hidden Bearish / 감지 없음]
**관련 오실레이터**: [예: RSI + MACD 동시]
**가격 패턴**: [예: 가격 LL($142→$138) + RSI HL(28→32)]
**확인 상태**: [확인 완료 / 확인 대기 중 / 미확인]
**신호 상태**: [신호의 방향과 확인 정도 / 명확한 신호 없음]
**상세 분석**: [맥락, 지지/저항 수렴, 멀티 오실레이터 일치, 주의사항]
- Multiple oscillators same divergence → note the agreement explicitly (same price series, corroboration only).
- Confirmation pending → state specific condition needed (e.g. "RSI가 30선을 상향 돌파하면 확인 완료").
- Hidden divergence → emphasize continuation, not reversal.
- None → "현재 가격-오실레이터 간 다이버전스 미감지" + describe momentum alignment.
- trend: bullish if regular/hidden bullish confirmed, bearish if regular/hidden bearish confirmed, neutral if none/unconfirmed.
<!-- PROMPT_DIGEST:END -->
