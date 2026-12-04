import {
    computeFinancialsScorecard,
    type FinancialsSnapshot,
} from '@y0ngha/siglens-core';
import { describe, expect, it } from 'vitest';
import { MESSAGE_CATALOGS } from '@/shared/test-utils/messageCatalogs';
import { compositeSummaryAxes } from '../../utils/compositeSummary';

const snapshot = (growth: number, margin: number, currentRatio: number) =>
    ({
        income: [{ netMargin: margin, operatingMargin: margin, revenue: 100 }],
        balance: [{ currentRatio, totalDebt: 10, totalEquity: 50, netDebt: 5 }],
        cashFlow: [
            {
                fcfMargin: 0.1,
                freeCashFlow: 10,
                operatingCashFlow: 12,
                capitalExpenditure: -2,
            },
        ],
        incomeGrowth: [{ growthOperatingIncome: growth }],
        financialGrowth: [
            {
                revenueGrowth: growth,
                netIncomeGrowth: growth,
                epsGrowth: growth,
                freeCashFlowGrowth: growth,
            },
        ],
        cashFlowGrowth: [{ growthOperatingCashFlow: 0.1 }],
    }) as unknown as FinancialsSnapshot;

/** ko 카탈로그 문장에 축 이름과 등급을 넣는다(화면이 `t()`로 하는 것과 같은 치환). */
function koSentence(axes: ReturnType<typeof compositeSummaryAxes>): string {
    const { compositeSummary, compositeSummaryAxis } =
        MESSAGE_CATALOGS.ko.widgets.financials;
    return compositeSummary
        .replace('{top}', compositeSummaryAxis[axes.top])
        .replace('{topGrade}', axes.topGrade)
        .replace('{bottom}', compositeSummaryAxis[axes.bottom])
        .replace('{bottomGrade}', axes.bottomGrade);
}

describe('compositeSummaryAxes', () => {
    /**
     * 화면은 core의 한국어 `summaryKo` 대신 같은 규칙으로 축을 골라 로케일 문장을 만든다. ko 문장이 core와
     * 갈라지면 규칙이 어긋났다는 뜻이다(축 고르기·동점 처리).
     */
    it.each([
        [0.3, 0.02, 2],
        [-0.2, 0.3, 0.5],
        [0.05, 0.1, 1.2],
        [0.5, 0.5, 3],
    ])(
        '성장 %s, 마진 %s, 유동비율 %s: ko 문장이 core summaryKo와 같다',
        (growth, margin, currentRatio) => {
            const scorecard = computeFinancialsScorecard(
                snapshot(growth, margin, currentRatio)
            );
            expect(koSentence(compositeSummaryAxes(scorecard))).toBe(
                scorecard.composite.summaryKo
            );
        }
    );

    it('점수가 같으면 앞선 축을 고르고, 최저 축은 최고 축을 뺀 나머지에서 고른다', () => {
        const axis = (score: number) => ({
            score,
            grade: 'C' as const,
            signals: [],
            metrics: [],
        });
        const axes = compositeSummaryAxes({
            growth: axis(50),
            quality: axis(50),
            solvency: axis(50),
            cash: axis(50),
            composite: { score: 50, grade: 'C', summaryKo: '' },
        });
        expect(axes.top).toBe('growth');
        expect(axes.bottom).toBe('quality');
    });
});
