const mocks = vi.hoisted(() => ({
    launched: vi.fn(),
    consume: vi.fn(),
    fetchNews: vi.fn(),
    assetInfo: vi.fn(),
}));
vi.mock('@/shared/api/publicApiEnabled', () => ({
    isPublicApiEnabled: mocks.launched,
}));
vi.mock(
    '@/entities/siglens-api-key/server/rateLimit',
    async importOriginal => ({
        ...(await importOriginal<
            typeof import('@/entities/siglens-api-key/server/rateLimit')
        >()),
        consumeRateLimit: mocks.consume,
    })
);
vi.mock('@/entities/ticker/lib/resolveMarketProfile', () => ({
    resolveMarketProfile: async () => 'us-equity',
}));
vi.mock('@/entities/ticker/server/koreanNameStore', () => ({
    correctKrSymbolSuffix: async (symbol: string) =>
        symbol === '253450.KS' ? '253450.KQ' : symbol,
}));
vi.mock('@/entities/ticker/server/resolveAssetInfo', () => ({
    resolveAssetInfoOrNull: mocks.assetInfo,
}));
vi.mock('@/entities/news-article/server/fetchLatestNews', () => ({
    fetchLatestNews: mocks.fetchNews,
}));

import { TOOL_TIMEOUT_MS } from '@y0ngha/siglens-core';
import { callLatestNewsTool, latestNewsTools } from '@/app/api/v1/latestNews';
import { isServerLlmAllowed } from '@/shared/lib/serverLlmPolicy';

const principal = {
    keyId: 'k1',
    keyName: 'n',
    keyPrefix: 'slk_abcdef',
    userId: 'user-7',
    tier: 'member',
} as const;

const article = (id: number, over: object = {}) => ({
    id: String(id),
    symbol: 'AAPL',
    source: 'cnbc.com',
    url: `https://example.com/${id}`,
    publishedAt: '2026-12-23T01:00:00Z',
    titleEn: `title ${id}`,
    bodyEn: null,
    ...over,
});

const callTool = async (args: Record<string, unknown>) => {
    const { isError, content } = await callLatestNewsTool(args, principal);
    const [first] = content;
    if (first?.type !== 'text') throw new Error('expected text');
    return { isError, body: JSON.parse(first.text) };
};

describe('get_latest_news', () => {
    beforeEach(() => {
        mocks.launched.mockReset().mockReturnValue(false);
        mocks.consume.mockReset().mockResolvedValue({
            allowed: true,
            window: 'minute',
            limit: 60,
            remaining: 59,
            resetAtEpochSeconds: 1_792_000_020,
            retryAfterSeconds: 20,
        });
        mocks.assetInfo
            .mockReset()
            .mockResolvedValue({ name: 'Apple Inc.', fmpSymbol: 'FMP' });
        mocks.fetchNews.mockReset().mockResolvedValue({
            articles: [
                article(0, { bodyEn: 'opening', bodyTruncated: true }),
                ...Array.from({ length: 29 }, (_, i) => article(i + 1)),
            ],
            sources: [{ name: 'FMP', status: 'failed', count: 0 }],
        });
    });

    it('기사 원문과 출처별 상태를 준다', async () => {
        const { isError, body } = await callTool({ symbol: 'aapl' });
        expect(isError).toBe(false);
        expect(body.data).toMatchObject({
            symbol: 'AAPL',
            found: 30,
            sources: [{ name: 'FMP', status: 'failed' }],
        });
        expect(body.data.articles).toHaveLength(20);
        expect(body.data.articles[0]).toEqual({
            title: 'title 0',
            source: 'cnbc.com',
            publishedAt: '2026-12-23T01:00:00Z',
            url: 'https://example.com/0',
            text: 'opening',
            truncated: true,
        });
        expect(body.data.articles[1]).not.toHaveProperty('truncated');
        expect(mocks.fetchNews).toHaveBeenCalledWith({
            symbol: 'AAPL',
            profile: 'us-equity',
            fmpSymbol: 'FMP',
            includeUnofficial: true,
        });
        expect(mocks.consume).toHaveBeenCalledWith('user-7', 'data');
    });

    it('달라는 만큼만 준다', async () => {
        const { body } = await callTool({ symbol: 'AAPL', limit: 3 });
        expect(body.data.articles).toHaveLength(3);
        expect(body.data.found).toBe(30);
    });

    it.each([
        ['종목 없음', {}, 'invalid_args'],
        ['너무 많은 개수', { symbol: 'AAPL', limit: 41 }, 'invalid_args'],
        ['종목 모양이 아닌 값', { symbol: '../etc' }, 'invalid_symbol'],
    ])('%s은 한도를 쓰지 않고 거절한다', async (_name, args, code) => {
        const { isError, body } = await callTool(args);
        expect(isError).toBe(true);
        expect(body).toMatchObject({ error: { code } });
        expect(mocks.consume).not.toHaveBeenCalled();
    });

    it('한도를 넘으면 기사를 가져오지 않는다', async () => {
        mocks.consume.mockResolvedValue({
            allowed: false,
            window: 'minute',
            limit: 60,
            remaining: 0,
            resetAtEpochSeconds: 1_792_000_020,
            retryAfterSeconds: 20,
        });
        const { body } = await callTool({ symbol: 'AAPL' });
        expect(body).toMatchObject({ error: { code: 'rate_limited' } });
        expect(mocks.fetchNews).not.toHaveBeenCalled();
    });

    it('한국 종목의 틀린 시장 접미사를 바로잡는다', async () => {
        const { body } = await callTool({ symbol: '253450.KS' });
        expect(body.data.symbol).toBe('253450.KQ');
    });

    it('사이트의 LLM 키를 쓸 수 없는 흐름에서 돈다', async () => {
        const allowed: boolean[] = [];
        mocks.assetInfo.mockImplementation(async () => {
            allowed.push(isServerLlmAllowed());
            return null;
        });
        await callTool({ symbol: 'AAPL' });
        expect(allowed).toEqual([false]);
    });

    it('제때 끝나지 않으면 기다리지 않고 알린다', async () => {
        vi.useFakeTimers();
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        try {
            mocks.assetInfo.mockReturnValue(new Promise(() => undefined));
            const pending = callTool({ symbol: 'AAPL' });
            await vi.advanceTimersByTimeAsync(TOOL_TIMEOUT_MS.free);
            expect((await pending).body).toMatchObject({
                error: { code: 'tool_timeout' },
            });
        } finally {
            vi.useRealTimers();
            vi.restoreAllMocks();
        }
    });

    it('지정 회원 전용 상태에서만 연다', () => {
        expect(latestNewsTools().map(({ name }) => name)).toEqual([
            'get_latest_news',
        ]);
        mocks.launched.mockReturnValue(true);
        expect(latestNewsTools()).toEqual([]);
    });
});
