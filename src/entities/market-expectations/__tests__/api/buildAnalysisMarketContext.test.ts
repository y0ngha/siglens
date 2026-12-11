const gate = vi.hoisted(() => ({ on: true }));
vi.mock('@/shared/config/marketExpectations', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/shared/config/marketExpectations')
    >()),
    get CRYPTO_DERIVS_ENABLED() {
        return gate.on;
    },
}));

const store = vi.hoisted(() => ({
    data: new Map<string, unknown>(),
    ttl: new Map<string, number>(),
    reads: [] as string[],
}));

vi.mock('server-only', () => ({}));
vi.mock('@/shared/cache/redisClient', () => ({
    getRedisClient: () => ({
        get: async (key: string) => {
            store.reads.push(key);
            return store.data.get(key) ?? null;
        },
        set: async (key: string, value: unknown, options: { ex: number }) => {
            store.data.set(key, value);
            store.ttl.set(key, options.ex);
            return 'OK';
        },
    }),
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildAnalysisMarketContext } from '@/entities/market-expectations/api/buildAnalysisMarketContext';
import { mapKalshiEvent } from '@/entities/market-expectations/lib/mapKalshiEvent';
import type { MarketExpectation } from '@/entities/market-expectations/model';
import fedDecision from '@/shared/api/kalshi/__tests__/fixtures/kxfeddecision.json';
import { mapKalshiEvents } from '@/shared/api/kalshi/kalshiClient';
import { KALSHI_SERIES } from '@/shared/config/marketExpectations';
import {
    FIXTURE_AS_OF,
    FIXTURE_NOW,
    FIXTURE_ZQ,
    fredScalar,
} from '../fixtures/displayFixtures';

const ANALYSIS_KEY = 'market-expectations:analysis-inputs:v1';

function fomcItems(): MarketExpectation[] {
    const events = mapKalshiEvents(fedDecision);
    const series = KALSHI_SERIES.find(
        entry => entry.ticker === 'KXFEDDECISION'
    );
    if (!events.ok || series === undefined) throw new Error('fixture');
    return events.data.flatMap(event => {
        const mapped = mapKalshiEvent(event, series, FIXTURE_AS_OF);
        return mapped === null
            ? []
            : [{ ...mapped.expectation, primary: true }];
    });
}

/** 수집 tick이 쓰는 키와 모양 그대로 최신값을 심는다. */
function seedLatest(): void {
    store.data.set('mx:latest:v1:policy_rate', {
        asOf: FIXTURE_AS_OF,
        items: [
            // 12/9 결정 이후의 관측(12/10)이 들어온 목표 범위.
            ...[
                fredScalar('DFEDTARL', 3.5),
                fredScalar('DFEDTARU', 3.75),
                fredScalar('EFFR', 3.64),
            ].map(item => ({ ...item, asOf: '2026-12-10T00:00:00.000Z' })),
            ...fomcItems(),
        ],
    });
    store.data.set('mx:zq:raw', {
        asOf: FIXTURE_ZQ.asOf,
        contracts: FIXTURE_ZQ.contracts,
        missing: [],
    });
}

const params = {
    now: FIXTURE_NOW,
    assetClass: 'equity' as const,
};

const mxReads = (): string[] =>
    store.reads.filter(key => key.startsWith('mx:'));

beforeEach(() => {
    store.data.clear();
    store.ttl.clear();
    store.reads.length = 0;
});

describe('buildAnalysisMarketContext', () => {
    it('저장된 최신값에서 다음 FOMC 확률을 만든다', async () => {
        seedLatest();

        const context = await buildAnalysisMarketContext(params);

        expect(context?.events?.[0]).toMatchObject({
            label: 'FOMC 금리 결정',
            at: '2027-01-27T19:00:00.000Z',
            sourceKind: 'futures',
        });
    });

    it('읽은 입력을 15분 사본으로 두고 그 안에서는 저장소를 다시 읽지 않는다', async () => {
        seedLatest();

        await buildAnalysisMarketContext(params);
        const firstReads = mxReads().length;
        await buildAnalysisMarketContext({
            ...params,
            now: new Date(FIXTURE_NOW.getTime() + 60_000),
        });

        expect(store.ttl.get(ANALYSIS_KEY)).toBe(15 * 60);
        expect(firstReads).toBeGreaterThan(0);
        expect(mxReads()).toHaveLength(firstReads);
    });

    it('금리·지표 값이 하나도 없으면 사본으로 굳히지 않고 undefined다', async () => {
        const context = await buildAnalysisMarketContext(params);

        expect(context).toBeUndefined();
        expect(store.data.has(ANALYSIS_KEY)).toBe(false);
    });

    it('금리 값이 없어도 지표 발표 값이 있으면 사본으로 굳힌다', async () => {
        store.data.set('mx:latest:v1:macro_print', {
            asOf: FIXTURE_AS_OF,
            items: [],
        });

        await buildAnalysisMarketContext(params);

        expect(store.data.has(ANALYSIS_KEY)).toBe(true);
    });

    it('코인은 파생 지표 가족만 읽어도 맥락을 만든다', async () => {
        store.data.set('mx:latest:v1:crypto_derivs', {
            asOf: FIXTURE_AS_OF,
            items: [
                {
                    family: 'crypto_derivs',
                    subject: 'dvol:BTC',
                    market: 'crypto',
                    source: 'deribit',
                    sourceKind: 'derivatives',
                    outcomes: null,
                    scalar: { value: 48.2, unit: 'percent' },
                    resolvesAt: null,
                    liquidity: {
                        volume24hUsd: null,
                        openInterest: null,
                        spread: null,
                    },
                    quality: 'ok',
                    question: null,
                    sourceRef: 'BTC-DVOL',
                    asOf: FIXTURE_AS_OF,
                    primary: false,
                },
            ],
        });
        store.data.set('mx:latest:v1:policy_rate', {
            asOf: FIXTURE_AS_OF,
            items: [fredScalar('EFFR', 3.64)],
        });

        const context = await buildAnalysisMarketContext({
            now: FIXTURE_NOW,
            assetClass: 'crypto',
            symbol: 'BTCUSD',
        });

        expect(context?.crypto).toEqual({ dvol: 48.2, fundingRatePct: null });
    });
});
