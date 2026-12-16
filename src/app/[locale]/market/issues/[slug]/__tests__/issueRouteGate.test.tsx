/**
 * 공개 게이트를 **라우트에서 저장소까지** 한 줄로 본다: 로더(`loadIssuePageStatic`)는 목으로 갈아 끼우지 않고, 그 아래의
 * 저장소만 목으로 둔다. 어떤 행이 와도 후보, 브리프 미검증, 없는 슬러그, 모양이 틀린 슬러그는 라우트가 404를 던져야 한다.
 */
const { findBySlug, listIssueArticles } = vi.hoisted(() => ({
    findBySlug: vi.fn(),
    listIssueArticles: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: vi.fn(() => ({ db: {} })),
}));
vi.mock('@/shared/api/offlineBuild', () => ({ isOfflineBuild: () => false }));
vi.mock('@/shared/config/release', () => ({ RELEASE_ID: 'rel-test-1' }));
vi.mock('@/entities/market-issue/api/marketIssueRepository', () => ({
    DrizzleMarketIssueRepository: class {
        findBySlug = findBySlug;
        listIssueArticles = listIssueArticles;
    },
}));
vi.mock('next/cache', () => ({
    revalidateTag: vi.fn(),
    unstable_cache:
        <T,>(fn: () => Promise<T>) =>
        async (): Promise<T> =>
            JSON.parse(JSON.stringify(await fn())) as T,
}));
vi.mock('@/shared/cache/buildDegradedRevalidate', () => ({
    shortenRevalidateForRuntimeDegrade: vi.fn(),
    shortenRevalidateForMissingPage: vi.fn(),
}));
vi.mock('next/navigation', () => ({
    notFound: vi.fn(() => {
        throw new Error('NEXT_NOT_FOUND');
    }),
}));
vi.mock('@/views/market-issues/MarketIssuePage', () => ({
    MarketIssuePage: () => null,
}));
vi.mock('@/views/market-issues/MarketIssueUnavailablePage', () => ({
    MarketIssueUnavailablePage: () => null,
}));

import {
    ISSUE_SLUG,
    issueRecord,
    timelineArticles,
    unbriefedIssueRecord,
} from '@/__tests__/fixtures/marketIssueFixtures';
import { collectJsonLdData } from '@/__tests__/utils/collectJsonLdData';
import MarketIssueRoute, { generateMetadata } from '../page';

const params = (slug: string) => ({
    params: Promise.resolve({ locale: 'ko', slug }),
});

beforeEach(() => {
    vi.clearAllMocks();
    listIssueArticles.mockResolvedValue(timelineArticles(6));
});

describe('이슈 라우트의 공개 게이트(저장소부터 라우트까지)', () => {
    it('검증된 발행 이슈는 열린다', async () => {
        findBySlug.mockResolvedValue(issueRecord());

        const tree = await MarketIssueRoute(params(ISSUE_SLUG));

        expect(collectJsonLdData(tree)).toHaveLength(2);
    });

    it.each([
        ['후보(candidate)', () => issueRecord({ status: 'candidate' })],
        ['브리프가 없는 발행 이슈', () => unbriefedIssueRecord()],
        [
            '요약은 있으나 검증 표식이 거짓인 이슈',
            () => unbriefedIssueRecord({ summaryKo: '요약이에요.' }),
        ],
        [
            '검증 표식은 참이나 요약이 없는 이슈',
            () => issueRecord({ summaryKo: null }),
        ],
        ['없는 슬러그', () => null],
    ])('%s는 메타데이터도 페이지도 404다', async (_label, row) => {
        findBySlug.mockResolvedValue(row());

        await expect(generateMetadata(params(ISSUE_SLUG))).rejects.toThrow(
            'NEXT_NOT_FOUND'
        );
        await expect(MarketIssueRoute(params(ISSUE_SLUG))).rejects.toThrow(
            'NEXT_NOT_FOUND'
        );
    });

    it('후보와 미검증 이슈는 기사 목록도 읽지 않는다(숨긴 이슈의 기사 제목이 새지 않는다)', async () => {
        findBySlug.mockResolvedValue(unbriefedIssueRecord());

        await expect(MarketIssueRoute(params(ISSUE_SLUG))).rejects.toThrow();

        expect(listIssueArticles).not.toHaveBeenCalled();
    });

    it.each(['UPPER-20261210', 'a_b', 'x'.repeat(120), 'a%2Fb'])(
        '모양이 틀린 슬러그(%s)는 DB를 읽지 않고 404다',
        async slug => {
            await expect(MarketIssueRoute(params(slug))).rejects.toThrow(
                'NEXT_NOT_FOUND'
            );
            expect(findBySlug).not.toHaveBeenCalled();
        }
    );
});
