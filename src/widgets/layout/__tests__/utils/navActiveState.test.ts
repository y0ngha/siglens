import {
    isMarketSectionPath,
    isMyStocksPath,
    isPathWithin,
} from '@/widgets/layout/utils/navActiveState';

describe('isPathWithin', () => {
    it('matches the root itself', () => {
        expect(isPathWithin('/guide', '/guide')).toBe(true);
    });

    it('matches a descendant path', () => {
        expect(isPathWithin('/guide', '/guide/rsi')).toBe(true);
    });

    it('does not match a sibling that merely shares the prefix', () => {
        expect(isPathWithin('/guide', '/guidebook')).toBe(false);
    });

    it('does not match a parent or unrelated path', () => {
        expect(isPathWithin('/guide/rsi', '/guide')).toBe(false);
        expect(isPathWithin('/guide', '/news')).toBe(false);
    });

    it('is false when the path is unknown', () => {
        expect(isPathWithin('/guide', null)).toBe(false);
    });
});

describe('isMarketSectionPath', () => {
    it.each([
        '/market',
        '/market/kr',
        '/market/daily/us/2026-12-11',
        '/market/signals/golden-cross',
        '/news',
        '/news/crypto',
        '/economy',
        '/economy/kr',
        '/fear-greed',
        '/fear-greed/crypto',
    ])('%s는 시장 구역이다', path => {
        expect(isMarketSectionPath(path)).toBe(true);
    });

    it.each([
        '/',
        '/AAPL',
        '/guide',
        '/marketplace',
        '/newsroom',
        '/watchlist',
    ])('%s는 시장 구역이 아니다', path => {
        expect(isMarketSectionPath(path)).toBe(false);
    });

    it('경로를 모르면 false', () => {
        expect(isMarketSectionPath(null)).toBe(false);
    });
});

describe('isMyStocksPath', () => {
    it.each(['/watchlist', '/portfolio', '/portfolio/x'])(
        '%s는 내 종목 화면이다',
        path => {
            expect(isMyStocksPath(path)).toBe(true);
        }
    );

    it.each(['/', '/watchlists', '/market', null])(
        '%s는 내 종목 화면이 아니다',
        path => {
            expect(isMyStocksPath(path)).toBe(false);
        }
    );
});
