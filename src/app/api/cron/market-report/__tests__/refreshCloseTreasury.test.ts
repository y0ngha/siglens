import { marketArticleRecord } from '@/__tests__/fixtures/marketArticleFixtures';
import type { FreshTreasuryRates } from '@/entities/economy/api/treasuryRatesCache';
import { buildUsCloseSnapshot } from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import type {
    SnapshotTreasury,
    UsCloseSnapshot,
    UsCloseSnapshotV1,
} from '@/entities/market-article/model';
import { defined } from '@/shared/test-utils/defined';
import {
    refreshCloseTreasury,
    type RefreshTreasuryDeps,
} from '../refreshCloseTreasury';

const NOW = new Date('2026-12-09T22:05:00Z');

const treasury = (
    asOf: string,
    year10: number,
    year2 = 4
): SnapshotTreasury => ({
    asOf,
    year2,
    year10,
    prevYear2: null,
    prevYear10: null,
    source: 'treasury.gov',
});

/** 세션 12월 9일의 글. 국채는 전 거래일(12월 8일) 값이 실려 있다. */
const article = (overrides: Partial<UsCloseSnapshotV1> = {}) =>
    marketArticleRecord(
        {},
        buildUsCloseSnapshot({
            treasury: treasury('2026-12-08', 4.4),
            ...overrides,
        })
    );

const fresh = (date: string, year10: number): FreshTreasuryRates => ({
    treasury: { date, year2: 4.2, year10 },
    fetchedAt: '2026-12-09T22:04:00.000Z',
    source: 'us-treasury',
    officialAvailable: true,
});

interface Write {
    slug: string;
    expectedAsOf: string | null;
    data: UsCloseSnapshot;
}

/** 저장소 가짜: 쓰기 인자를 모아 두고 `result`를 돌려준다(호출 순서에 기대지 않고 내용을 본다). */
function recordingRepository(result = true): {
    writes: Write[];
    repository: RefreshTreasuryDeps['repository'];
} {
    const writes: Write[] = [];
    return {
        writes,
        repository: {
            updateCloseData: vi.fn(async (key, expectedAsOf, data) => {
                writes.push({ slug: key.slug, expectedAsOf, data });
                return result;
            }),
        },
    };
}

function makeDeps(
    overrides: Partial<RefreshTreasuryDeps> = {}
): RefreshTreasuryDeps {
    return {
        repository: recordingRepository().repository,
        getTreasury: vi.fn().mockResolvedValue(fresh('2026-12-09', 4.5)),
        loadPreviousTreasury: vi
            .fn()
            .mockResolvedValue(treasury('2026-12-08', 4.42, 4.05)),
        revalidate: vi.fn(),
        ...overrides,
    };
}

beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('refreshCloseTreasury', () => {
    it('세션 날짜 값이 올라오면 국채 줄만 바꿔 쓰고, 전일 값은 새 기준일 바로 앞에 공표된 값이다', async () => {
        const { writes, repository } = recordingRepository();
        const deps = makeDeps({ repository });
        const before = article();

        const result = await refreshCloseTreasury(deps, before, NOW);

        expect(result.outcome).toBe('refreshed');
        expect(deps.getTreasury).toHaveBeenCalledWith(NOW, '2026-12-09');
        expect(deps.loadPreviousTreasury).toHaveBeenCalledWith('2026-12-09');
        expect(writes).toHaveLength(1);
        const { slug, expectedAsOf, data } = defined(writes.at(0));
        expect(slug).toBe('2026-12-09');
        expect(expectedAsOf).toBe('2026-12-08');
        expect(data.treasury).toEqual({
            asOf: '2026-12-09',
            year2: 4.2,
            year10: 4.5,
            prevYear2: 4.05,
            prevYear10: 4.42,
            source: 'us-treasury',
        });
        // 서술과 다른 표는 그대로다: 국채만 바뀐다.
        expect(data.indices).toEqual(before.data.indices);
        expect(data.releasedToday).toEqual(before.data.releasedToday);
        expect(result.article.data.treasury?.asOf).toBe('2026-12-09');
        expect(result.article.narrative).toEqual(before.narrative);
        expect(deps.revalidate).toHaveBeenCalledWith('2026-12-09');
    });

    it('바로 앞에 공표된 값을 모르면 글에 있던 값으로 때우지 않고 전일 값을 비운다', async () => {
        const { writes, repository } = recordingRepository();

        await refreshCloseTreasury(
            makeDeps({
                repository,
                loadPreviousTreasury: vi.fn().mockResolvedValue(null),
            }),
            article(),
            NOW
        );

        expect(defined(writes.at(0)).data.treasury).toMatchObject({
            asOf: '2026-12-09',
            prevYear2: null,
            prevYear10: null,
        });
    });

    it('글의 국채 기준일이 이미 세션 날짜면 공급자도 저장소도 부르지 않는다(멱등)', async () => {
        const deps = makeDeps();

        const result = await refreshCloseTreasury(
            deps,
            article({ treasury: treasury('2026-12-09', 4.5) }),
            NOW
        );

        expect(result.outcome).toBe('current');
        expect(deps.getTreasury).not.toHaveBeenCalled();
        expect(deps.repository.updateCloseData).not.toHaveBeenCalled();
        expect(deps.revalidate).not.toHaveBeenCalled();
    });

    it('공급자가 아직 같은 전 거래일 값을 내면 글을 건드리지 않는다', async () => {
        const deps = makeDeps({
            getTreasury: vi.fn().mockResolvedValue(fresh('2026-12-08', 4.4)),
        });

        const result = await refreshCloseTreasury(deps, article(), NOW);

        expect(result.outcome).toBe('waiting');
        expect(deps.repository.updateCloseData).not.toHaveBeenCalled();
        expect(deps.revalidate).not.toHaveBeenCalled();
    });

    it('공급자가 값을 못 주면(null) 글을 건드리지 않는다', async () => {
        const deps = makeDeps({
            getTreasury: vi.fn().mockResolvedValue(null),
        });

        const result = await refreshCloseTreasury(deps, article(), NOW);

        expect(result.outcome).toBe('waiting');
        expect(deps.repository.updateCloseData).not.toHaveBeenCalled();
    });

    it('다른 실행이 먼저 썼으면(저장소가 쓰지 않음) 태그를 무효화하지 않는다', async () => {
        const deps = makeDeps({
            repository: recordingRepository(false).repository,
        });

        const result = await refreshCloseTreasury(deps, article(), NOW);

        expect(result.outcome).toBe('raced');
        expect(deps.revalidate).not.toHaveBeenCalled();
    });

    it('쓸 때 국채가 없던 글은 건드리지 않는다: 서술이 "못 불러왔다"고 적었을 수 있어 missing을 그대로 둔다', async () => {
        // core 글 생성 프롬프트는 `missing`에 이름이 있는 항목을 "없다"고 쓰지 않고, 중요할 때만 못 불러왔다고 적게 한다
        // (`marketWrapPrompt`의 "Unavailable data" 규칙). 표만 채우고 missing에서 빼면 서술과 표가 어긋난다.
        const { writes, repository } = recordingRepository();
        const deps = makeDeps({ repository });
        const before = article({
            treasury: null,
            missing: ['treasury', 'news'],
        });

        const result = await refreshCloseTreasury(deps, before, NOW);

        expect(result).toEqual({ outcome: 'unavailable', article: before });
        expect(deps.getTreasury).not.toHaveBeenCalled();
        expect(writes).toEqual([]);
        expect(deps.revalidate).not.toHaveBeenCalled();
    });

    it('공급자 읽기가 던지면 그대로 던진다(호출부가 삼킨다)', async () => {
        const deps = makeDeps({
            getTreasury: vi.fn().mockRejectedValue(new Error('boom')),
        });

        await expect(
            refreshCloseTreasury(deps, article(), NOW)
        ).rejects.toThrow('boom');
        expect(deps.repository.updateCloseData).not.toHaveBeenCalled();
    });
});
