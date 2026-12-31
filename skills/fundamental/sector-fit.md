---
name: 업종별 지표 선별 (Sector Fit)
description: 은행, 보험, 리츠, 경기민감 업종에서 오해를 부르는 지표를 가려내고 대신 볼 지표를 고르는 프레임.
category: fundamental
confidence_weight: 0.7
indicators: []
gating:
  tier: always_on
token_cost: 186
digest_hash: "1027b50f"
digest_text_hash: "8a143023"
---

# 업종별 지표 선별 프레임

같은 숫자도 업종에 따라 뜻이 다르다. `Company Profile`의 Sector와 Industry로 업종을 정하고, 재무제표 분석처럼 업종이 출력되지 않으면 이 프레임을 적용하지 않는다. 입력에 출력된 지표만 쓴다. 이 업종에 필요한데 입력에 없는 지표(순이자마진, 자본비율, 합산비율, FFO 등)는 수치도 판단도 쓰지 않는다.

## 업종별

| 업종 | 판단에 쓰지 않을 지표 | 대신 볼 지표(출력된 것) |
|---|---|---|
| 은행, 증권 | Debt Ratio, Current Ratio, EV/EBITDA, Altman Z, 영업현금흐름 | P/B와 ROE를 함께, P/E, ROA |
| 보험 | Debt Ratio, Current Ratio, EV/EBITDA, Altman Z | P/B와 ROE를 함께, P/E |
| 리츠 | P/E, EPS 성장률, Altman Z, Current Ratio | EV/EBITDA, 영업현금흐름, 매출 성장률, Debt Ratio(업종 특성상 높다) |
| 경기민감(소재, 에너지, 반도체, 자동차, 조선, 해운 등) | 한 해의 P/E, PEG, EPS 성장률 하나 | P/B, EV/EBITDA, Debt Ratio, Current Ratio |

## 이유

- **은행과 보험**: 예금과 보험 부채는 영업의 재료라서 일반 기업의 차입금과 뜻이 다르다. 그래서 기업가치(EV)와 부채비율 계열 지표가 맞지 않고, 자기자본 기준의 P/B와 ROE가 더 잘 맞는다. 은행과 증권의 영업현금흐름은 예금, 대출, 매매 잔고가 오가는 대로 크게 움직여 벌어들인 현금으로 읽기 어렵다.
- **리츠**: 순이익에서 부동산 감가상각을 빼므로 이익이 작아 보이고 P/E가 커진다. 업계는 감가상각을 되돌리고 매각 손익을 뺀 FFO를 쓰는데, 입력에는 FFO가 없다.
- **경기민감**: 이익이 정점일 때 P/E가 가장 낮고 바닥일 때 가장 높아지는 경향이 있다. 낮은 P/E가 싸다는 뜻이 아닐 수 있다.
- **Altman Z 원형**은 상장 제조업으로 만든 점수라 금융업과 리츠에는 맞지 않는다.

위에 없는 업종은 다른 프레임의 기준을 그대로 쓴다. 회사가 여러 사업을 하면 회사 설명에서 주력 사업을 보고 정하고, 불분명하면 적용하지 않는다.

## 가중치 근거

confidence_weight 0.7: 지표가 맞지 않는 이유는 회계 구조에서 나온다. 대신 볼 지표의 예측력은 SIGLENS가 측정하지 않았다.

## AI 프롬프트 활용

카테고리별 평가에서 맞지 않는 지표를 근거로 쓰지 않는다. 그 지표가 눈에 띄게 나쁘거나 좋으면 업종 특성이라는 점을 한 번만 말한다.

<!-- PROMPT_DIGEST:START -->
업종별 지표 선별 프레임
Company Profile의 Sector와 Industry로 업종을 정한다. 업종이 출력되지 않으면 적용하지 않는다. 입력에 출력된 지표만 쓰고, 없는 지표(순이자마진, 자본비율, FFO 등)는 수치도 판단도 쓰지 않는다.
- 은행, 증권: Debt Ratio, Current Ratio, EV/EBITDA, Altman Z, 영업현금흐름을 판단에 쓰지 않는다. 예금은 영업의 재료다. P/B와 ROE를 함께 보고 P/E, ROA를 덧붙인다.
- 보험: Debt Ratio, Current Ratio, EV/EBITDA, Altman Z를 판단에 쓰지 않는다. P/B와 ROE를 함께 보고 P/E를 덧붙인다.
- 리츠: P/E, EPS 성장률, Altman Z, Current Ratio를 판단에 쓰지 않는다. 부동산 감가상각이 순이익을 작게 만든다. EV/EBITDA, 영업현금흐름, 매출 성장률을 보고, Debt Ratio는 업종 특성상 높다는 점을 함께 말한다.
- 경기민감(소재, 에너지, 반도체, 자동차, 조선, 해운 등): 한 해의 P/E, PEG, EPS 성장률 하나로 판단하지 않는다. 이익 정점에서 P/E가 낮고 바닥에서 높은 경향이 있다. P/B, EV/EBITDA, Debt Ratio, Current Ratio를 본다.
맞지 않는 지표를 카테고리 평가의 근거로 쓰지 않는다. 그 값이 눈에 띄면 업종 특성이라고 한 번만 말한다. 그 밖의 업종은 다른 프레임의 기준을 그대로 쓴다.
<!-- PROMPT_DIGEST:END -->
