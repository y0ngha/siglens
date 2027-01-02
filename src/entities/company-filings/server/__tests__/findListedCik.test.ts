const io = vi.hoisted(() => ({
    fetchCompanyTickersJson: vi.fn(),
    store: new Map<string, unknown>(),
    reads: [] as string[],
}));
vi.mock('@/shared/api/sec/secClient', () => ({
    fetchCompanyTickersJson: io.fetchCompanyTickersJson,
}));
vi.mock('@/shared/cache/getOrSetCache', () => ({
    getOrSetCache: async (
        key: string,
        _ttl: number,
        fetcher: () => Promise<unknown>
    ) => {
        io.reads.push(key);
        if (io.store.has(key)) return io.store.get(key);
        const value = await fetcher();
        io.store.set(key, value);
        return value;
    },
}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    __resetListedCiksForTests,
    findListedCik,
} from '@/entities/company-filings/server/findListedCik';
import { MS_PER_HOUR, MS_PER_MINUTE } from '@/shared/config/time';

const MIN_ROWS = 1_000;
/** 확인할 행 두 개와, 최소 행 수를 채우는 행들. */
const tickers = (total: number) => [
    { cik_str: 1512673, ticker: 'XYZ', title: 'Block, Inc.' },
    { cik_str: 1067983, ticker: 'BRK-B', title: 'BERKSHIRE HATHAWAY INC' },
    ...Array.from({ length: total - 2 }, (_, i) => ({
        cik_str: i + 1,
        ticker: `T${i}`,
        title: 'filler',
    })),
];

describe('findListedCik', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2027-01-02T00:00:00Z'));
        __resetListedCiksForTests();
        io.store.clear();
        io.reads.length = 0;
        io.fetchCompanyTickersJson
            .mockReset()
            .mockResolvedValue(tickers(MIN_ROWS));
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('현재 티커의 CIK를 찾고, 클래스 구분자는 . 과 - 를 같게 본다', async () => {
        expect(await findListedCik('XYZ')).toBe(1512673);
        expect(await findListedCik('BRK.B')).toBe(1067983);
    });

    it('목록에 없으면 null', async () => {
        expect(await findListedCik('WBD')).toBeNull();
    });

    it('재시도 없이 마감을 걸어 한 번만 받고, 한 시간 동안 메모리에서 읽는다', async () => {
        await findListedCik('XYZ');
        vi.setSystemTime(Date.now() + MS_PER_HOUR - 1);
        await findListedCik('XYZ');
        expect(io.reads).toEqual(['sec:listed-ciks:v1']);
        expect(io.fetchCompanyTickersJson.mock.calls).toEqual([
            [{ maxRetries: 0, timeoutMs: 3_000, totalBudgetMs: 3_000 }],
        ]);
        vi.setSystemTime(Date.now() + 1);
        await findListedCik('XYZ');
        expect(io.reads).toHaveLength(2);
    });

    it.each([
        ['없는 파일', null],
        ['행이 모자란 파일', tickers(MIN_ROWS - 1)],
    ])(
        '%s은 던지고, 5분 쉬는 동안 다시 받지 않다가 그 뒤에 다시 받는다',
        async (_, json) => {
            io.fetchCompanyTickersJson.mockResolvedValueOnce(json);
            await expect(findListedCik('XYZ')).rejects.toThrow(
                'company tickers unavailable'
            );
            vi.setSystemTime(Date.now() + 5 * MS_PER_MINUTE - 1);
            await expect(findListedCik('XYZ')).rejects.toThrow(
                'company tickers cooling down'
            );
            expect(io.fetchCompanyTickersJson).toHaveBeenCalledTimes(1);
            vi.setSystemTime(Date.now() + 1);
            expect(await findListedCik('XYZ')).toBe(1512673);
        }
    );

    it('다시 읽지 못하면 쥐고 있던 표로 답하고, 쉬는 시간 뒤에 다시 시도한다', async () => {
        await findListedCik('XYZ');
        io.store.clear();
        io.fetchCompanyTickersJson.mockRejectedValue(new Error('blocked'));
        vi.setSystemTime(Date.now() + MS_PER_HOUR);
        expect(await findListedCik('XYZ')).toBe(1512673);
        expect(await findListedCik('XYZ')).toBe(1512673);
        expect(io.fetchCompanyTickersJson).toHaveBeenCalledTimes(2);
        vi.setSystemTime(Date.now() + 5 * MS_PER_MINUTE);
        expect(await findListedCik('XYZ')).toBe(1512673);
        expect(io.fetchCompanyTickersJson).toHaveBeenCalledTimes(3);
    });
});
