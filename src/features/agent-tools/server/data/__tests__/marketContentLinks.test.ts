vi.mock('server-only', () => ({}));
vi.mock('@/entities/market-issue/api/marketIssueStaticCache', () => ({
    loadActiveIssuesStatic: vi.fn(),
}));
vi.mock('@/entities/market-article/api/marketArticleStaticCache', () => ({
    MARKET_ARTICLE_LIST_LIMIT: 60,
    loadRecentMarketArticlesStatic: vi.fn(),
    loadRecentPreopenArticlesStatic: vi.fn(),
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    loadRecentMarketArticlesStatic,
    loadRecentPreopenArticlesStatic,
} from '@/entities/market-article/api/marketArticleStaticCache';
import { loadActiveIssuesStatic } from '@/entities/market-issue/api/marketIssueStaticCache';
import {
    readActiveIssuesField,
    readLatestArticleField,
} from '@/features/agent-tools/server/data/marketContentLinks';

const issuesMock = vi.mocked(loadActiveIssuesStatic);
const closeMock = vi.mocked(loadRecentMarketArticlesStatic);
const preopenMock = vi.mocked(loadRecentPreopenArticlesStatic);

function issue(slug: string, summaryKo: string) {
    return {
        slug,
        titleKo: `${slug} 제목`,
        summaryKo,
        lastSeen: '2026-12-10T15:40:00.000Z',
        indexable: true,
    };
}

function article(
    kind: 'close' | 'preopen',
    slug: string,
    publishedAt: string | null,
    status: 'published' | 'data_only' = 'published'
) {
    return { kind, slug, title: `${slug} 글`, status, publishedAt } as never;
}

beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('readActiveIssuesField', () => {
    it('제목과 요약의 첫 문장과 절대 주소를 돌려주고 3건까지만 싣는다', async () => {
        issuesMock.mockResolvedValue({
            status: 'found',
            value: [
                issue('a-20261210', '첫 문장이에요.\n둘째 문장이에요.'),
                issue('b-20261210', '하나예요.'),
                issue('c-20261210', '셋이에요.'),
                issue('d-20261210', '넷이에요.'),
            ],
        });

        const field = await readActiveIssuesField('get_market_overview', 'us');

        expect(field).toHaveLength(3);
        expect(issuesMock).toHaveBeenCalledWith('us');
        expect(field[0]).toEqual({
            title: 'a-20261210 제목',
            summary: '첫 문장이에요.',
            url: 'https://siglens.io/market/issues/a-20261210',
        });
    });

    it('읽지 못했거나 던지면 빈 배열이다(나머지 결과는 막지 않는다)', async () => {
        issuesMock.mockResolvedValueOnce({ status: 'degraded' });
        expect(
            await readActiveIssuesField('get_market_overview', 'us')
        ).toEqual([]);

        issuesMock.mockRejectedValueOnce(new Error('boom'));
        expect(
            await readActiveIssuesField('get_market_overview', 'us')
        ).toEqual([]);
    });
});

describe('readLatestArticleField', () => {
    it('마감 글과 장 시작 전 글 중 발행 시각이 늦은 쪽을 돌려준다', async () => {
        closeMock.mockResolvedValue({
            status: 'found',
            value: [article('close', '2026-12-09', '2026-12-10T00:30:00.000Z')],
        });
        preopenMock.mockResolvedValue({
            status: 'found',
            value: [
                article('preopen', '2026-12-10', '2026-12-10T12:30:00.000Z'),
            ],
        });

        const field = await readLatestArticleField('get_market_overview');

        expect(field).toEqual({
            title: '2026-12-10 글',
            url: 'https://siglens.io/market/daily/us/2026-12-10/preopen',
            publishedAt: '2026-12-10T12:30:00.000Z',
        });
    });

    it('본문이 없는 글(data_only)과 발행 시각이 없는 글은 권하지 않는다', async () => {
        closeMock.mockResolvedValue({
            status: 'found',
            value: [
                article(
                    'close',
                    '2026-12-10',
                    '2026-12-11T00:30:00.000Z',
                    'data_only'
                ),
                article('close', '2026-12-09', '2026-12-10T00:30:00.000Z'),
            ],
        });
        preopenMock.mockResolvedValue({ status: 'missing' });

        const field = await readLatestArticleField('get_market_overview');

        expect(field?.url).toBe(
            'https://siglens.io/market/daily/us/2026-12-09'
        );
    });

    it('글이 없거나 읽지 못하면 null이다', async () => {
        closeMock.mockResolvedValue({ status: 'missing' });
        preopenMock.mockResolvedValue({ status: 'degraded' });
        expect(await readLatestArticleField('get_market_overview')).toBeNull();

        closeMock.mockRejectedValue(new Error('boom'));
        expect(await readLatestArticleField('get_market_overview')).toBeNull();
    });
});
