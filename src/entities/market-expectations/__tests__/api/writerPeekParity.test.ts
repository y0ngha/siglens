const store = vi.hoisted(() => ({
    data: new Map<string, unknown>(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/shared/cache/redisClient', () => ({
    getRedisClient: () => ({
        get: async (key: string) => store.data.get(key) ?? null,
        set: async (key: string, value: unknown) => {
            store.data.set(key, value);
            return 'OK';
        },
    }),
}));
vi.mock('@/entities/ticker/lib/resolveMarketProfileStatic', () => ({
    resolveMarketProfileStatic: async () => 'us-equity',
}));

import {
    renderAnalysisMarketContext,
    type AnalysisMarketContextKind,
} from '@y0ngha/siglens-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveAnalysisMarketContext } from '@/entities/market-expectations/api/resolveAnalysisMarketContext';
import { resolvePeekMarketOptions } from '@/entities/market-expectations/api/resolvePeekMarketOptions';
import { mapKalshiEvent } from '@/entities/market-expectations/lib/mapKalshiEvent';
import { peekMarketContextDigest } from '@/entities/market-expectations/lib/peekMarketContextDigest';
import fedDecision from '@/shared/api/kalshi/__tests__/fixtures/kxfeddecision.json';
import { mapKalshiEvents } from '@/shared/api/kalshi/kalshiClient';
import { KALSHI_SERIES } from '@/shared/config/marketExpectations';
import {
    FIXTURE_AS_OF,
    FIXTURE_NOW,
    FIXTURE_ZQ,
    fredScalar,
} from '../fixtures/displayFixtures';

function fomcItems() {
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

beforeEach(() => {
    store.data.clear();
    store.data.set('mx:latest:v1:policy_rate', {
        asOf: FIXTURE_AS_OF,
        items: [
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
    vi.stubEnv('ANALYSIS_MARKET_CONTEXT_ENABLED', 'true');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(FIXTURE_NOW);
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
});

/** 다음 FOMC(2027-01-27)가 분석 창 안에 들어오는 시각 — 창 밖이면 블록이 비어 비교가 공회전한다. */
const RENDER_NOW = new Date('2027-01-20T12:00:00.000Z');

const render = (
    context: Parameters<typeof renderAnalysisMarketContext>[0],
    kind: AnalysisMarketContextKind
): string =>
    renderAnalysisMarketContext(context, {
        kind,
        now: RENDER_NOW,
        timeframe: '1Week',
        assetClass: 'equity',
    });

describe('writer와 peek이 같은 시장 기대 맥락을 만든다(주식)', () => {
    it('종합 분석 writer가 넘기는 입력(자산 종류·심볼·now)과 peek의 맥락이 같고, 렌더 블록도 같다', async () => {
        // `executeOverallAnalysis`·`prewarmOverall`이 부르는 모양 그대로(옵션 스냅샷 없음).
        const writer = await resolveAnalysisMarketContext({
            assetClass: 'equity',
            symbol: 'AAPL',
            now: FIXTURE_NOW,
        });
        const peek = await resolvePeekMarketOptions('AAPL');

        expect(writer).toBeDefined();
        expect(peek.marketContext).toEqual(writer);
        for (const kind of ['overall', 'chart', 'news'] as const) {
            const block = render(writer, kind);
            expect(render(peek.marketContext, kind)).toBe(block);
        }
        expect(render(writer, 'overall')).not.toBe('');
        expect(writer).not.toHaveProperty('optionsImpliedMove');
    });

    it('peek 키 지문은 writer 맥락의 렌더 블록으로 정해진다', async () => {
        const writer = await resolveAnalysisMarketContext({
            assetClass: 'equity',
            symbol: 'AAPL',
            now: FIXTURE_NOW,
        });
        const peek = await resolvePeekMarketOptions('AAPL');
        const digest = (options: typeof peek) =>
            peekMarketContextDigest({
                ...options,
                kind: 'overall',
                timeframe: '1Week',
                now: RENDER_NOW,
            });

        expect(digest(peek)).toBe(
            digest({ marketContext: writer, assetClass: 'equity' })
        );
        expect(digest(peek)).toMatch(/^[0-9a-f]{12}$/);
        expect(digest({})).toBe('');
    });
});
