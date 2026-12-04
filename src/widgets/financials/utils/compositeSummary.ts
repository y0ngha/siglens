/**
 * 종합 게이지 아래 한 줄 요약("수익성 우수(A), 현금창출력 주의(D)")에 넣을 축과 등급.
 *
 * core는 이 줄을 한국어 문자열(`composite.summaryKo`)로만 준다. 다른 로케일에서도 한국어로 나가서, 같은 규칙으로
 * 축을 다시 골라 `widgets.financials.compositeSummary` 카탈로그(로케일별 문장)로 그린다. 규칙은 core
 * `buildSummaryKo`와 같다: 점수가 가장 높은 축(같으면 앞선 축), 그 축을 뺀 나머지에서 가장 낮은 축(같으면 앞선 축).
 * 축 순서는 성장성, 수익성, 안정성, 현금창출력이다. ko 문장이 core의 `summaryKo`와 같은지는
 * `__tests__/utils/compositeSummary.test.ts`가 core 함수로 확인한다.
 *
 * core 후속: `composite`가 한국어 문장 대신 최고·최저 축 키(와 등급)를 주면 그 값을 그대로 쓰고 이 재선정을 지운다.
 */
import type {
    FinancialsAxis,
    FinancialsGrade,
    FinancialsScorecard,
} from '@y0ngha/siglens-core';
import { SCORECARD_AXES } from './axisLabels';

export interface CompositeSummaryAxes {
    readonly top: FinancialsAxis;
    readonly topGrade: FinancialsGrade;
    readonly bottom: FinancialsAxis;
    readonly bottomGrade: FinancialsGrade;
}

export function compositeSummaryAxes(
    scorecard: FinancialsScorecard
): CompositeSummaryAxes {
    const top = SCORECARD_AXES.reduce((best, axis) =>
        scorecard[axis].score > scorecard[best].score ? axis : best
    );
    const bottom = SCORECARD_AXES.filter(axis => axis !== top).reduce(
        (worst, axis) =>
            scorecard[axis].score < scorecard[worst].score ? axis : worst
    );
    return {
        top,
        topGrade: scorecard[top].grade,
        bottom,
        bottomGrade: scorecard[bottom].grade,
    };
}
