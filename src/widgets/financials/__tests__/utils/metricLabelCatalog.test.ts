import {
    computeFinancialsScorecard,
    type FinancialsSnapshot,
} from '@y0ngha/siglens-core';
import { describe, expect, it } from 'vitest';
import { LOCALES } from '@/shared/i18n/locales';
import { MESSAGE_CATALOGS } from '@/shared/test-utils/messageCatalogs';

/** 행 하나씩만 둔 스냅샷. 지표 목록은 값과 무관하게 core가 늘 같은 구성으로 낸다. */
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

const coreMetricIds = (): string[] => {
    const scorecard = computeFinancialsScorecard(SNAPSHOT);
    return [
        ...new Set(
            (['growth', 'quality', 'solvency', 'cash'] as const).flatMap(axis =>
                scorecard[axis].metrics.map(metric => metric.id)
            )
        ),
    ];
};

describe('widgets.financials.metricLabel 카탈로그', () => {
    /** core가 지표를 더하면 그 id의 번역이 없어 키가 그대로 보이므로, core가 실제로 내는 id를 모두 고정한다. */
    it.each(LOCALES)('%s 카탈로그에 core 지표 id가 모두 있다', locale => {
        const labels = MESSAGE_CATALOGS[locale].widgets.financials.metricLabel;
        for (const id of coreMetricIds()) {
            expect(labels).toHaveProperty(id);
            expect(typeof labels[id as keyof typeof labels]).toBe('string');
        }
    });
});
