vi.mock('server-only', () => ({}));
vi.mock('@/entities/portfolio/api', () => ({
    DrizzlePortfolioRepository: vi.fn().mockImplementation(function () {
        return { findByUser: mockFindHoldings };
    }),
}));
vi.mock('@/entities/watchlist/api', () => ({
    DrizzleWatchlistRepository: vi.fn().mockImplementation(function () {
        return { findByUser: mockFindWatchlist };
    }),
}));
vi.mock('@/entities/email-report/api', () => ({
    DrizzleEmailReportExclusionRepository: vi
        .fn()
        .mockImplementation(function () {
            return { findExcludedSymbols: mockFindExcluded };
        }),
    DrizzleEmailReportSymbolPrefRepository: vi
        .fn()
        .mockImplementation(function () {
            return { findActiveByUser: mockFindPrefs };
        }),
}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: vi.fn().mockReturnValue({ db: {} }),
}));

import { loadReportPreview } from '@/app/[locale]/email-report/_lib/loadReportPreview';
import {
    expectLogWithoutPlantedSecrets,
    plantedDbError,
} from '@/shared/test-utils/plantedDbError';

const mockFindHoldings = vi.fn();
const mockFindWatchlist = vi.fn();
const mockFindExcluded = vi.fn();
const mockFindPrefs = vi.fn();

describe('loadReportPreview', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockFindHoldings.mockResolvedValue([]);
        mockFindWatchlist.mockResolvedValue([]);
        mockFindExcluded.mockResolvedValue([]);
        mockFindPrefs.mockResolvedValue([]);
    });

    it('보유·관심종목을 읽어 상세 그룹에 이름 칩을 담는다', async () => {
        mockFindHoldings.mockResolvedValue([
            {
                symbol: 'AAPL',
                companyName: 'Apple',
                quantity: '1',
                averagePrice: '100',
            },
        ]);
        mockFindWatchlist.mockResolvedValue([
            {
                symbol: 'TSLA',
                companyName: 'Tesla',
                createdAt: new Date('2026-10-08T00:00:00Z'),
            },
        ]);

        const preview = await loadReportPreview('u-1');

        expect(mockFindHoldings).toHaveBeenCalledWith('u-1');
        expect(mockFindWatchlist).toHaveBeenCalledWith('u-1');
        expect(preview?.full).toEqual(
            expect.arrayContaining([
                { symbol: 'AAPL', name: 'Apple' },
                { symbol: 'TSLA', name: 'Tesla' },
            ])
        );
    });

    it('이름이 null인 행이 다른 쪽의 알려진 이름을 덮지 않는다', async () => {
        mockFindHoldings.mockResolvedValue([
            {
                symbol: 'AAPL',
                companyName: null,
                quantity: '1',
                averagePrice: '100',
            },
        ]);
        mockFindWatchlist.mockResolvedValue([
            {
                symbol: 'AAPL',
                companyName: 'Apple',
                createdAt: new Date('2026-10-08T00:00:00Z'),
            },
        ]);

        const preview = await loadReportPreview('u-1');

        expect(preview?.full).toEqual([{ symbol: 'AAPL', name: 'Apple' }]);
    });

    it('뺀 종목은 상세·요약에서 빠지고 excluded 칩으로 돌려준다', async () => {
        mockFindHoldings.mockResolvedValue([
            {
                symbol: 'AAPL',
                companyName: 'Apple',
                quantity: '1',
                averagePrice: '100',
            },
        ]);
        mockFindWatchlist.mockResolvedValue([
            {
                symbol: 'TSLA',
                companyName: 'Tesla',
                createdAt: new Date('2026-10-08T00:00:00Z'),
            },
        ]);
        mockFindExcluded.mockResolvedValue(['AAPL', 'GONE']);

        const preview = await loadReportPreview('u-1');

        expect(mockFindExcluded).toHaveBeenCalledWith('u-1');
        expect(preview).toEqual({
            full: [{ symbol: 'TSLA', name: 'Tesla' }],
            brief: [],
            excluded: [{ symbol: 'AAPL', name: 'Apple' }],
            // 목록에서 지운 GONE은 따로 돌려준다(이름은 모른다) — 화면에서 기록을 지울 수 있게.
            staleExcluded: [{ symbol: 'GONE', name: null }],
        });
    });

    it('회원이 종목마다 고른 상세·요약을 읽어 배치와 같은 선택에 넘긴다', async () => {
        mockFindHoldings.mockResolvedValue([
            {
                symbol: 'AAPL',
                companyName: 'Apple',
                quantity: '1',
                averagePrice: '100',
            },
        ]);
        mockFindWatchlist.mockResolvedValue([
            {
                symbol: 'TSLA',
                companyName: 'Tesla',
                createdAt: new Date('2026-10-08T00:00:00Z'),
            },
        ]);
        mockFindPrefs.mockResolvedValue([
            {
                symbol: 'AAPL',
                mode: 'summary',
                createdAt: new Date('2026-11-01T00:00:00Z'),
            },
        ]);

        const preview = await loadReportPreview('u-1');

        // 보기는 지금 담길 수 있는 종목(보유 → 관심 순)만 읽고, 읽기 시작한 시각 전의 옛 선택만 정리하게 한다.
        expect(mockFindPrefs).toHaveBeenCalledWith(
            'u-1',
            ['AAPL', 'TSLA'],
            expect.any(Date)
        );
        // 기본 순서로는 둘 다 상세다 — 요약으로 고른 종목만 요약으로 내려간다.
        expect(preview).toMatchObject({
            full: [{ symbol: 'TSLA', name: 'Tesla' }],
            brief: [{ symbol: 'AAPL', name: 'Apple' }],
        });
    });

    it('보기 정리 기준 시각(snapshotAt)은 목록을 읽기 시작하기 전에 잰다', async () => {
        const start = Date.UTC(2026, 10, 25);
        vi.useFakeTimers({ toFake: ['Date'], now: start });
        let readStartedAt = Number.NaN;
        mockFindHoldings.mockImplementation(async () => {
            readStartedAt = Date.now();
            // 목록 읽기가 시간이 걸린다 — 읽은 뒤에 잰 시각이면 읽기 시작보다 늦다.
            vi.setSystemTime(start + 10_000);
            return [];
        });
        try {
            await loadReportPreview('u-1');
        } finally {
            vi.useRealTimers();
        }

        const call = mockFindPrefs.mock.calls.find(
            ([userId]) => userId === 'u-1'
        );
        const snapshotAt = call?.[2] as Date;
        expect(snapshotAt.getTime()).toBeLessThanOrEqual(readStartedAt);
    });

    it('종목 조회가 실패하면 로그를 남기고 null로 degrade한다', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        mockFindWatchlist.mockRejectedValue(new Error('db down'));

        expect(await loadReportPreview('u-1')).toBeNull();
        expect(error).toHaveBeenCalled();
    });

    it('DB 에러는 접두사는 그대로 두고 파라미터 없이 남긴다', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        try {
            mockFindWatchlist.mockRejectedValue(plantedDbError());

            expect(await loadReportPreview('u-1')).toBeNull();
            expect(error).toHaveBeenCalledWith(
                '[email-report] preview load failed',
                'Error code=57014'
            );
            expectLogWithoutPlantedSecrets(error);
        } finally {
            error.mockRestore();
        }
    });
});
