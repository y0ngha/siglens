import { buildTickerChips } from '@/widgets/market-news/utils/tickerChips';

describe('buildTickerChips', () => {
    it.each(['AAPL', 'BTCUSD', '005930.KS'])(
        '화면이 있는 큐레이션 티커 %s는 뉴스 탭으로 링크한다',
        ticker => {
            expect(buildTickerChips([ticker])).toEqual([
                { ticker, href: `/${ticker}/news` },
            ]);
        }
    );

    it('큐레이션 밖 티커는 링크하지 않는다', () => {
        expect(buildTickerChips(['ZZZNOTREAL'])).toEqual([
            { ticker: 'ZZZNOTREAL', href: null },
        ]);
    });

    it('입력 순서와 중복을 그대로 보존한다', () => {
        expect(
            buildTickerChips(['MSFT', 'AAPL', 'MSFT']).map(chip => chip.ticker)
        ).toEqual(['MSFT', 'AAPL', 'MSFT']);
    });
});
