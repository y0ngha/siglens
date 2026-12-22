const { tryReadFmpConfigMock, isOfflineBuildMock } = vi.hoisted(() => ({
    tryReadFmpConfigMock: vi.fn(),
    isOfflineBuildMock: vi.fn(),
}));

vi.mock('@y0ngha/siglens-core', () => ({
    tryReadFmpConfig: () => tryReadFmpConfigMock(),
}));
vi.mock('@/shared/api/offlineBuild', () => ({
    isOfflineBuild: () => isOfflineBuildMock(),
}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MS_PER_HOUR, MS_PER_MINUTE } from '@/shared/config/time';
import {
    __resetActivelyTradingSymbolsForTests,
    activelyTradingSymbolsNow,
    isInactiveUsListing,
} from '../activelyTradingSymbols';

const T0 = 1_700_000_000_000;
const TTL = 6 * MS_PER_HOUR;
const BACKOFF = 10 * MS_PER_MINUTE;
const okResponse = (body: unknown) =>
    new Response(JSON.stringify(body), { status: 200 });

describe('activelyTradingSymbolsNow', () => {
    // 구현 없는 스파이는 실제 fetch를 부른다 — 기본은 거부하는 스텁이다.
    const fetchMock = vi.fn<typeof fetch>();
    /** 뒤에서 받는 작업(waitUntil)을 모아 끝날 때까지 기다린다. */
    let pending: Promise<unknown>[] = [];
    const waitUntil = (p: Promise<unknown>) => {
        pending.push(p);
    };
    const drain = async () => {
        await Promise.all(pending);
        pending = [];
    };
    /** 부른 즉시 받은 값(`before`)과, 뒤 작업이 끝난 뒤의 값(`after`). */
    const now = async (at: number) => {
        const before = activelyTradingSymbolsNow({ waitUntil }, at);
        await drain();
        const after = activelyTradingSymbolsNow({ waitUntil }, at);
        await drain();
        return { before, after };
    };

    beforeEach(() => {
        __resetActivelyTradingSymbolsForTests();
        pending = [];
        fetchMock.mockReset();
        fetchMock.mockRejectedValue(new Error('unexpected fetch'));
        vi.stubGlobal('fetch', fetchMock);
        tryReadFmpConfigMock.mockReturnValue({ apiKey: 'k' });
        isOfflineBuildMock.mockReturnValue(false);
        vi.spyOn(console, 'warn').mockImplementation(() => {});
    });
    afterEach(async () => {
        await drain();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('기다리지 않는다 — 처음엔 null을 돌려주고 뒤에서 받은 목록을 다음 호출부터 쓴다', async () => {
        fetchMock.mockResolvedValue(
            okResponse([
                { symbol: 'SNDK', name: 'Sandisk' },
                { symbol: 'BRK-B', name: 'Berkshire' },
                { name: 'no symbol' },
                null,
            ])
        );

        const { before, after } = await now(T0);
        expect(before).toBeNull();
        expect([...(after ?? [])].sort()).toEqual(['BRK-B', 'SNDK']);
        expect(fetchMock).toHaveBeenCalledWith(
            expect.stringContaining('/stable/actively-trading-list?apikey=k'),
            expect.objectContaining({ cache: 'no-store' })
        );
    });

    it('6시간 동안은 다시 받지 않고, 지나면 받는 동안 옛 목록을 쓴다', async () => {
        fetchMock.mockResolvedValue(okResponse([{ symbol: 'SNDK' }]));
        await now(T0);

        await now(T0 + TTL - 1);
        expect(fetchMock).toHaveBeenCalledTimes(1);

        fetchMock.mockResolvedValue(okResponse([{ symbol: 'AAPL' }]));
        const { before, after } = await now(T0 + TTL);
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect([...(before ?? [])]).toEqual(['SNDK']);
        expect([...(after ?? [])]).toEqual(['AAPL']);
    });

    it('동시에 여러 번 불러도 한 번만 받는다', async () => {
        fetchMock.mockResolvedValue(okResponse([{ symbol: 'SNDK' }]));
        activelyTradingSymbolsNow({ waitUntil }, T0);
        activelyTradingSymbolsNow({ waitUntil }, T0);
        await Promise.all(pending);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it.each([
        ['HTTP 오류', () => new Response('x', { status: 500 })],
        ['배열이 아닌 응답', () => okResponse({ error: 'limit' })],
        ['빈 목록', () => okResponse([])],
    ])(
        '%s면 null로 두고 10분 동안은 다시 받지 않는다',
        async (_label, response) => {
            fetchMock.mockResolvedValue(response());

            expect((await now(T0)).after).toBeNull();
            expect((await now(T0 + BACKOFF - 1)).after).toBeNull();
            expect(fetchMock).toHaveBeenCalledTimes(1);

            fetchMock.mockResolvedValue(okResponse([{ symbol: 'SNDK' }]));
            expect((await now(T0 + BACKOFF)).after?.has('SNDK')).toBe(true);
            expect(fetchMock).toHaveBeenCalledTimes(2);
        }
    );

    it('받아 둔 목록이 있으면 갱신에 실패해도 그것을 계속 쓴다', async () => {
        fetchMock.mockResolvedValue(okResponse([{ symbol: 'SNDK' }]));
        await now(T0);

        fetchMock.mockRejectedValue(new Error('network'));
        expect((await now(T0 + TTL)).after?.has('SNDK')).toBe(true);
    });

    it.each([
        ['FMP 키가 없으면', () => tryReadFmpConfigMock.mockReturnValue(null)],
        ['오프라인 빌드면', () => isOfflineBuildMock.mockReturnValue(true)],
    ])(
        '%s 받지 않고 null — 실패가 아니라 다음 호출에서 다시 본다',
        async (_label, arrange) => {
            arrange();
            expect((await now(T0)).after).toBeNull();
            expect(fetchMock).not.toHaveBeenCalled();

            tryReadFmpConfigMock.mockReturnValue({ apiKey: 'k' });
            isOfflineBuildMock.mockReturnValue(false);
            fetchMock.mockResolvedValue(okResponse([{ symbol: 'SNDK' }]));
            expect((await now(T0 + 1)).after?.has('SNDK')).toBe(true);
        }
    );
});

describe('isInactiveUsListing', () => {
    const active = new Set(['SNDK']);

    it('미국 거래소 행이 목록에 없을 때만 참이다', () => {
        expect(
            isInactiveUsListing({ symbol: 'SNDKV', exchange: 'NASDAQ' }, active)
        ).toBe(true);
        expect(
            isInactiveUsListing({ symbol: 'SNDK', exchange: 'NASDAQ' }, active)
        ).toBe(false);
    });

    it('목록이 없거나, 미국 거래소 행이 아니면(크립토·국내 주식) 거짓이다', () => {
        expect(
            isInactiveUsListing({ symbol: 'SNDKV', exchange: 'NASDAQ' }, null)
        ).toBe(false);
        expect(
            isInactiveUsListing(
                { symbol: '000660.KS', exchange: 'KSC' },
                active
            )
        ).toBe(false);
        expect(isInactiveUsListing({ symbol: 'BTCUSD' }, active)).toBe(false);
    });
});
