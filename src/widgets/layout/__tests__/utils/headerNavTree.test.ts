import {
    CATEGORY_CONFIG,
    categoriesInRegion,
} from '@/entities/market-news/lib/categoryConfig';
import {
    NAV_CONTENT_GROUPS,
    NAV_VERTICALS,
} from '@/shared/config/assetClassNav';
import { RADAR_SITE_URL } from '@/shared/config/radar';
import { isLinkVisible, NAV_TREE } from '@/widgets/layout/utils/headerNavTree';

describe('NAV_TREE', () => {
    it('mirrors the vertical/region skeleton exactly', () => {
        const verticalNodes = NAV_TREE.filter(
            v => !NAV_CONTENT_GROUPS.some(g => g.id === v.id)
        );
        expect(verticalNodes.map(v => v.id)).toEqual(
            NAV_VERTICALS.map(v => v.id)
        );
        for (const [i, vertical] of verticalNodes.entries()) {
            expect(vertical.regions.map(r => r.href)).toEqual(
                NAV_VERTICALS[i].regions.map(r => r.href)
            );
        }
    });

    it('places the briefing group right after market, before fear-greed', () => {
        expect(NAV_TREE.map(v => v.id)).toEqual([
            'market',
            'briefing',
            'fear-greed',
            'news',
            'economy',
        ]);
    });

    it('lists the three market-content destinations as subpath-matching links', () => {
        const briefing = NAV_TREE.find(v => v.id === 'briefing');
        expect(briefing?.regions.map(r => r.href)).toEqual([
            '/market/daily',
            '/market/issues',
            '/market/expectations',
            RADAR_SITE_URL,
        ]);
        expect(
            briefing?.regions
                .filter(r => r.external === undefined)
                .every(r => r.matchSubpaths === true)
        ).toBe(true);
        expect(briefing?.overview).toBeNull();
    });

    it('puts the ko-only radar link last in the briefing group as an external link', () => {
        const radar = NAV_TREE.find(v => v.id === 'briefing')?.regions.at(-1);
        expect(radar).toMatchObject({
            href: RADAR_SITE_URL,
            labelKey: 'shared.config.nav.content.radar',
            children: [],
            external: { locales: ['ko'] },
        });
        expect(radar?.matchSubpaths).toBeUndefined();
    });

    it('keeps external links out of every other vertical', () => {
        const external = NAV_TREE.filter(v => v.id !== 'briefing').flatMap(v =>
            v.regions.filter(r => r.external !== undefined)
        );
        expect(external).toEqual([]);
    });

    it('hands the briefing paths out of the market vertical prefix match', () => {
        expect(NAV_TREE.find(v => v.id === 'market')?.excludedRoots).toEqual([
            '/market/daily',
            '/market/issues',
            '/market/expectations',
        ]);
    });

    it('expands US news categories as second-level destinations', () => {
        // 지역 허브를 한 번 더 거치지 않고 헤더에서 곧장 카테고리로 가는 것이
        // 이 트리의 존재 이유다.
        const usNews = NAV_TREE.find(v => v.id === 'news')?.regions.find(
            r => 'region' in r && r.region === 'us'
        );
        expect(usNews?.children.map(c => c.href)).toEqual(
            categoriesInRegion('us').map(
                c => `/news/${CATEGORY_CONFIG[c].slug}`
            )
        );
    });

    it('leaves single-category regions childless', () => {
        // 지역 링크와 똑같은 목적지 하나를 자식으로 또 그리면 같은 줄이 두 번 나온다.
        for (const vertical of NAV_TREE) {
            for (const region of vertical.regions) {
                if (
                    vertical.id === 'news' &&
                    'region' in region &&
                    region.region === 'us'
                )
                    continue;
                expect(region.children).toEqual([]);
            }
        }
    });

    it('never repeats an href anywhere in the tree', () => {
        const hrefs = NAV_TREE.flatMap(v =>
            v.regions.flatMap(r => [r.href, ...r.children.map(c => c.href)])
        );
        expect(new Set(hrefs).size).toBe(hrefs.length);
    });
});

describe('isLinkVisible', () => {
    const internal = { labelKey: 'k', href: '/x', children: [] };
    const koOnly = { ...internal, external: { locales: ['ko' as const] } };

    it('shows internal links in every locale', () => {
        expect(isLinkVisible(internal, 'ko')).toBe(true);
        expect(isLinkVisible(internal, 'en')).toBe(true);
    });

    it('shows an external link only in its listed locales', () => {
        expect(isLinkVisible(koOnly, 'ko')).toBe(true);
        expect(isLinkVisible(koOnly, 'en')).toBe(false);
        expect(isLinkVisible(koOnly, 'ja')).toBe(false);
        expect(isLinkVisible(koOnly, 'zh')).toBe(false);
    });
});
