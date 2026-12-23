const mocks = vi.hoisted(() => ({
    site: vi.fn(),
    koreanName: vi.fn(),
    naver: vi.fn(),
    hasNaver: vi.fn(),
    yahoo: vi.fn(),
    getOrSet: vi.fn(),
    coin: vi.fn(),
}));
vi.mock('@/entities/news-article/server/getNewsClient', () => ({
    getNewsClient: (source: string) => ({
        fetchNewsForPeriod: (symbol: string, lookbackMs: number) =>
            mocks.site(source, symbol, lookbackMs),
    }),
    resolveKoreanQuery: mocks.koreanName,
}));
vi.mock('@/shared/api/naver/naverSearch', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/shared/api/naver/naverSearch')
    >()),
    hasNaverCredentials: mocks.hasNaver,
    searchNaverNewsOrThrow: mocks.naver,
}));
vi.mock('@/shared/api/yahoo/yahooSearch', () => ({
    searchYahooNews: mocks.yahoo,
}));
vi.mock('@/entities/ticker/server/cryptoAssetStore', () => ({
    getCryptoAsset: mocks.coin,
}));
vi.mock('@/shared/cache/getOrSetCache', () => ({
    getOrSetCache: mocks.getOrSet,
}));

import type { NewsItem } from '@y0ngha/siglens-core';
import { fetchLatestNews } from '@/entities/news-article/server/fetchLatestNews';

const NOW = new Date('2026-12-23T06:00:00Z');
const HOUR_AGO = '2026-12-23T05:00:00.000Z';

const fmpArticle: NewsItem = {
    id: 'fmp',
    symbol: 'AAPL',
    source: 'cnbc.com',
    url: 'https://example.com/fmp',
    publishedAt: HOUR_AGO,
    titleEn: 'Apple from FMP',
    bodyEn: 'text',
};
const naverEntry = (title: string) => ({
    title,
    originallink: `https://example.com/${encodeURIComponent(title)}`,
    description: '본문 일부...',
    pubDate: 'Wed, 23 Dec 2026 14:00:00 +0900',
});
const yahooEntry = {
    title: 'Apple from Yahoo',
    publisher: 'Motley Fool',
    link: 'https://finance.yahoo.com/apple',
    providerPublishTime: new Date(HOUR_AGO),
};

const us = {
    symbol: 'AAPL',
    profile: 'us-equity',
    fmpSymbol: undefined,
    includeUnofficial: true,
};
const fetchUs = (over: object = {}) =>
    fetchLatestNews({ ...us, ...over } as Parameters<
        typeof fetchLatestNews
    >[0]);

describe('fetchLatestNews', () => {
    /** 캐시에 넘긴 값마다 저장해도 된다고 했는지. */
    let cacheable: boolean[];

    beforeEach(() => {
        vi.useFakeTimers({ now: NOW });
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        mocks.site.mockReset().mockResolvedValue([fmpArticle]);
        mocks.koreanName.mockReset().mockResolvedValue('애플');
        mocks.hasNaver.mockReset().mockReturnValue(true);
        mocks.naver
            .mockReset()
            .mockImplementation(async (_query, _count, sort) =>
                sort === 'date'
                    ? [
                          naverEntry('<b>애플</b> 신고가'),
                          naverEntry('코스피 마감'),
                      ]
                    : [naverEntry('애플 실적 전망')]
            );
        mocks.yahoo.mockReset().mockResolvedValue([yahooEntry]);
        mocks.coin.mockReset().mockResolvedValue({
            name: 'Ethereum USD',
            koreanName: '이더리움',
        });
        mocks.getOrSet
            .mockReset()
            .mockImplementation(async (_key, _ttl, load, shouldCache) => {
                const value = await load();
                cacheable.push(shouldCache(value));
                return value;
            });
        cacheable = [];
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('미국 주식은 세 출처를 합치고, 네이버는 제목에 이름이 있는 기사만 남긴다', async () => {
        const { articles, sources } = await fetchUs();
        expect(articles.map(({ titleEn }) => titleEn).toSorted()).toEqual([
            'Apple from FMP',
            'Apple from Yahoo',
            '애플 신고가',
            '애플 실적 전망',
        ]);
        expect(sources).toEqual([
            { name: 'FMP', status: 'ok', count: 1 },
            { name: 'Naver', status: 'ok', count: 2 },
            { name: 'Yahoo Finance', status: 'ok', count: 1 },
        ]);
        expect(mocks.naver).toHaveBeenCalledWith(
            '애플 주가',
            expect.any(Number),
            'date'
        );
        expect(cacheable).toEqual([true]);
        expect(
            articles.find(({ source }) => source === 'Motley Fool')
        ).toMatchObject({ publishedAt: HOUR_AGO, bodyEn: null });
    });

    it('한국 종목은 네이버에서 이름만으로 찾는다', async () => {
        mocks.koreanName.mockResolvedValue('삼성전자');
        mocks.naver.mockResolvedValue([naverEntry('삼성전자 투자 확대')]);
        const { sources } = await fetchUs({
            symbol: '005930.KS',
            profile: 'kr-equity',
        });
        expect(sources.map(({ name }) => name)).toEqual(['Naver']);
        expect(mocks.naver.mock.calls.map(([query]) => query)).toEqual([
            '삼성전자',
            '삼성전자',
        ]);
        expect(mocks.site).not.toHaveBeenCalled();
        expect(mocks.yahoo).not.toHaveBeenCalled();
    });

    it.each([
        ['종류주', { symbol: 'BRK.B' }, 'BRK-B'],
        ['지수', { symbol: 'GSPC', fmpSymbol: '^GSPC' }, '^GSPC'],
    ])('%s는 Yahoo 표기로 바꿔 찾는다', async (_name, over, symbol) => {
        await fetchUs(over);
        expect(mocks.yahoo).toHaveBeenCalledWith(
            symbol,
            symbol,
            expect.any(Number)
        );
    });

    it('코인은 Yahoo에서 영어 이름으로, 네이버에서 한국어 이름으로 찾는다', async () => {
        await fetchUs({ symbol: 'ETHUSD', profile: 'crypto' });
        expect(mocks.yahoo).toHaveBeenCalledWith(
            'ETH-USD',
            'Ethereum',
            expect.any(Number)
        );
        expect(mocks.naver).toHaveBeenCalledWith(
            '이더리움',
            expect.any(Number),
            'date'
        );
        expect(mocks.site).toHaveBeenCalledWith(
            'crypto',
            'ETHUSD',
            expect.any(Number)
        );
        expect(mocks.koreanName).not.toHaveBeenCalled();
    });

    it('이름을 모르는 코인은 심볼로 찾는다', async () => {
        mocks.coin.mockResolvedValue(null);
        const { sources } = await fetchUs({
            symbol: 'ETHUSD',
            profile: 'crypto',
        });
        expect(mocks.yahoo).toHaveBeenCalledWith(
            'ETH-USD',
            'ETH-USD',
            expect.any(Number)
        );
        expect(sources).toContainEqual({
            name: 'Naver',
            status: 'skipped',
            count: 0,
        });
    });

    it('두 번의 검색에 함께 나온 기사는 한 번만 센다', async () => {
        mocks.naver.mockResolvedValue([naverEntry('애플 신고가')]);
        const { sources } = await fetchUs();
        expect(sources).toContainEqual({
            name: 'Naver',
            status: 'ok',
            count: 1,
        });
    });

    it('비공식 출처를 끄면 Yahoo를 부르지 않고 다른 캐시에 둔다', async () => {
        await fetchUs();
        await fetchUs({ includeUnofficial: false });
        expect(mocks.yahoo).toHaveBeenCalledOnce();
        const [first, second] = mocks.getOrSet.mock.calls.map(([key]) => key);
        expect(first).not.toBe(second);
    });

    it('10분 동안 다시 쓴다', async () => {
        await fetchUs();
        expect(mocks.getOrSet).toHaveBeenCalledExactlyOnceWith(
            expect.any(String),
            600,
            expect.any(Function),
            expect.any(Function)
        );
    });

    it('네이버 키가 없으면 그 출처를 뺀다', async () => {
        mocks.hasNaver.mockReturnValue(false);
        const { sources } = await fetchUs();
        expect(sources.map(({ name }) => name)).toEqual([
            'FMP',
            'Yahoo Finance',
        ]);
    });

    it('한국어 이름을 모르면 네이버를 검색하지 않고, 찾지 않았다고 알린다', async () => {
        mocks.koreanName.mockResolvedValue(null);
        const { sources } = await fetchUs();
        expect(mocks.naver).not.toHaveBeenCalled();
        expect(sources).toContainEqual({
            name: 'Naver',
            status: 'skipped',
            count: 0,
        });
        expect(cacheable).toEqual([true]);
    });

    it('네이버의 실패를 기사 없음으로 알리지 않고, 빈손이면 캐시에 두지 않는다', async () => {
        mocks.koreanName.mockResolvedValue('삼성전자');
        const kr = { symbol: '005930.KS', profile: 'kr-equity' };
        mocks.naver.mockRejectedValue(new Error('naver news non_ok 401'));
        expect(await fetchUs(kr)).toEqual({
            articles: [],
            sources: [{ name: 'Naver', status: 'failed', count: 0 }],
        });
        mocks.naver.mockResolvedValue([]);
        expect(await fetchUs(kr)).toMatchObject({
            sources: [{ name: 'Naver', status: 'ok', count: 0 }],
        });
        expect(cacheable).toEqual([false, false]);
    });

    it('30일이 지난 기사는 버린다', async () => {
        mocks.site.mockResolvedValue([
            { ...fmpArticle, publishedAt: '2026-11-01T00:00:00.000Z' },
        ]);
        const { sources } = await fetchUs();
        expect(sources[0]).toEqual({ name: 'FMP', status: 'ok', count: 0 });
    });

    it('실패한 출처와 답이 없는 출처를 알리고 나머지로 답하며, 캐시에 두지 않는다', async () => {
        mocks.site.mockRejectedValue(new Error('down'));
        mocks.yahoo.mockReturnValue(new Promise(() => undefined));
        const pending = fetchUs();
        await vi.advanceTimersByTimeAsync(10_000);
        const latest = await pending;
        expect(latest.sources.map(({ status }) => status)).toEqual([
            'failed',
            'ok',
            'failed',
        ]);
        expect(latest.articles).toHaveLength(2);
        expect(cacheable).toEqual([false]);
    });
});
