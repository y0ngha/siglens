import { defined } from '@/shared/test-utils/defined';
import { NAV_TREE } from '@/widgets/layout/utils/headerNavTree';
import {
    isHrefActive,
    isLinkActive,
    isPathWithin,
    isVerticalActive,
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

describe('isHrefActive', () => {
    it('matches only on exact equality', () => {
        // `/market`은 `/market/kr`의 접두사다 — 접두사 매칭이면 한국 페이지에서
        // 미국 항목도 활성이 되어 지역을 나눈 목적이 화면에서 사라진다.
        expect(isHrefActive('/market', '/market')).toBe(true);
        expect(isHrefActive('/market', '/market/kr')).toBe(false);
        expect(isHrefActive('/market', null)).toBe(false);
    });
});

describe('isVerticalActive', () => {
    const market = NAV_TREE.find(v => v.id === 'market')!;
    const news = NAV_TREE.find(v => v.id === 'news')!;

    it('activates on any of its own region hrefs', () => {
        expect(isVerticalActive(market, '/market')).toBe(true);
        expect(isVerticalActive(market, '/market/kr')).toBe(true);
    });

    it('activates on a second-level destination', () => {
        expect(isVerticalActive(news, '/news/stock')).toBe(true);
    });

    it('activates on a child route that is not in the tree', () => {
        // 앞으로 추가될 카테고리에서도 1단 메뉴가 활성으로 보여야 한다.
        expect(isVerticalActive(news, '/news/some-future-slug')).toBe(true);
    });

    it('does not activate on another vertical', () => {
        expect(isVerticalActive(market, '/news')).toBe(false);
        expect(isVerticalActive(news, '/market/kr')).toBe(false);
    });

    it('does not activate when the path is unknown', () => {
        expect(isVerticalActive(market, null)).toBe(false);
    });
});

describe('isLinkActive', () => {
    it('uses exact match by default', () => {
        expect(isLinkActive({ href: '/market' }, '/market')).toBe(true);
        expect(isLinkActive({ href: '/market' }, '/market/kr')).toBe(false);
    });

    it('never marks an external link active, even when the path equals its href', () => {
        const external = { locales: ['ko' as const] };
        expect(
            isLinkActive(
                { href: '/x', external, matchSubpaths: true },
                '/x/child'
            )
        ).toBe(false);
        expect(isLinkActive({ href: '/x', external }, '/x')).toBe(false);
    });

    it('matches subpaths when matchSubpaths is set', () => {
        const link = { href: '/market/daily', matchSubpaths: true };
        expect(isLinkActive(link, '/market/daily/us/2026-12-11')).toBe(true);
        expect(isLinkActive(link, '/market/dailyx')).toBe(false);
        expect(isLinkActive(link, null)).toBe(false);
    });
});

describe('isVerticalActive with content groups', () => {
    const market = defined(NAV_TREE.find(v => v.id === 'market'));
    const briefing = defined(NAV_TREE.find(v => v.id === 'briefing'));

    it('activates briefing on every content destination and its subpaths', () => {
        for (const path of [
            '/market/daily',
            '/market/daily/kr',
            '/market/issues/x',
            '/market/expectations',
        ]) {
            expect(isVerticalActive(briefing, path)).toBe(true);
        }
    });

    it('does not let market claim paths the briefing group owns', () => {
        expect(isVerticalActive(market, '/market/daily/us')).toBe(false);
        expect(isVerticalActive(market, '/market/issues')).toBe(false);
        expect(isVerticalActive(market, '/market/expectations')).toBe(false);
        // 그 밖의 시장 하위 경로는 그대로 시장이 가진다.
        expect(isVerticalActive(market, '/market/signals')).toBe(true);
    });

    it('does not activate briefing on market-analysis pages', () => {
        expect(isVerticalActive(briefing, '/market')).toBe(false);
        expect(isVerticalActive(briefing, '/market/kr')).toBe(false);
    });
});
