const mocks = vi.hoisted(() => ({
    loadRecentMarketArticlesStatic: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock(
    '@/entities/market-article/api/marketArticleStaticCache',
    async importOriginal => ({
        ...(await importOriginal<
            typeof import('@/entities/market-article/api/marketArticleStaticCache')
        >()),
        loadRecentMarketArticlesStatic: mocks.loadRecentMarketArticlesStatic,
    })
);

import { marketArticleListItem } from '@/__tests__/fixtures/marketArticleFixtures';
import { issueRecord } from '@/__tests__/fixtures/marketIssueFixtures';
import { resolveIssueCloseArticlePath } from '../_lib/resolveCloseArticle';

function close(
    sessionDate: string,
    status: 'published' | 'data_only' = 'published'
) {
    return marketArticleListItem({ slug: sessionDate, sessionDate, status });
}

function found(...items: ReturnType<typeof close>[]) {
    mocks.loadRecentMarketArticlesStatic.mockResolvedValue({
        status: 'found',
        value: items,
    });
}

// 2026-12-10 15:40Z는 ET 10:40(장중)이다.
const MIDDAY = issueRecord({ lastSeen: new Date('2026-12-10T15:40:00.000Z') });
// 2026-12-11 01:30Z는 ET 12-10 20:30(장 마감 뒤)이다.
const AFTER_CLOSE = issueRecord({
    lastSeen: new Date('2026-12-11T01:30:00.000Z'),
});

beforeEach(() => {
    vi.clearAllMocks();
});

describe('resolveIssueCloseArticlePath', () => {
    it('이슈 날짜(ET)의 마감 글이 있으면 그 글 경로를 준다', async () => {
        found(close('2026-12-10'), close('2026-12-09'));

        expect(await resolveIssueCloseArticlePath(AFTER_CLOSE)).toBe(
            '/market/daily/us/2026-12-10'
        );
    });

    it('이슈 날짜의 글이 아직 없으면 직전 거래일 글이다', async () => {
        found(close('2026-12-09'), close('2026-12-08'));

        expect(await resolveIssueCloseArticlePath(MIDDAY)).toBe(
            '/market/daily/us/2026-12-09'
        );
    });

    it('이슈 날짜보다 늦은 글과 본문이 없는(data_only) 글은 건너뛴다', async () => {
        found(
            close('2026-12-11'),
            close('2026-12-10', 'data_only'),
            close('2026-12-08')
        );

        expect(await resolveIssueCloseArticlePath(AFTER_CLOSE)).toBe(
            '/market/daily/us/2026-12-08'
        );
    });

    it('목록 순서와 무관하게 가장 늦은 날짜를 고른다', async () => {
        found(close('2026-12-03'), close('2026-12-09'), close('2026-12-04'));

        expect(await resolveIssueCloseArticlePath(MIDDAY)).toBe(
            '/market/daily/us/2026-12-09'
        );
    });

    it('해당하는 글이 없거나 목록을 읽지 못하면 null이다(화면이 허브로 보낸다)', async () => {
        found(close('2026-12-11'));
        expect(await resolveIssueCloseArticlePath(MIDDAY)).toBeNull();

        for (const status of ['missing', 'degraded']) {
            mocks.loadRecentMarketArticlesStatic.mockResolvedValue({ status });
            expect(await resolveIssueCloseArticlePath(MIDDAY)).toBeNull();
        }
    });
});
