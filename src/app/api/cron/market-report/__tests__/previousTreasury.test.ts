const mocks = vi.hoisted(() => ({ fetchTreasuryGovRowBefore: vi.fn() }));

vi.mock('@/shared/api/treasury/treasuryGovClient', () => ({
    fetchTreasuryGovRowBefore: mocks.fetchTreasuryGovRowBefore,
}));

import { marketArticleRecord } from '@/__tests__/fixtures/marketArticleFixtures';
import { buildUsCloseSnapshot } from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import type { SnapshotTreasury } from '@/entities/market-article/model';
import { loadPreviousTreasury } from '../previousTreasury';

const stored = (asOf: string): SnapshotTreasury => ({
    asOf,
    year2: 4.1,
    year10: 4.3,
    prevYear2: null,
    prevYear10: null,
    source: 'us-treasury',
});

function repositoryWith(treasury: SnapshotTreasury | null) {
    return {
        findPreviousPublished: vi
            .fn()
            .mockResolvedValue(
                marketArticleRecord({}, buildUsCloseSnapshot({ treasury }))
            ),
    };
}

describe('loadPreviousTreasury', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('국채만 쉰 날(10월 12일 콜럼버스데이) 뒤에도 재무부 표의 바로 앞 행을 쓴다', async () => {
        mocks.fetchTreasuryGovRowBefore.mockResolvedValue({
            date: '2026-10-09',
            year2: 4.2,
            year10: 4.4,
        });
        const repository = repositoryWith(stored('2026-10-08'));

        expect(
            await loadPreviousTreasury(repository, '2026-10-13')
        ).toMatchObject({ asOf: '2026-10-09', year2: 4.2, year10: 4.4 });
        expect(repository.findPreviousPublished).not.toHaveBeenCalled();
    });

    it.each([
        ['바로 앞 거래일 것이면 쓴다', '2026-12-08', '2026-12-08'],
        ['이틀 전 것이면 쓰지 않는다', '2026-12-07', undefined],
    ])(
        '표를 못 읽었을 때 직전 발행 글의 값이 %s',
        async (_label, asOf, expected) => {
            mocks.fetchTreasuryGovRowBefore.mockRejectedValue(new Error('gov'));

            const previous = await loadPreviousTreasury(
                repositoryWith(stored(asOf)),
                '2026-12-09'
            );

            expect(previous?.asOf).toBe(expected);
        }
    );

    it('표도 없고 직전 글에 국채도 없으면 null이다', async () => {
        mocks.fetchTreasuryGovRowBefore.mockResolvedValue(null);

        expect(
            await loadPreviousTreasury(repositoryWith(null), '2026-12-09')
        ).toBeNull();
    });
});
