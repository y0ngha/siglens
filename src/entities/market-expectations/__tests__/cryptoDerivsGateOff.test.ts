const store = vi.hoisted(() => ({
    data: new Map<string, unknown>(),
    reads: [] as string[],
}));

vi.mock('server-only', () => ({}));
vi.mock('@/shared/cache/redisClient', () => ({
    getRedisClient: () => ({
        get: async (key: string) => {
            store.reads.push(key);
            return store.data.get(key) ?? null;
        },
        set: async (key: string, value: unknown) => {
            store.data.set(key, value);
            return 'OK';
        },
    }),
}));
vi.mock('@/entities/market-expectations/api/liveExpectationsSource', () => ({
    liveExpectationsSource: {},
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    expectation,
    FIXTURE_AS_OF,
    FIXTURE_NOW,
    fredScalar,
    fullInput,
} from '@/entities/market-expectations/__tests__/fixtures/displayFixtures';
import { buildAnalysisMarketContext } from '@/entities/market-expectations/api/buildAnalysisMarketContext';
import type { ExpectationCache } from '@/entities/market-expectations/api/expectationCache';
import {
    loadExpectations,
    type ExpectationAdapters,
} from '@/entities/market-expectations/api/loadExpectations';
import { loadToolExpectations } from '@/entities/market-expectations/api/loadToolExpectations';
import { deriveAnalysisMarketContext } from '@/entities/market-expectations/lib/deriveAnalysisMarketContext';
import type { LatestByFamily } from '@/entities/market-expectations/lib/displayModel';
import type { ExpectationsSource } from '@/entities/market-expectations/lib/expectationsSource';
import { buildToolExpectationsView } from '@/entities/market-expectations/lib/expectationsToolView';
import { planExpectationsTick } from '@/entities/market-expectations/lib/expectationTickPlan';
import {
    ACTIVE_SOURCE_GROUPS,
    EXPECTATION_SOURCE_GROUPS,
    type ExpectationFamily,
} from '@/entities/market-expectations/model';
import { externalFail } from '@/shared/api/externalResult';

/**
 * 코인 파생(Deribit DVOL, Binance·OKX 펀딩비)은 약관상 게시할 수 없어 `CRYPTO_DERIVS_ENABLED`가 꺼져 있다. 이 파일은
 * 모듈을 목 없이 불러 실제 기본값(꺼짐)에서 수집·분석·도구·계획이 코인 파생을 건드리지 않음을 확인한다.
 */

const DVOL = expectation({
    family: 'crypto_derivs',
    subject: 'dvol:BTC',
    source: 'deribit',
    sourceKind: 'derivatives',
    scalar: { value: 46.2, unit: 'percent' },
    primary: false,
});
const FUNDING = expectation({
    family: 'crypto_derivs',
    subject: 'funding:BTC',
    source: 'binance',
    sourceKind: 'derivatives',
    scalar: { value: 0.01, unit: 'percent_per_8h' },
    primary: false,
});

const CRYPTO_LATEST: LatestByFamily = {
    crypto_derivs: { asOf: FIXTURE_AS_OF, items: [DVOL, FUNDING] },
};

function makeAdapters(): ExpectationAdapters {
    return {
        fedFundsCurve: vi.fn(async () => externalFail('empty')),
        kalshiEvents: vi.fn(async () => externalFail('empty')),
        polymarketEvents: vi.fn(async () => externalFail('empty')),
        fredSeries: vi.fn(async () => externalFail('empty')),
        cftcTff: vi.fn(async () => externalFail('empty')),
        cftcDisaggregated: vi.fn(async () => externalFail('empty')),
        dvol: vi.fn(async () => externalFail('empty')),
        funding: vi.fn(async () => externalFail('empty')),
    };
}

const cache: ExpectationCache = {
    readLatest: vi.fn(async () => null),
    writeLatest: vi.fn(async () => true),
    readZqRaw: vi.fn(async () => null),
    writeZqRaw: vi.fn(async () => true),
    readSource: vi.fn(async () => null),
    writeSource: vi.fn(async () => true),
};

beforeEach(() => {
    store.data.clear();
    store.reads.length = 0;
});

describe('코인 파생 게이트(꺼짐)', () => {
    it('수집은 Deribit·펀딩비 어댑터를 부르지 않고 그 수집 단위의 상태도 만들지 않는다', async () => {
        const adapters = makeAdapters();

        const loaded = await loadExpectations(adapters, cache, FIXTURE_NOW);

        expect(adapters.dvol).not.toHaveBeenCalled();
        expect(adapters.funding).not.toHaveBeenCalled();
        expect(adapters.kalshiEvents).toHaveBeenCalled();
        expect(loaded.statuses.map(status => status.group)).not.toContain(
            'deribit'
        );
        expect(loaded.statuses.map(status => status.group)).not.toContain(
            'funding'
        );
        expect(loaded.statuses.map(status => status.group)).toContain('zq');
    });

    it('수집하는 단위 목록과 일일 계획은 코인 파생 단위를 세지 않는다', () => {
        expect(ACTIVE_SOURCE_GROUPS).toEqual(
            EXPECTATION_SOURCE_GROUPS.filter(
                group => group !== 'deribit' && group !== 'funding'
            )
        );
        // 코인 파생 행이 없어도 나머지 단위가 다 있으면 다음 시간당 tick이 다시 쓰려 하지 않는다.
        const plan = planExpectationsTick({
            now: new Date('2026-12-10T22:30:00Z'),
            groupsWrittenToday: new Set([
                'zq',
                'kalshi',
                'polymarket',
                'fred',
                'cftc',
            ]),
        });
        expect(plan.daily).toBe(false);
    });

    it('분석 프롬프트 맥락에 코인 DVOL·펀딩비를 싣지 않는다', () => {
        const context = deriveAnalysisMarketContext({
            now: FIXTURE_NOW,
            assetClass: 'crypto',
            symbol: 'BTCUSD',
            latest: CRYPTO_LATEST,
            zqRaw: null,
        });

        expect(context).toBeUndefined();
    });

    it('분석 입력은 코인 파생 가족을 읽지 않는다', async () => {
        store.data.set(
            'mx:latest:v1:crypto_derivs',
            CRYPTO_LATEST.crypto_derivs
        );
        store.data.set('mx:latest:v1:policy_rate', {
            asOf: FIXTURE_AS_OF,
            items: [fredScalar('EFFR', 3.64)],
        });

        const context = await buildAnalysisMarketContext({
            now: FIXTURE_NOW,
            assetClass: 'crypto',
            symbol: 'BTCUSD',
        });

        expect(store.reads).not.toContain('mx:latest:v1:crypto_derivs');
        expect(context?.crypto).toBeUndefined();
    });

    it('도구 뷰의 crypto 주제는 값을 내지 않고 없음으로 답한다', () => {
        const view = buildToolExpectationsView(
            { ...fullInput(), latest: CRYPTO_LATEST },
            { topic: 'crypto' }
        );

        expect(view.items).toEqual([]);
        expect(view.missing).toEqual(['crypto']);
    });

    it('도구 읽기는 코인 파생 가족을 읽지 않는다', async () => {
        const source: ExpectationsSource & {
            readLatest: ReturnType<typeof vi.fn>;
        } = {
            readLatest: vi.fn(async (family: ExpectationFamily) =>
                family === 'crypto_derivs'
                    ? { asOf: FIXTURE_AS_OF, items: [DVOL] }
                    : null
            ),
            readZqRaw: vi.fn(async () => null),
            weekAgoMany: vi.fn(async () => ({})),
            listRecentOutcomes: vi.fn(async () => []),
        };

        const view = await loadToolExpectations(
            { topic: 'crypto' },
            { source, readCalendar: async () => [], now: () => FIXTURE_NOW }
        );

        expect(source.readLatest.mock.calls.map(call => call[0])).not.toContain(
            'crypto_derivs'
        );
        expect(view.items).toEqual([]);
        expect(view.missing).toEqual(['crypto']);
    });
});
