const { mockSearch } = vi.hoisted(() => ({ mockSearch: vi.fn() }));
vi.mock('@/shared/api/yahoo/createYahooClient', () => ({
    getYahooClient: () => ({ search: mockSearch }),
}));

import { searchYahooNews } from '@/shared/api/yahoo/yahooSearch';

const tagged = (title: string, relatedTickers?: string[]) => ({
    title,
    relatedTickers,
});
const titles = async (symbol: string) =>
    (await searchYahooNews(symbol, 'query', 20)).map(({ title }) => title);

describe('searchYahooNews', () => {
    // 목을 돌려주면 vitest가 정리 함수로 다시 부르므로 중괄호로 감싼다.
    beforeEach(() => {
        mockSearch.mockReset();
    });

    it('이 종목이 관련 종목으로 달린 기사만 남긴다', async () => {
        mockSearch.mockResolvedValue({
            news: [
                tagged('mine', ['MSFT', 'AAPL']),
                tagged('other', ['MSFT']),
                tagged('untagged'),
            ],
        });
        await expect(titles('AAPL')).resolves.toEqual(['mine']);
        expect(mockSearch).toHaveBeenCalledWith('query', {
            quotesCount: 0,
            newsCount: 20,
        });
    });

    it('같은 회사의 다른 종류주 기사도 쓴다', async () => {
        mockSearch.mockResolvedValue({
            news: [tagged('b', ['BRK-B']), tagged('x', ['BRKR'])],
        });
        await expect(titles('BRK-A')).resolves.toEqual(['b']);
        mockSearch.mockResolvedValue({
            news: [tagged('google', ['GOOGN']), tagged('x', ['GOOS'])],
        });
        await expect(titles('GOOGL')).resolves.toEqual(['google']);
    });

    it('코인의 -USD를 종류주로 보지 않는다', async () => {
        mockSearch.mockResolvedValue({
            news: [tagged('pair', ['ETH-BTC']), tagged('usd', ['ETH-USD'])],
        });
        await expect(titles('ETH-USD')).resolves.toEqual(['usd']);
    });

    it('실패를 삼키지 않는다', async () => {
        mockSearch.mockRejectedValue(new Error('down'));
        await expect(titles('AAPL')).rejects.toThrow('down');
    });
});
