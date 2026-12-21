const { getAssetInfoStatic, findLatestBefore, loadClosedDailyBars } =
    vi.hoisted(() => ({
        getAssetInfoStatic: vi.fn(),
        findLatestBefore: vi.fn(),
        loadClosedDailyBars: vi.fn(),
    }));

vi.mock('server-only', () => ({}));
vi.mock('@/entities/ticker/server/getAssetInfoStatic', () => ({
    getAssetInfoStatic,
}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: () => ({ db: {} }),
}));
vi.mock('@/entities/analysis/analysisHistoryRepository', () => ({
    DrizzleAnalysisHistoryRepository: class {
        findLatestBefore = findLatestBefore;
    },
}));
vi.mock('@/entities/chat-conversation/server/closedDailyBars', () => ({
    loadClosedDailyBars,
}));

import type { Bar } from '@y0ngha/siglens-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sessionSpecFor } from '@/shared/api/market/sessionSpecFor';
import { SECONDS_PER_DAY } from '@/shared/config/time';
import { loadChangesSinceLastAnalysis } from '../server/loadChangesSinceLastAnalysis';

// 일봉은 거래일의 UTC 자정에 찍힌다. 주말 구분 없이 하루씩 센 합성 시리즈다(2026-01-01부터).
const START = Date.UTC(2026, 0, 1) / 1000;

function bars(closes: readonly number[]): Bar[] {
    return closes.map((close, i) => ({
        time: START + i * SECONDS_PER_DAY,
        open: close,
        high: close + 1,
        low: close - 1,
        close,
        volume: 1_000,
    }));
}

const at = (day: number, hour: number): string =>
    new Date(
        (START + day * SECONDS_PER_DAY + hour * 3600) * 1000
    ).toISOString();

/** 지금 분석: 2026-03-01(일) — 마지막 마감 세션은 2/27(금). */
const CURRENT = at(59, 12);
const EARLIER = at(55, 12);

const STORED = {
    summary: 's',
    keyLevels: {
        support: [{ price: 95, strength: 'strong', reason: 's' }],
        resistance: [],
    },
};

const row = (generatedAt: string, result: unknown = STORED) => ({
    symbol: 'AAPL',
    generatedAt: new Date(generatedAt),
    tier: 'free',
    result,
});

// 기준 이후(2/25 이후) 지지선 95 아래로 마감한다.
const FALLING = [...Array.from({ length: 55 }, () => 100), 90, 90, 90, 90, 90];

describe('loadChangesSinceLastAnalysis', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        getAssetInfoStatic.mockResolvedValue(null);
        loadClosedDailyBars.mockResolvedValue({
            bars: bars(FALLING),
            session: sessionSpecFor('us-equity'),
        });
        findLatestBefore.mockResolvedValue(row(EARLIER));
    });

    it('앞선 세션의 분석을 기준으로 마감 일봉 사이의 달라진 점을 돌려준다', async () => {
        const result = await loadChangesSinceLastAnalysis({
            symbol: 'AAPL',
            analyzedAt: CURRENT,
            tier: 'member',
        });

        expect(result?.status).toBe('changes');
        expect(result?.hasLevels).toBe(true);
        expect(result?.items).toContainEqual(
            expect.objectContaining({
                kind: 'level',
                side: 'support',
                direction: 'down',
                price: 95,
            })
        );
        expect(result?.analyzedAt).toBe(EARLIER);
    });

    it('지금 분석이 기대는 마지막 마감 세션의 마감 시각(2/27 16:00 ET)을 경계로 읽는다', async () => {
        await loadChangesSinceLastAnalysis({
            symbol: 'AAPL',
            analyzedAt: CURRENT,
            tier: 'member',
        });

        expect(findLatestBefore).toHaveBeenCalledWith({
            symbol: 'AAPL',
            before: new Date('2026-02-27T21:00:00.000Z'),
        });
    });

    it('24시간 시장(크립토): 어제 12:00Z 분석이 기준 후보가 되도록 경계는 오늘 00:00Z다', async () => {
        getAssetInfoStatic.mockResolvedValue({
            symbol: 'BTCUSD',
            name: 'Bitcoin',
            marketProfile: 'crypto',
        });
        loadClosedDailyBars.mockResolvedValue({
            bars: bars(FALLING),
            session: sessionSpecFor('crypto'),
        });

        await loadChangesSinceLastAnalysis({
            symbol: 'BTCUSD',
            analyzedAt: '2026-12-21T10:00:00.000Z',
            tier: 'member',
        });

        const { before } = findLatestBefore.mock.lastCall?.[0] ?? {};
        // 12-20 12:00Z 분석은 경계보다 앞이라 읽히고, 같은 날(12-21) 분석은 뒤라 읽히지 않는다.
        expect(before).toEqual(new Date('2026-12-21T00:00:00.000Z'));
        expect(new Date('2026-12-20T12:00:00.000Z') < before).toBe(true);
        expect(new Date('2026-12-21T01:00:00.000Z') < before).toBe(false);
    });

    it('24시간 시장: 같은 날 분석을 보는 중이면 그 날 분석은 기준이 되지 않는다', async () => {
        getAssetInfoStatic.mockResolvedValue({
            symbol: 'BTCUSD',
            name: 'Bitcoin',
            marketProfile: 'crypto',
        });

        await loadChangesSinceLastAnalysis({
            symbol: 'BTCUSD',
            analyzedAt: '2026-12-20T12:00:00.000Z',
            tier: 'member',
        });

        expect(findLatestBefore.mock.lastCall?.[0]).toMatchObject({
            before: new Date('2026-12-20T00:00:00.000Z'),
        });
    });

    it('호출자 등급이 가격대를 못 보면 그 가격대는 비교에 쓰지 않는다(추세·신호 항목만 남는다)', async () => {
        const result = await loadChangesSinceLastAnalysis({
            symbol: 'AAPL',
            analyzedAt: CURRENT,
            tier: 'free',
        });

        expect(result?.hasLevels).toBe(false);
        expect(result?.items.some(item => item.kind === 'level')).toBe(false);
        expect(result?.items.length).toBeGreaterThan(0);
    });

    it('앞선 분석이 없으면 일봉을 읽지 않고 null', async () => {
        findLatestBefore.mockResolvedValue(null);

        expect(
            await loadChangesSinceLastAnalysis({
                symbol: 'AAPL',
                analyzedAt: CURRENT,
                tier: 'member',
            })
        ).toBeNull();
        expect(loadClosedDailyBars).not.toHaveBeenCalled();
    });

    it('읽을 수 없는 저장 결과는 null', async () => {
        findLatestBefore.mockResolvedValue(row(EARLIER, 'broken'));

        expect(
            await loadChangesSinceLastAnalysis({
                symbol: 'AAPL',
                analyzedAt: CURRENT,
                tier: 'member',
            })
        ).toBeNull();
    });

    it('항목이 없으면(달라진 게 없음) null', async () => {
        loadClosedDailyBars.mockResolvedValue({
            bars: bars(Array.from({ length: 60 }, () => 100)),
            session: sessionSpecFor('us-equity'),
        });

        expect(
            await loadChangesSinceLastAnalysis({
                symbol: 'AAPL',
                analyzedAt: CURRENT,
                tier: 'member',
            })
        ).toBeNull();
    });

    it('기준이 마지막 마감 봉과 같은 세션이면(same_session) null', async () => {
        // 마지막 봉이 기준 분석이 기대는 봉(2/24 = day 54)이다.
        loadClosedDailyBars.mockResolvedValue({
            bars: bars(Array.from({ length: 55 }, () => 90)),
            session: sessionSpecFor('us-equity'),
        });

        expect(
            await loadChangesSinceLastAnalysis({
                symbol: 'AAPL',
                analyzedAt: CURRENT,
                tier: 'member',
            })
        ).toBeNull();
    });
});
