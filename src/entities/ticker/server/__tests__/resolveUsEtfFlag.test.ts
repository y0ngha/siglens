vi.mock('server-only', () => ({}));
const m = vi.hoisted(() => ({
    fetchIdentifiers: vi.fn(),
    peek: vi.fn(),
    staticCache: vi.fn(),
    e2e: { on: false },
    writes: [] as { key: string; ttl: number }[],
}));
vi.mock('@/shared/api/e2eEnv', () => ({ isE2E: () => m.e2e.on }));
vi.mock('@/shared/api/fmp/profileIdentifiersClient', () => ({
    fetchFmpProfileIdentifiers: m.fetchIdentifiers,
}));
vi.mock('@/shared/cache/getOrSetCache', () => ({
    getOrSetCache: async (
        key: string,
        ttl: (value: unknown) => number,
        fetcher: () => Promise<unknown>
    ) => {
        const value = await fetcher();
        m.writes = [...m.writes, { key, ttl: ttl(value) }];
        return value;
    },
    peekCacheValue: m.peek,
}));
vi.mock('@/shared/cache/staticSymbolCache', () => ({
    staticSymbolCache: m.staticCache,
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SECONDS_PER_DAY } from '@/shared/config/time';
import {
    peekUsEtfFlag,
    resolveUsEtfFlag,
    resolveUsEtfFlagStatic,
    US_ETF_FLAG_STATIC_REVALIDATE_SECONDS,
} from '../resolveUsEtfFlag';

const identifiers = (isEtf: boolean, isFund = false) => ({
    cusip: null,
    isin: null,
    isEtf,
    isFund,
});

function resetBoundary(): void {
    m.fetchIdentifiers.mockReset().mockResolvedValue(identifiers(true));
    m.peek.mockReset().mockResolvedValue(undefined);
    m.staticCache
        .mockReset()
        .mockImplementation((_key, _symbol, fetcher) => fetcher());
    m.e2e.on = false;
    m.writes = [];
}

describe('resolveUsEtfFlag', () => {
    beforeEach(resetBoundary);

    it('FMP 표기로 묻고 종목 코드로 30일 캐시한다', async () => {
        await expect(resolveUsEtfFlag('brk.b', 'BRK-B')).resolves.toBe(true);
        expect(m.fetchIdentifiers).toHaveBeenCalledWith('BRK-B');
        expect(m.writes).toEqual([
            { key: 'us-etf-flag:v1:BRK.B', ttl: 30 * SECONDS_PER_DAY },
        ]);
    });

    it('isFund만 참인 폐쇄형 펀드는 ETF가 아니다', async () => {
        m.fetchIdentifiers.mockResolvedValue(identifiers(false, true));
        await expect(resolveUsEtfFlag('UTF', undefined)).resolves.toBe(false);
        expect(m.fetchIdentifiers).toHaveBeenCalledWith('UTF');
    });

    it('프로필이 없으면 모르는 값이고 하루만 기억한다', async () => {
        m.fetchIdentifiers.mockResolvedValue(null);
        await expect(resolveUsEtfFlag('NEW', undefined)).resolves.toBe(
            undefined
        );
        expect(m.writes).toEqual([
            { key: 'us-etf-flag:v1:NEW', ttl: SECONDS_PER_DAY },
        ]);
    });

    it('읽지 못하면 던진다', async () => {
        m.fetchIdentifiers.mockRejectedValue(new Error('FMP 429'));
        await expect(resolveUsEtfFlag('AAPL', undefined)).rejects.toThrow(
            'FMP 429'
        );
        expect(m.writes).toEqual([]);
    });
});

describe('resolveUsEtfFlagStatic', () => {
    beforeEach(resetBoundary);

    it('Next 데이터 캐시로 감싸고, 모르는 값은 JSON에 담기게 null로 둔다', async () => {
        m.fetchIdentifiers.mockResolvedValue(null);
        await expect(
            resolveUsEtfFlagStatic('new', undefined)
        ).resolves.toBeUndefined();
        expect(m.staticCache).toHaveBeenCalledWith(
            ['us-etf-flag', 'NEW'],
            'NEW',
            expect.any(Function),
            [],
            US_ETF_FLAG_STATIC_REVALIDATE_SECONDS
        );
        await expect(
            m.staticCache.mock.results.at(0)?.value
        ).resolves.toBeNull();
    });
});

describe('peekUsEtfFlag', () => {
    beforeEach(resetBoundary);

    it('캐시된 값만 읽고 공급자를 부르지 않는다', async () => {
        m.peek.mockResolvedValueOnce(true).mockResolvedValueOnce(null);
        await expect(peekUsEtfFlag('gbtc')).resolves.toBe(true);
        expect(m.peek).toHaveBeenCalledWith('us-etf-flag:v1:GBTC');
        await expect(peekUsEtfFlag('GBTC')).resolves.toBeUndefined();
        expect(m.fetchIdentifiers).not.toHaveBeenCalled();
    });

    it('국내 상장은 읽지 않는다', async () => {
        await expect(peekUsEtfFlag('005930.KS')).resolves.toBeUndefined();
        expect(m.peek).not.toHaveBeenCalled();
    });
});

describe('E2E 모드', () => {
    beforeEach(resetBoundary);

    it('세 길 모두 읽지 않고 모르는 값이다', async () => {
        m.e2e.on = true;
        await expect(resolveUsEtfFlag('A', undefined)).resolves.toBeUndefined();
        await expect(
            resolveUsEtfFlagStatic('A', undefined)
        ).resolves.toBeUndefined();
        await expect(peekUsEtfFlag('A')).resolves.toBeUndefined();
        expect(m.fetchIdentifiers).not.toHaveBeenCalled();
        expect(m.staticCache).not.toHaveBeenCalled();
        expect(m.peek).not.toHaveBeenCalled();
    });
});
