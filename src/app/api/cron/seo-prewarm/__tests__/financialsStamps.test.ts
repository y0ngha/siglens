const { mockGetRedisClient, mockIndexability, mockRecord, mockAssetInfo } =
    vi.hoisted(() => ({
        mockGetRedisClient: vi.fn(),
        mockIndexability: vi.fn(),
        mockRecord: vi.fn(),
        mockAssetInfo: vi.fn(),
    }));

vi.mock('server-only', () => ({}));
vi.mock('@/shared/cache/redisClient', () => ({
    getRedisClient: mockGetRedisClient,
}));
// 판정 함수 자체(프로필·자산 분류·재무 3표)는 `getFinancialsIndexability.test.ts`가 실제 입력으로 본다.
// 여기서는 크론 단계의 커서·데드라인·기록 규칙만 본다.
vi.mock(
    '@/entities/financials-statements/server/getFinancialsIndexability',
    () => ({ getFinancialsIndexability: mockIndexability })
);
vi.mock('@/entities/financials-statements/server/indexableStamp', () => ({
    recordFinancialsIndexable: mockRecord,
}));
vi.mock('@/entities/ticker/server/getAssetInfoResilient', () => ({
    getAssetInfoResilient: mockAssetInfo,
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    FINANCIALS_STAMPS_PER_TICK,
    refreshFinancialsStamps,
} from '../financialsStamps';

const TICKERS = Array.from({ length: 20 }, (_, i) => `T${i}`);
const notPast = () => false;
/** 판정이 항상 먼저 끝나는 상한 — 이 스위트의 판정 목은 즉시 끝난다. */
const never = 60_000;

function fakeRedis(cursor: unknown) {
    return {
        get: vi.fn().mockResolvedValue(cursor),
        set: vi.fn().mockResolvedValue('OK'),
    };
}

beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockIndexability.mockResolvedValue({ complete: true, indexable: true });
    mockRecord.mockResolvedValue(undefined);
    mockAssetInfo.mockImplementation(async (symbol: string) => ({
        assetInfo: { symbol, name: symbol },
        degraded: false,
    }));
});

describe('refreshFinancialsStamps', () => {
    it('커서부터 한 tick 분량을 순서대로 판정해 남기고 커서를 민다(끝에서 감는다)', async () => {
        const redis = fakeRedis(16);
        mockGetRedisClient.mockReturnValue(redis);

        const counts = await refreshFinancialsStamps(notPast, TICKERS, never);

        const seen = mockIndexability.mock.calls.map(([s]) => s);
        expect(seen).toEqual([
            'T16',
            'T17',
            'T18',
            'T19',
            'T0',
            'T1',
            'T2',
            'T3',
        ]);
        expect(seen).toHaveLength(FINANCIALS_STAMPS_PER_TICK);
        expect(redis.set).toHaveBeenCalledWith(
            'financials-indexable:v1:cursor',
            (16 + FINANCIALS_STAMPS_PER_TICK) % TICKERS.length
        );
        expect(counts).toEqual({ checked: 8, recorded: 8 });
    });

    it('커서가 없거나 이상하면 0부터 시작한다', async () => {
        mockGetRedisClient.mockReturnValue(fakeRedis(null));
        await refreshFinancialsStamps(notPast, TICKERS, never);
        expect(mockIndexability.mock.calls.map(([s]) => s)).toEqual(
            TICKERS.slice(0, FINANCIALS_STAMPS_PER_TICK)
        );
    });

    it('불완전한 판정은 남기지 않는다', async () => {
        mockGetRedisClient.mockReturnValue(fakeRedis(0));
        mockIndexability.mockResolvedValue({
            complete: false,
            indexable: false,
        });

        const counts = await refreshFinancialsStamps(notPast, TICKERS, never);

        expect(mockRecord).not.toHaveBeenCalled();
        expect(counts).toEqual({ checked: 8, recorded: 0 });
    });

    it('데드라인이 지나면 멈추고, 시도한 수만큼만 커서를 민다', async () => {
        const redis = fakeRedis(5);
        mockGetRedisClient.mockReturnValue(redis);
        let calls = 0;
        const past = () => ++calls > 2;

        const counts = await refreshFinancialsStamps(past, TICKERS, never);

        expect(counts.checked).toBe(2);
        expect(redis.set).toHaveBeenLastCalledWith(
            'financials-indexable:v1:cursor',
            7
        );
    });

    it('판정이 상한을 넘기면 기다리기를 포기하고 다음 종목으로 간다', async () => {
        mockGetRedisClient.mockReturnValue(fakeRedis(0));
        // 판정이 끝나지 않는다(FMP가 매달린 상황) — 상한 0ms 타이머만 끝나므로 결과가 시점과 무관하게 정해진다.
        mockIndexability.mockImplementation(() => new Promise(() => {}));

        const counts = await refreshFinancialsStamps(notPast, TICKERS, 0);

        // 모든 종목이 타임아웃으로 처리된다 — 하나도 기록하지 않고, 루프가 멈추지도 않는다.
        expect(counts).toEqual({ checked: 8, recorded: 0 });
        expect(mockRecord).not.toHaveBeenCalled();
    });

    it('자산 정보가 degrade면 남기지 않고, 없으면 n을 남긴다(페이지 메타의 404·noindex와 같은 판정)', async () => {
        mockGetRedisClient.mockReturnValue(fakeRedis(0));
        mockAssetInfo
            .mockResolvedValueOnce({ assetInfo: null, degraded: true })
            .mockResolvedValueOnce({ assetInfo: null, degraded: false });

        await refreshFinancialsStamps(notPast, TICKERS, never);

        expect(mockRecord).not.toHaveBeenCalledWith('T0', expect.anything());
        expect(mockRecord).toHaveBeenCalledWith('T1', false);
        const judged = mockIndexability.mock.calls.map(([s]) => s);
        expect(judged).not.toContain('T0');
        expect(judged).not.toContain('T1');
        expect(mockIndexability).toHaveBeenCalledWith('T2', {
            symbol: 'T2',
            name: 'T2',
        });
        expect(mockRecord).toHaveBeenCalledWith('T2', true);
    });

    it('확정된 noindex 판정은 n으로 남긴다', async () => {
        mockGetRedisClient.mockReturnValue(fakeRedis(0));
        mockIndexability.mockResolvedValue({
            complete: true,
            indexable: false,
        });

        await refreshFinancialsStamps(notPast, TICKERS, never);

        expect(mockRecord).toHaveBeenCalledWith('T0', false);
        expect(mockRecord).not.toHaveBeenCalledWith(expect.anything(), true);
    });

    it('한 종목 실패는 건너뛰고, Redis가 없으면 아무것도 하지 않는다', async () => {
        mockGetRedisClient.mockReturnValue(fakeRedis(0));
        mockIndexability.mockRejectedValueOnce(new Error('boom'));

        const counts = await refreshFinancialsStamps(notPast, TICKERS, never);
        expect(counts).toEqual({ checked: 8, recorded: 7 });

        vi.clearAllMocks();
        mockGetRedisClient.mockReturnValue(null);
        expect(await refreshFinancialsStamps(notPast, TICKERS, never)).toEqual({
            checked: 0,
            recorded: 0,
        });
        expect(mockIndexability).not.toHaveBeenCalled();
    });
});
