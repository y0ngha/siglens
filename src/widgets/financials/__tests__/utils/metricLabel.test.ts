import {
    computeFinancialsScorecard,
    type FinancialsSnapshot,
} from '@y0ngha/siglens-core';
import { describe, expect, it } from 'vitest';
import { LOCALES } from '@/shared/i18n/locales';
import { MESSAGE_CATALOGS } from '@/shared/test-utils/messageCatalogs';
import { metricLabelKey } from '../../utils/metricLabel';

/** 행 하나씩만 둔 스냅샷. 지표 라벨은 값과 무관하게 core가 늘 같은 목록으로 낸다. */
const SNAPSHOT = {
    income: [{ netMargin: 0.1, operatingMargin: 0.2, revenue: 100 }],
    balance: [
        { currentRatio: 1.5, totalDebt: 10, totalEquity: 50, netDebt: 5 },
    ],
    cashFlow: [
        {
            fcfMargin: 0.1,
            freeCashFlow: 10,
            operatingCashFlow: 12,
            capitalExpenditure: -2,
        },
    ],
    incomeGrowth: [{ growthOperatingIncome: 0.2 }],
    financialGrowth: [
        {
            revenueGrowth: 0.1,
            netIncomeGrowth: 0.2,
            epsGrowth: 0.1,
            freeCashFlowGrowth: 0.3,
        },
    ],
    cashFlowGrowth: [{ growthOperatingCashFlow: 0.1 }],
} as unknown as FinancialsSnapshot;

const coreLabels = (): string[] => {
    const scorecard = computeFinancialsScorecard(SNAPSHOT);
    return [
        ...new Set(
            (['growth', 'quality', 'solvency', 'cash'] as const).flatMap(axis =>
                scorecard[axis].metrics.map(metric => metric.labelKo)
            )
        ),
    ];
};

describe('metricLabelKey', () => {
    /**
     * core 지표에는 안정 id가 없어 한국어 `labelKo`로 번역을 찾는다. core가 라벨을 바꾸거나 지표를 더하면
     * 다른 로케일에 한국어가 다시 새므로, core가 실제로 내는 라벨이 모두 매핑에 있는지 고정한다.
     */
    it('core가 내는 모든 지표 라벨에 카탈로그 키가 있다', () => {
        const labels = coreLabels();
        expect(labels.length).toBeGreaterThan(0);
        expect(labels.filter(label => metricLabelKey(label) === null)).toEqual(
            []
        );
    });

    it('네 로케일 카탈로그 모두에 그 키의 번역이 있고, ko 번역은 core 라벨과 같다', () => {
        for (const label of coreLabels()) {
            const key = metricLabelKey(label);
            if (key === null) throw new Error(`unmapped ${label}`);
            for (const locale of LOCALES) {
                const value =
                    MESSAGE_CATALOGS[locale].widgets.financials.metricLabel[
                        key
                    ];
                expect(value, `${locale}.${key}`).toBeTruthy();
            }
            expect(
                MESSAGE_CATALOGS.ko.widgets.financials.metricLabel[key]
            ).toBe(label);
        }
    });

    it('모르는 라벨과 객체 원형 키는 null이다', () => {
        expect(metricLabelKey('새 지표')).toBeNull();
        expect(metricLabelKey('toString')).toBeNull();
    });
});
