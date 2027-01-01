---
name: 52주 신고가 모멘텀
description: 종가가 직전 52주 고가를 모두 넘어선 신고가와 저가를 모두 밑돈 신저가를 현재 강약과 추세 배열로 읽는 전략. George & Hwang(2004) 52주 고가 근접도 연구와 Minervini 추세 템플릿 기반
type: strategy
category: neutral
indicators: ['ma', 'dmi']
confidence_weight: 0.65
gating:
  tier: gated
  signal_kind: event
  triggers: [new_52w_high, new_52w_low]
  timeframes: [1Day, 1Week]
token_cost: 643
digest_hash: "07ed6204"
digest_text_hash: "ecc82fe9"
---

## Overview

A new 52-week high is one of the most-watched momentum events. The intuitive reading ("it has run too far, it must pull back") is the opposite of what the portfolio research found: ranked against other stocks, those near their 52-week high have tended to do better later than those far from it. That is a ranking result, not a forecast for one chart.

**What the core detects**

- `new_52w_high`: the latest close is above **every high** in the prior 52 weeks (a calendar window `[last − 365 days, last)`).
- `new_52w_low`: the latest close is below **every low** in the same window.
- The detector abstains unless the history reaches back at least 358 days, so a "new high" on a stock with less than a year of data never fires.
- The guide appears only when one of the two signals fired on the latest bar of a daily or weekly chart. The signal name is **not printed** anywhere in the prompt; tell the side from the line below.
- `## Loaded Window` prints a `- 52-week high <price> (<date>, …) / low <price> (<date>, …)` line. It includes the latest bar, so on a new high the high carries the latest bar's date, and on a new low the low does. `Window High` / `Window Low` in the same section cover every loaded bar, which can be longer than a year, so they are not the 52-week range.
- The next line, `- 52-week position: …% of the way from the low up to the high (nearer the …)`, places the price inside that range; at an extreme it reads `at the 52-week high` or `at the 52-week low`. Say which extreme the price is nearer to only from this line. The two percentages of the `52-week high` line each have their own base, so they are never compared with each other. When the position line is not printed, do not say which extreme is nearer.

## Evidence

- **George & Hwang, "The 52-Week High and Momentum Investing", Journal of Finance 59(5), 2004.** Ranking stocks by how close their price is to the 52-week high predicted future returns, and this nearness measure dominated past-return momentum (Jegadeesh–Titman) and industry momentum when tested together. Unlike past-return momentum, the 52-week-high strategy's profits did **not reverse** in the long run. Their explanation is anchoring: investors treat the 52-week high as a reference point and are slow to push price through it, so good news is absorbed with a lag.
- **Minervini trend template (practitioner framing, not a peer-reviewed study).** Mark Minervini screens leaders by requiring price above rising long-term moving averages (MA150 / MA200), the shorter averages stacked above the longer ones, and price near its 52-week high. The app computes MA 5 / 20 / 60 / 120 / 200 — use the ones that exist: MA(60) above MA(120) above MA(200). The slope of MA(200), which the original template also asks for, is not printed, so do not state it. (A close above MA(120)/MA(200) is not a separate check — a close above every high of the past year is always above those averages.) The `- MA:` line has no MA(50)/MA(150); never invent their values.

- **Outside the U.S. and after costs the evidence is weaker.** Liu, Liu & Ma ("The 52-week high momentum strategy in international stock markets", Journal of International Money and Finance 30(1), 2011) found profits in 18 of 20 markets, significant in 10, and no longer significant in most markets once transaction costs were counted.
- **SIGLENS's own daily measurement** (`MEASURED_SIGNAL_BASE_RATES`; 55 U.S. and 10 Korean symbols pooled, 2018-01 to 2026-11; events compared with matched dates over 1, 5, 10 and 20 bars): a new high showed no edge at any horizon, and new lows were not followed by further declines more often than matched dates.

## Interpretation

- **New 52-week high** = price is strong now, not an overbought sell signal. The picture is more complete when the moving averages are stacked upward (trend template met) and the finished bar's volume is above average.
- **New 52-week low** = price is weak now. It is not a measured forecast of further decline, and it is not a bottom either: do **not** call a bounce from a new low alone. A reversal needs separate evidence (e.g. a detected reversal pattern plus a break of structure).
- **Weekly bars**: the averages count weeks there (MA(60) is 60 weeks), so the trend template does not apply. Rest on the price side only.
- Overbought oscillators (RSI > 70, etc.) at a new high are normal in strong trends and do not by themselves argue against it.

## What the Evidence Does Not Support

- A precise hit rate, holding-period return, or price target for a single stock — the studies ranked portfolios, not individual breakouts. Never quote a percentage for this chart.
- Using a new 52-week low as a contrarian buy signal, or as a forecast that the fall continues.

## Confidence Weight Rationale

0.65 — peer-reviewed cross-sectional evidence (portfolio-level, monthly horizons), mixed outside the U.S. after costs. A single-stock daily event is a noisier application of it with no measured edge in SIGLENS's own data, and the Minervini template is practitioner experience.

## AI Analysis Instructions

Name the side from the `52-week high` line, take nearness to an extreme only from the `52-week position` line, check the template on daily charts only, cite the computed volume line, and set `trend` as a description of the current state, never as a forecast.

<!-- PROMPT_DIGEST:START -->
52주 신고가 모멘텀 (confidence_weight 0.65)
- Injected only on daily or weekly charts whose latest close is above every high (new high) or below every low (new low) of the prior 365 days. The signal name is not printed: tell the side from ## Loaded Window, where the `- 52-week high … / low …` line includes the latest bar. The side that fired carries the latest bar's date; quote its price from there. Which extreme the price is nearer to comes only from the next line, `- 52-week position: …% of the way from the low up to the high (nearer the …)` (or `at the 52-week high` / `at the 52-week low`); never compare the two percentages of the `52-week high` line, and say nothing about it when the position line is not printed. `Window High/Low` cover every loaded bar: never call them the 52-week range.
- Evidence: George & Hwang (Journal of Finance 2004): nearness to the 52-week high predicted future returns better than past returns and did not reverse in the long run. Portfolio-level ranking: never quote a hit rate, return or target for this chart. International evidence is mixed after trading costs (Liu, Liu & Ma 2011).
- New high = price is strong now, NOT an overbought sell signal; RSI > 70 at a new high is normal in strong trends. On SIGLENS daily data (55 U.S. + 10 Korean symbols, 2018-2026) a new high showed no measured edge.
- New low = price is weak now. It is not a measured forecast of further decline: on the same data new 52-week lows were not followed by further declines more often than matched dates. Do not call a bottom either; a reversal needs separate evidence (detected reversal pattern + structure break).
- Trend template (Minervini, practitioner framing, daily bars only): MA(60) > MA(120) > MA(200) from the `- MA:` line. A close above them is automatic at a new high, not a separate check. MA(50)/MA(150) are not in that line. The slope of MA(200) is not printed: do not state it. On weekly bars these averages count weeks, so the template does not apply: write "주봉에서는 판단하지 않음" and rest on the price side only.
- Never compute prices, targets, stops, or R:R.

### Output (one **label**: value per line)
**52주 신호**: [신고가 / 신저가]
**추세 템플릿**: [이평 배열 60>120>200을 보고 충족 / 부분 충족 / 미충족, 주봉이면 판단하지 않음]
**거래량 확인**: [계산된 거래량 라인 인용 / 확인 불가]
**해석**: [신고가 = 현재 강세(과매수 매도 신호 아님) / 신저가 = 현재 약세(추가 하락 예측도, 반등 판단도 아님)]
**상세 분석**: [근거와 한계, 과매수 지표와의 관계, 반대 신호와 리스크]
- trend describes the current state, not a forecast: bullish for a new high with the MA stack met (on weekly, for any new high); neutral for a new high without the stack; bearish for a new low.
<!-- PROMPT_DIGEST:END -->
