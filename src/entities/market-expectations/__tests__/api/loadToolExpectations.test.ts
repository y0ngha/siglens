const gate = vi.hoisted(() => ({ on: true }));
vi.mock('@/shared/config/marketExpectations', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/shared/config/marketExpectations')
    >()),
    get CRYPTO_DERIVS_ENABLED() {
        return gate.on;
    },
}));

vi.mock('server-only', () => ({}));
vi.mock('@/entities/market-expectations/api/liveExpectationsSource', () => ({
    liveExpectationsSource: {},
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    BREAKEVEN,
    CPI_PREDICTION,
    expectation,
    FIXTURE_AS_OF,
    FIXTURE_NOW,
    FIXTURE_ZQ,
    FOMC_PREDICTION,
    fredScalar,
} from '@/entities/market-expectations/__tests__/fixtures/displayFixtures';
import {
    loadExpectationsOutlook,
    loadToolExpectations,
    type ToolExpectationsDeps,
} from '@/entities/market-expectations/api/loadToolExpectations';
import type { ExpectationsSource } from '@/entities/market-expectations/lib/expectationsSource';
import type { ExpectationFamily } from '@/entities/market-expectations/model';

const DVOL = expectation({
    family: 'crypto_derivs',
    subject: 'dvol:BTC',
    source: 'deribit',
    sourceKind: 'derivatives',
    scalar: { value: 46.2, unit: 'percent' },
    primary: false,
});

const ITEMS: Partial<Record<ExpectationFamily, unknown[]>> = {
    policy_rate: [
        fredScalar('DFEDTARL', 3.5),
        fredScalar('DFEDTARU', 3.75),
        fredScalar('EFFR', 3.64),
        FOMC_PREDICTION,
    ],
    macro_print: [CPI_PREDICTION],
    bond_implied: [BREAKEVEN],
    crypto_derivs: [DVOL],
};

function makeSource(): ExpectationsSource & {
    readLatest: ReturnType<typeof vi.fn>;
    weekAgoMany: ReturnType<typeof vi.fn>;
} {
    return {
        readLatest: vi.fn(async (family: ExpectationFamily) => ({
            asOf: FIXTURE_AS_OF,
            items: (ITEMS[family] ?? []) as never,
        })),
        readZqRaw: vi.fn(async () => FIXTURE_ZQ),
        weekAgoMany: vi.fn(async () => ({})),
        listRecentOutcomes: vi.fn(async () => []),
    };
}

function deps(
    source: ExpectationsSource,
    readCalendar: ToolExpectationsDeps['readCalendar'] = async () => []
): ToolExpectationsDeps {
    return { source, readCalendar, now: () => FIXTURE_NOW };
}

beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('loadToolExpectations', () => {
    it('코인 파생까지 모든 가족을 읽고 코인 파생의 1주 전도 함께 묻는다', async () => {
        const source = makeSource();

        const view = await loadToolExpectations(
            { topic: 'crypto' },
            deps(source)
        );

        expect(
            source.readLatest.mock.calls.map(call => call[0]).toSorted()
        ).toEqual([
            'bond_implied',
            'crypto_derivs',
            'event_odds',
            'macro_print',
            'policy_rate',
            'positioning',
            'price_range',
        ]);
        expect(source.weekAgoMany).toHaveBeenCalledWith(
            expect.arrayContaining(['dvol:BTC']),
            FIXTURE_NOW
        );
        expect(view.items.map(item => item.subject)).toEqual(['dvol:BTC']);
    });

    it('지표 주제만 경제 캘린더를 읽고, 예상치를 컨센서스에 싣는다', async () => {
        const readCalendar = vi.fn(async () => [
            {
                dateEt: '2026-12-15 13:30:00',
                event: 'Inflation Rate MoM (Nov)',
                estimate: 0.25,
                unit: '%',
            },
        ]);

        const macro = await loadToolExpectations(
            { topic: 'macro' },
            deps(makeSource(), readCalendar)
        );
        await loadToolExpectations(
            { topic: 'rates' },
            deps(makeSource(), readCalendar)
        );

        expect(readCalendar).toHaveBeenCalledTimes(1);
        expect(macro.items[0]?.consensus).toEqual({
            estimate: 0.25,
            unit: '%',
            marketVsConsensus: 'in_line',
        });
    });

    it('캘린더 읽기가 실패해도 컨센서스만 비고 나머지는 그대로 나간다', async () => {
        const view = await loadToolExpectations(
            { topic: 'macro' },
            deps(makeSource(), async () => {
                throw new Error('fmp down');
            })
        );

        expect(view.items).toHaveLength(1);
        expect(view.items[0]?.consensus).toBeNull();
    });

    it('가족 하나의 읽기가 실패해도 그 가족만 비고 다른 주제는 답한다', async () => {
        const source = makeSource();
        source.readLatest.mockImplementation(
            async (family: ExpectationFamily) => {
                if (family === 'macro_print') throw new Error('redis down');
                return {
                    asOf: FIXTURE_AS_OF,
                    items: (ITEMS[family] ?? []) as never,
                };
            }
        );

        const macro = await loadToolExpectations(
            { topic: 'macro' },
            deps(source)
        );
        const rates = await loadToolExpectations(
            { topic: 'rates' },
            deps(source)
        );

        expect(macro.items).toEqual([]);
        expect(macro.missing).toEqual(['macro']);
        expect(rates.items.length).toBeGreaterThan(0);
    });
});

describe('loadToolExpectations: 저장소가 비어 있을 때(market-pulse 기대 단계가 꺼져 아무것도 쌓이지 않은 상태)', () => {
    it.each(['rates', 'macro'] as const)(
        '%s: 에러 없이 빈 항목과 missing으로 답한다',
        async topic => {
            const source = makeSource();
            source.readLatest.mockResolvedValue(null);
            source.readZqRaw = vi.fn(async () => null);

            const view = await loadToolExpectations({ topic }, deps(source));

            expect(view.items).toEqual([]);
            expect(view.asOf).toBeNull();
            expect(view.missing).toContain(topic);
        }
    );
});

describe('loadExpectationsOutlook', () => {
    it('금리·지표 가족만 읽는다', async () => {
        const source = makeSource();

        const outlook = await loadExpectationsOutlook(deps(source));

        expect(
            source.readLatest.mock.calls.map(call => call[0]).toSorted()
        ).toEqual(['macro_print', 'policy_rate']);
        expect(outlook?.event).toBe('US CPI month-over-month for 2026-11');
    });

    it('저장소가 비어 있으면 null이다', async () => {
        const source = makeSource();
        source.readLatest.mockResolvedValue(null);
        source.readZqRaw = vi.fn(async () => null);

        expect(await loadExpectationsOutlook(deps(source))).toBeNull();
    });
});
