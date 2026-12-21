import { koMessage } from '@/shared/test-utils/koMessage';
import {
    ALL_NAV_REGION_LINKS,
    hasRegionForRoot,
    MARKET_SECTION_REGIONS,
    marketSectionLinks,
    marketSectionRegionHref,
    NAV_CONTENT_GROUPS,
    NAV_VERTICALS,
    regionHrefOf,
    regionsOf,
    type NavVerticalId,
} from '../assetClassNav';

describe('NAV_VERTICALS', () => {
    it('declares every region href under its vertical root', () => {
        // 활성 상태 판정이 `pathname.startsWith(rootHref + '/')`에 기대므로, 이 불변식이
        // 깨지면 그 지역 페이지에서 1단 메뉴가 활성으로 보이지 않는다.
        for (const vertical of NAV_VERTICALS) {
            for (const region of vertical.regions) {
                expect(region.href.startsWith(vertical.rootHref)).toBe(true);
            }
        }
    });

    it('never repeats an href across the whole tree', () => {
        // 같은 목적지가 두 버티컬에 걸리면 활성 표시가 두 곳에 뜨고, 사이트맵 파생도
        // 중복 URL을 내보낸다.
        const hrefs = ALL_NAV_REGION_LINKS.map(l => l.href);
        expect(new Set(hrefs).size).toBe(hrefs.length);
    });

    it('keeps region labels short and full labels self-contained', () => {
        for (const link of ALL_NAV_REGION_LINKS) {
            // 설정은 키만 들고 있으므로 실제 ko 카탈로그에서 꺼내 검증한다.
            const label = koMessage(link.labelKey);
            const fullLabel = koMessage(link.fullLabelKey);
            // 짧은 라벨은 버티컬 맥락 안에서만 읽히므로 수식어가 없어야 한다.
            expect(label).not.toContain(' ');
            // 반대로 fullLabel은 홀로 읽혀도 뜻이 통해야 한다(푸터·히어로가 쓴다).
            expect(fullLabel.length).toBeGreaterThan(label.length);
            expect(fullLabel).toContain(label);
        }
    });

    it('never puts a region label in the vertical label', () => {
        // 지역은 2단이 정한다 — 1단에 "미국"이 남아 있으면 `미국 시장 분석 > 한국`
        // 같은 모순된 경로가 생긴다.
        for (const vertical of NAV_VERTICALS) {
            expect(koMessage(vertical.labelKey)).not.toMatch(
                /미국|한국|암호화폐/
            );
        }
    });

    it('opens 미국 for every vertical and 한국 for every vertical that has data', () => {
        for (const vertical of NAV_VERTICALS) {
            const regions = vertical.regions.map(r => r.region);
            expect(regions[0]).toBe('us');
            expect(regions).toContain('kr');
        }
    });

    it('opens 암호화폐 only for 뉴스 and 공포·탐욕', () => {
        // 공포·탐욕은 core의 전용 암호화폐 6요인 지수가 생기면서 열렸다. 시장 분석은
        // 대응 데이터가 없고 경제는 개념 자체가 없다. 눌렀더니 "표본 부족"만 나오는
        // 링크는 없는 것만 못하다.
        for (const vertical of NAV_VERTICALS) {
            const hasCrypto = vertical.regions.some(r => r.region === 'crypto');
            expect(hasCrypto).toBe(
                vertical.id === 'news' || vertical.id === 'fear-greed'
            );
        }
        expect(regionsOf('fear-greed').map(r => r.href)).toContain(
            '/fear-greed/crypto'
        );
    });
});

describe('regionsOf', () => {
    it('returns the declared regions for a known vertical', () => {
        expect(regionsOf('market').map(r => r.href)).toEqual([
            '/market',
            '/market/kr',
        ]);
    });

    it('throws on an unknown vertical instead of silently returning nothing', () => {
        // 조용히 빈 배열을 주면 오타 하나에 지역 탭이 통째로 사라지고, 화면에는
        // 아무 표시가 없다.
        expect(() => regionsOf('nope' as NavVerticalId)).toThrow(
            /unknown vertical/
        );
    });
});

describe('regionHrefOf', () => {
    it('버티컬·지역 조합의 허브 경로를 돌려준다', () => {
        expect(regionHrefOf('market', 'us')).toBe('/market');
        expect(regionHrefOf('market', 'kr')).toBe('/market/kr');
        expect(regionHrefOf('economy', 'us')).toBe('/economy');
        expect(regionHrefOf('economy', 'kr')).toBe('/economy/kr');
    });

    it('그 지역에 화면이 없으면 던지지 않고 null이다', () => {
        expect(regionHrefOf('market', 'crypto')).toBeNull();
        expect(regionHrefOf('economy', 'crypto')).toBeNull();
    });
});

/**
 * `/news`는 세 지역이 각자 다른 URL이라 허브가 어느 지역에도 속하지 않는다.
 * `hasRegionForRoot`가 뒤집히면 **푸터와 헤더 드로어 양쪽에서 동시에** `/news`
 * 앵커가 사라지고(이미 색인된 URL이 사이트 안에서 고아가 된다) 동시에
 * `/market`·`/fear-greed`·`/economy`가 푸터에 두 번 나온다. 판정식을 한 곳으로
 * 모은 대신 한 글자가 그 결과를 쥐게 됐으므로, 여기서 falsifiable하게 못박는다.
 */
describe('hasRegionForRoot', () => {
    it('지역 링크로 못 가는 루트는 뉴스 허브 하나뿐이다', () => {
        const withoutRegion = NAV_VERTICALS.filter(v => !hasRegionForRoot(v));
        expect(withoutRegion.map(v => v.id)).toEqual(['news']);
    });
});

describe('NAV_CONTENT_GROUPS', () => {
    it('anchors every group after an existing vertical', () => {
        const ids = NAV_VERTICALS.map(v => v.id);
        for (const group of NAV_CONTENT_GROUPS) {
            expect(ids).toContain(group.after);
        }
    });

    it('declares the market-content destinations in reading order', () => {
        const briefing = NAV_CONTENT_GROUPS.find(g => g.id === 'briefing');
        expect(briefing?.after).toBe('market');
        expect(briefing?.links.map(l => l.href)).toEqual([
            '/market/daily',
            '/market/issues',
            '/market/expectations',
        ]);
    });

    it('declares the ko-only radar dashboard as the briefing group external link', () => {
        const briefing = NAV_CONTENT_GROUPS.find(g => g.id === 'briefing');
        expect(briefing?.externalLinks).toEqual([
            {
                labelKey: 'shared.config.nav.content.radar',
                href: 'https://dashboard.siglens.io',
                locales: ['ko'],
            },
        ]);
        expect(koMessage('shared.config.nav.content.radar')).toBe(
            '종목 레이더'
        );
    });

    it('keeps external links as absolute URLs outside every internal href', () => {
        const internal = new Set([
            ...ALL_NAV_REGION_LINKS.map(l => l.href),
            ...NAV_CONTENT_GROUPS.flatMap(g => g.links.map(l => l.href)),
        ]);
        for (const group of NAV_CONTENT_GROUPS) {
            for (const link of group.externalLinks) {
                expect(link.href).toMatch(/^https:\/\//);
                expect(internal.has(link.href)).toBe(false);
                expect(link.locales.length).toBeGreaterThan(0);
            }
        }
    });

    it('never repeats an href already owned by a vertical region', () => {
        const owned = new Set(ALL_NAV_REGION_LINKS.map(l => l.href));
        for (const group of NAV_CONTENT_GROUPS) {
            for (const link of group.links) {
                expect(owned.has(link.href)).toBe(false);
            }
        }
    });

    it('resolves every label key in the ko catalog, full label at least as long', () => {
        for (const group of NAV_CONTENT_GROUPS) {
            expect(koMessage(group.labelKey)).not.toBe(group.labelKey);
            for (const link of group.links) {
                const label = koMessage(link.labelKey);
                const full = koMessage(link.fullLabelKey);
                expect(label).not.toBe(link.labelKey);
                expect(full.length).toBeGreaterThanOrEqual(label.length);
            }
        }
    });
});

describe('marketSectionLinks', () => {
    it('미국 줄은 일곱 항목을 줄 순서대로 그 지역 주소로 낸다', () => {
        expect(marketSectionLinks('us', true)).toEqual([
            { id: 'summary', href: '/market' },
            { id: 'daily', href: '/market/daily/us' },
            { id: 'issues', href: '/market/issues' },
            { id: 'news', href: '/news/us' },
            { id: 'economy', href: '/economy' },
            { id: 'fear-greed', href: '/fear-greed' },
            { id: 'expectations', href: '/market/expectations' },
        ]);
    });

    it('한국 줄은 시장 기대를 빼고 한국 주소를 낸다', () => {
        expect(marketSectionLinks('kr', true)).toEqual([
            { id: 'summary', href: '/market/kr' },
            { id: 'daily', href: '/market/daily/kr' },
            { id: 'issues', href: '/market/issues/kr' },
            { id: 'news', href: '/news/kr' },
            { id: 'economy', href: '/economy/kr' },
            { id: 'fear-greed', href: '/fear-greed/kr' },
        ]);
    });

    it('코인 줄은 뉴스와 공포 탐욕만 낸다', () => {
        expect(marketSectionLinks('crypto', true)).toEqual([
            { id: 'news', href: '/news/crypto' },
            { id: 'fear-greed', href: '/fear-greed/crypto' },
        ]);
    });

    it('한국 주요 이슈가 꺼져 있으면 없는 주소(/market/issues/kr)를 빼고, 미국 주요 이슈는 남긴다', () => {
        expect(marketSectionLinks('kr', false).map(link => link.id)).toEqual([
            'summary',
            'daily',
            'news',
            'economy',
            'fear-greed',
        ]);
        expect(
            marketSectionLinks('us', false).map(link => link.href)
        ).toContain('/market/issues');
    });

    it('버티컬 항목의 주소는 NAV_VERTICALS의 지역 링크와 같다(표를 두 번 적지 않는다)', () => {
        const verticalHrefs = new Set(ALL_NAV_REGION_LINKS.map(l => l.href));
        const sectionHrefs = MARKET_SECTION_REGIONS.flatMap(region =>
            marketSectionLinks(region, true)
                .filter(l =>
                    ['summary', 'news', 'economy', 'fear-greed'].includes(l.id)
                )
                .map(l => l.href)
        );
        expect(new Set(sectionHrefs)).toEqual(verticalHrefs);
    });
});

describe('marketSectionRegionHref', () => {
    it('지금 항목의 같은 항목으로 간다', () => {
        expect(marketSectionRegionHref('fear-greed', 'crypto', true)).toBe(
            '/fear-greed/crypto'
        );
        expect(marketSectionRegionHref('daily', 'kr', true)).toBe(
            '/market/daily/kr'
        );
        expect(marketSectionRegionHref('news', 'us', true)).toBe('/news/us');
    });

    it('그 지역에 없는 항목이면 그 지역의 첫 항목으로 간다', () => {
        expect(marketSectionRegionHref('expectations', 'kr', true)).toBe(
            '/market/kr'
        );
        expect(marketSectionRegionHref('summary', 'crypto', true)).toBe(
            '/news/crypto'
        );
        expect(marketSectionRegionHref('issues', 'kr', false)).toBe(
            '/market/kr'
        );
    });
});
