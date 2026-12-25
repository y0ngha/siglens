const mocks = vi.hoisted(() => ({
    fetchNaverIndexClose: vi.fn(),
    isE2EFakeMode: vi.fn(() => false),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/shared/api/e2eEnv', () => ({
    isE2EFakeMode: mocks.isE2EFakeMode,
}));
vi.mock('@/shared/api/naver/naverIndexMarket', () => ({
    fetchNaverIndexClose: mocks.fetchNaverIndexClose,
}));

import { fetchKrOfficialIndexCloses } from '../api/krOfficialIndexCloses';

describe('fetchKrOfficialIndexCloses', () => {
    beforeEach(() => {
        mocks.fetchNaverIndexClose.mockReset();
        mocks.isE2EFakeMode.mockReturnValue(false);
        vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('두 시장을 읽어 지수 심볼로 돌려준다', async () => {
        mocks.fetchNaverIndexClose.mockImplementation(
            async (market: string) => ({ market })
        );

        const closes = await fetchKrOfficialIndexCloses();

        expect([...closes]).toEqual([
            ['KS11', { market: 'KOSPI' }],
            ['KQ11', { market: 'KOSDAQ' }],
        ]);
        expect(console.warn).not.toHaveBeenCalled();
    });

    it('못 읽은 시장은 로그를 남기고 빼며 던지지 않는다', async () => {
        const failure = new Error('naver index: HTTP 503');
        mocks.fetchNaverIndexClose.mockImplementation(
            async (market: string) => {
                if (market === 'KOSPI') throw failure;
                return { market };
            }
        );

        const closes = await fetchKrOfficialIndexCloses();

        expect([...closes.keys()]).toEqual(['KQ11']);
        expect(console.warn).toHaveBeenCalledWith(
            '[market-summary] official close of KOSPI unavailable:',
            failure
        );
    });

    it('E2E 가짜 모드에서는 네이버를 부르지 않는다', async () => {
        mocks.isE2EFakeMode.mockReturnValue(true);

        expect((await fetchKrOfficialIndexCloses()).size).toBe(0);
        expect(mocks.fetchNaverIndexClose).not.toHaveBeenCalled();
    });

    it('한 시장이 끊겨도 이미 읽은 다른 시장은 남는다', async () => {
        const budget = new AbortController();
        mocks.fetchNaverIndexClose.mockImplementation(
            (market: string, signal?: AbortSignal) =>
                market === 'KOSPI'
                    ? Promise.resolve({ market })
                    : // 신호를 받지 못하면 끝나지 않는다.
                      new Promise((_, reject) => {
                          signal?.addEventListener('abort', () =>
                              reject(signal.reason)
                          );
                      })
        );

        const pending = fetchKrOfficialIndexCloses(budget.signal);
        budget.abort(new Error('budget'));

        expect([...(await pending).keys()]).toEqual(['KS11']);
    });
});
