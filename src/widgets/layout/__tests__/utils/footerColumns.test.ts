import {
    CATEGORY_CONFIG,
    categoriesInRegion,
} from '@/entities/market-news/lib/categoryConfig';
import {
    NAV_CONTENT_GROUPS,
    NAV_VERTICALS,
} from '@/shared/config/assetClassNav';
import { defined } from '@/shared/test-utils/defined';
import {
    columnOf,
    contentColumnOf,
    footerColumns,
} from '../../utils/footerColumns';

/** 키와 값을 그대로 이어 붙이는 번역 대역 — 어떤 키가 어떤 인자로 불렸는지 결과에서 읽힌다. */
const tNav = (key: string, values?: Record<string, string>) =>
    values ? `${key}(${Object.values(values).join(',')})` : key;

describe('columnOf', () => {
    const market = NAV_VERTICALS.find(v => v.id === 'market')!;
    const news = NAV_VERTICALS.find(v => v.id === 'news')!;

    it('열 id와 제목은 버티컬에서 온다', () => {
        const column = columnOf(market, tNav);

        expect(column.id).toBe('market');
        expect(column.label).toBe(market.labelKey);
    });

    it('지역 링크를 풀 라벨로 평탄화한다', () => {
        const column = columnOf(market, tNav);

        expect(column.links).toEqual(
            market.regions.map(region => ({
                href: region.href,
                label: region.fullLabelKey,
            }))
        );
    });

    it('지역에 속하지 않는 허브는 열의 첫 항목으로 넣는다', () => {
        const column = columnOf(news, tNav);

        expect(column.links[0]).toEqual({
            href: '/news',
            label: `shared.config.nav.overviewAll(${news.labelKey})`,
        });
    });

    /**
     * 헤더에는 드롭다운이 없어 미국 뉴스 카테고리 페이지로 가는 전역 앵커는 푸터뿐이다. 카테고리가 하나인
     * 지역(한국·암호화폐)은 카테고리 주소가 지역 주소와 같아 따로 넣지 않는다.
     */
    it('뉴스 열은 미국 지역 링크 바로 뒤에 미국 카테고리 링크를 잇고, 주소가 겹치지 않는다', () => {
        const column = columnOf(news, tNav);
        const usCategories = categoriesInRegion('us');
        expect(usCategories.length).toBeGreaterThan(1);

        const hrefs = column.links.map(link => link.href);
        const usIndex = hrefs.indexOf('/news/us');
        expect(
            column.links.slice(usIndex + 1, usIndex + 1 + usCategories.length)
        ).toEqual(
            usCategories.map(category => ({
                href: `/news/${CATEGORY_CONFIG[category].slug}`,
                label: CATEGORY_CONFIG[category].labelKey,
            }))
        );
        expect(new Set(hrefs).size).toBe(hrefs.length);
        expect(hrefs).toContain('/news/kr');
        expect(hrefs).toContain('/news/crypto');
    });

    it('뉴스가 아닌 열에는 카테고리 링크를 붙이지 않는다', () => {
        for (const vertical of NAV_VERTICALS.filter(v => v.id !== 'news')) {
            expect(
                columnOf(vertical, tNav).links.map(l => l.href)
            ).not.toContain('/news/stock');
        }
    });

    it('허브가 지역 목록에 이미 있으면 따로 넣지 않는다', () => {
        const column = columnOf(market, tNav);

        expect(column.links.map(link => link.href)).toEqual(
            market.regions.map(region => region.href)
        );
    });
});

describe('contentColumnOf / footerColumns', () => {
    const briefing = defined(NAV_CONTENT_GROUPS[0]);

    it('콘텐츠 묶음은 링크마다 전체 라벨을 쓴다', () => {
        expect(contentColumnOf(briefing, tNav)).toEqual({
            id: 'briefing',
            label: briefing.labelKey,
            links: briefing.links.map(link => ({
                href: link.href,
                label: link.fullLabelKey,
            })),
        });
    });

    it('시황 열은 시장 열 바로 뒤에 온다', () => {
        expect(footerColumns(tNav).map(column => column.id)).toEqual([
            'market',
            'briefing',
            'fear-greed',
            'news',
            'economy',
        ]);
    });
});
