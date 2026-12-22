vi.mock('@/widgets/home/HeroIllustration', () => ({
    HeroIllustration: () => null,
}));
// 공포 탐욕 카드 버튼은 받는 중 상태를 React Query로 읽는다. 앱은 루트 프로바이더가 있지만 이 테스트는 페이지만 렌더한다.
vi.mock('@/features/mail-alert/hooks/useFearGreedAlertState', () => ({
    useFearGreedAlertState: () => ({
        query: { data: undefined },
        queryKey: [],
    }),
}));
vi.mock('@/features/watchlist/ui/HomeWatchlistCard', () => ({
    HomeWatchlistCard: () => (
        <section aria-label="내 관심종목">
            <h2>내 관심종목</h2>
        </section>
    ),
}));
vi.mock('@/features/watchlist/ui/WatchlistPillToggle', () => ({
    WatchlistPillToggle: () => null,
}));
vi.mock('@/features/watchlist/ui/WatchlistPillScope', () => ({
    WatchlistPillScope: ({
        children,
    }: {
        children: import('react').ReactNode;
    }) => children,
}));
vi.mock('@/features/ticker-search/ui/SymbolSearchPanel', () => ({
    SymbolSearchPanel: () => null,
}));
// 시황 로더는 DB 캐시를 읽는다 — 글이 필요한 테스트만 값을 준다.
vi.mock('@/app/[locale]/(home)/_lib/loadHomeMarketReports', () => ({
    loadHomeMarketReports: vi.fn(async () => ({ us: [], kr: [] })),
}));
// 종목 카드 로더는 이력과 봉을 읽는다 — 이 파일의 관심사가 아니라 카드 없음으로 둔다.
vi.mock('@/app/[locale]/(home)/_lib/loadHomeAnalysisCards', () => ({
    loadHomeAnalysisCards: vi.fn(async () => []),
}));
// 오늘의 시장 로더는 FMP·DB 캐시를 읽는다 — 화면에 그려질 값만 고정한다.
vi.mock('@/app/[locale]/(home)/_lib/loadHomeTodayMarket', () => ({
    loadHomeTodayMarket: vi.fn(async () => ({
        fearGreed: {
            us: { date: '2026-11-13', score: 45.6, label: 'NEUTRAL' },
            kr: null,
            crypto: null,
        },
        signals: {
            us: {
                computedAt: '2026-11-14T21:00:00.000Z',
                rows: [
                    {
                        symbol: 'NVDA',
                        koreanName: '엔비디아',
                        changePercent: 2.5,
                        signalType: 'golden_cross',
                        expected: false,
                    },
                ],
            },
            kr: { rows: [], computedAt: null },
        },
    })),
}));
const launched = vi.hoisted(() => ({ value: false }));
vi.mock(
    '@/entities/mail-alert/lib/mailAlertConstants',
    async importOriginal => ({
        ...(await importOriginal<
            typeof import('@/entities/mail-alert/lib/mailAlertConstants')
        >()),
        isMailAlertLaunched: () => launched.value,
    })
);
vi.mock('next/link', () => ({
    default: ({
        href,
        children,
        ...rest
    }: {
        href: string;
        children: React.ReactNode;
        [key: string]: unknown;
    }) => (
        <a href={href} {...rest}>
            {children}
        </a>
    ),
}));

import { render, screen, within } from '@testing-library/react';
import React from 'react';
import { marketArticleListItem } from '@/__tests__/fixtures/marketArticleFixtures';
import { loadHomeMarketReports } from '@/app/[locale]/(home)/_lib/loadHomeMarketReports';
import Home from '@/app/[locale]/(home)/page';
import { GUIDE_SEED_CATEGORIES } from '@/entities/guide/types';
import type { MarketArticleListItem } from '@/entities/market-article/model';
import {
    SIGNAL_HUBS,
    signalHubPath,
} from '@/entities/signal-history/lib/signalHubs';
import { loadShowcaseSkills } from '@/entities/skill/api';
import { CRYPTO_CATEGORIES } from '@/shared/config/crypto-categories';
import { TICKER_CATEGORIES } from '@/shared/config/popular-tickers';
import { HOME_POPULAR_ANCHOR_ID } from '@/shared/config/watchlist';
import { guidePathForSkill } from '@/shared/lib/guideLinkLookup';
import { guideCategoryPath, GUIDE_PATH } from '@/shared/lib/guidePaths';
import { defined } from '@/shared/test-utils/defined';
import {
    filterSkillsByTab,
    INITIAL_VISIBLE_COUNT,
    SKILL_TABS,
} from '@/widgets/home/utils/skillTabs';

/**
 * 홈 섹션 구성(WP-25 PR-2) — 순서, 접힌 콘텐츠의 서버 HTML 보존, 메일 카드 자리.
 *
 * 줄이기 작업이 가장 쉽게 깨는 것은 내부 링크다. 아래쪽 구역은 모두 닫힌 `<details>` 줄이고
 * 인기 종목은 그 안에서 탭·접기로 한 번 더 접히지만 **DOM에는 전부 남아야** 크롤러가 따라간다.
 * 그래서 이 파일은 위젯을 목으로 대체하지 않고 실제 인기 종목·기법 목록(`skills/` 파일)·
 * 오늘의 시장을 렌더해 링크 집합을 단언한다.
 */
vi.stubGlobal(
    'ResizeObserver',
    class {
        observe = vi.fn();
        unobserve = vi.fn();
        disconnect = vi.fn();
    }
);

async function renderHome(locale: string) {
    return render(await Home({ params: Promise.resolve({ locale }) }));
}

/** `<main>` 안의 링크 — 머리말·바닥글·JSON-LD `<script>`는 세지 않는다. */
function mainHrefs(container: HTMLElement): Set<string> {
    const main = container.querySelector('main');
    return new Set(
        Array.from(main?.querySelectorAll('a[href]') ?? []).map(
            a => a.getAttribute('href') ?? ''
        )
    );
}

/** 홈 아래쪽 접힌 줄 하나(`HomeDisclosure`)를 제목으로 찾는다. 줄 안에 든 FAQ 문항의 `details`는 제목(h2)이 없다. */
function homeRow(
    container: HTMLElement,
    heading: string
): HTMLDetailsElement | undefined {
    return Array.from(
        container.querySelectorAll<HTMLDetailsElement>('main details')
    ).find(row =>
        row.querySelector('summary > h2')?.textContent?.includes(heading)
    );
}

describe('홈 섹션 순서', () => {
    it('ko: 오늘의 시장 → 내 관심종목 → 가격대 → 인기 종목 → FAQ, 종목 레이더 카드는 없다', async () => {
        const { container } = await renderHome('ko');

        const h2s = Array.from(container.querySelectorAll('main h2')).map(
            h => h.textContent
        );
        const named = [
            '오늘의 시장',
            '내 관심종목',
            '가격대는 이렇게 정해요',
            '인기 종목',
        ].map(name => h2s.indexOf(name));
        expect(named.every(index => index >= 0)).toBe(true);
        expect(named).toEqual([...named].sort((a, b) => a - b));

        expect(h2s.some(text => text?.includes('레이더'))).toBe(false);
        expect(h2s.indexOf('인기 종목')).toBeLessThan(
            h2s.findIndex(text => text?.includes('자주 묻는 질문'))
        );
    });

    it('en: 종목 레이더 카드가 없다', async () => {
        const { container } = await renderHome('en');

        expect(
            Array.from(container.querySelectorAll('main h2')).some(h =>
                /레이더/.test(h.textContent ?? '')
            )
        ).toBe(false);
        expect(container.querySelectorAll('main h1')).toHaveLength(1);
    });
});

describe('홈 아래쪽은 접힌 줄이다', () => {
    it('가격대, 기법, 인기 종목, FAQ가 모두 닫힌 줄이고 그 위 구역은 펼쳐 있다', async () => {
        const { container } = await renderHome('ko');

        [
            '가격대는 이렇게 정해요',
            '분석 기법',
            '인기 종목',
            '자주 묻는',
        ].forEach(heading =>
            expect(homeRow(container, heading)?.open).toBe(false)
        );
        expect(homeRow(container, '오늘의 시장')).toBeUndefined();
        expect(homeRow(container, '내 관심종목')).toBeUndefined();
    });

    it('인기 종목 줄은 빈 관심종목 카드가 찾아오는 앵커(#popular)를 갖는다', async () => {
        const { container } = await renderHome('ko');

        expect(homeRow(container, '인기 종목')).toHaveAttribute(
            'id',
            HOME_POPULAR_ANCHOR_ID
        );
    });

    it('FAQ 줄을 펼치면 첫 문항(브랜드 소개)만 열려 있다', async () => {
        const { container } = await renderHome('ko');

        const items = [
            ...(homeRow(container, '자주 묻는')?.querySelectorAll('details') ??
                []),
        ];
        expect(items.length).toBeGreaterThan(1);
        expect(items.map(item => item.open)).toEqual(
            items.map((_, index) => index === 0)
        );
    });
});

describe('홈 시황', () => {
    const report = (
        market: 'us' | 'kr',
        sessionDate: string
    ): MarketArticleListItem =>
        marketArticleListItem({
            market,
            kind: 'close',
            sessionDate,
            slug: sessionDate,
            title: `${market} ${sessionDate} 마감`,
        });
    const REPORTS = {
        us: [report('us', '2026-12-11'), report('us', '2026-12-10')],
        kr: [report('kr', '2026-12-11')],
    };

    it('ko: 시장마다 가장 새 글은 오늘의 시장 첫 줄에, 나머지는 접힌 시황 줄에 한 번씩만 있다', async () => {
        vi.mocked(loadHomeMarketReports).mockResolvedValueOnce(REPORTS);
        const { container } = await renderHome('ko');

        const market = screen.getByRole('region', { name: '오늘의 시장' });
        const lead = within(market).getAllByRole('link', { name: /마감$/ });
        expect(lead.map(link => link.getAttribute('href'))).toEqual([
            '/market/daily/us/2026-12-11',
            '/market/daily/kr/2026-12-11',
        ]);
        const row = homeRow(container, '시황');
        expect(row?.textContent).toContain('us 2026-12-10 마감');
        expect(row?.textContent).not.toContain('us 2026-12-11 마감');
    });

    // 이 파일의 번역은 늘 한국어 카탈로그다 — 로케일은 어느 글을 어디에 두는지만 바꾼다.
    it('en: 제목이 한국어 원문이라 첫 줄에 올리지 않고 모두 접힌 줄에 둔다', async () => {
        vi.mocked(loadHomeMarketReports).mockResolvedValueOnce(REPORTS);
        const { container } = await renderHome('en');

        const market = screen.getByRole('region', { name: '오늘의 시장' });
        expect(
            within(market).queryByRole('link', { name: /마감$/ })
        ).toBeNull();
        expect(homeRow(container, '시황')?.textContent).toContain(
            'us 2026-12-11 마감'
        );
    });

    it('글이 없으면 시황 줄을 두지 않는다', async () => {
        const { container } = await renderHome('ko');

        expect(homeRow(container, '시황')).toBeUndefined();
    });
});

describe('홈 내부 링크는 접혀도 서버 HTML에 남는다', () => {
    it('모든 인기 종목(미국·한국·암호화폐) 링크가 탭·접기와 관계없이 있다', async () => {
        const { container } = await renderHome('ko');
        const hrefs = mainHrefs(container);

        const symbols = [
            ...TICKER_CATEGORIES.flatMap(c => c.items.map(i => i.symbol)),
            ...CRYPTO_CATEGORIES.flatMap(c => c.items.map(i => i.symbol)),
        ];
        expect(symbols.length).toBeGreaterThan(80);
        symbols.forEach(symbol => expect(hrefs).toContain(`/${symbol}`));
    });

    it('기법 카드의 가이드 링크는 닫힌 details 안에 그대로 있다', async () => {
        const { container } = await renderHome('ko');
        const skills = await loadShowcaseSkills();
        expect(skills.length).toBeGreaterThan(0);

        const closedSkillDetails = homeRow(container, '분석 기법');
        expect(closedSkillDetails).toBeDefined();
        expect(closedSkillDetails?.open).toBe(false);
        expect(closedSkillDetails?.querySelector('summary')?.textContent).toBe(
            `전체 분석 기법 ${skills.length}개 보기`
        );

        const inside = new Set(
            Array.from(
                closedSkillDetails?.querySelectorAll('a[href]') ?? []
            ).map(a => a.getAttribute('href'))
        );
        // 각 탭이 처음 보여 주는 카드(탭마다 12장)의 가이드 링크는 전부 서버 HTML에 있다.
        const expected = SKILL_TABS.flatMap(tab =>
            filterSkillsByTab(skills, tab.value).slice(0, INITIAL_VISIBLE_COUNT)
        )
            .map(skill => guidePathForSkill(skill.name))
            .filter((path): path is string => path !== null);
        expect(expected.length).toBeGreaterThan(20);
        expected.forEach(path => expect(inside).toContain(path));
        expect(inside).toContain(GUIDE_PATH);
    });

    it('가이드 분류 5곳, 방법론, 백테스팅, 신호 허브 8곳 링크가 새로 생긴다', async () => {
        const { container } = await renderHome('ko');
        const hrefs = mainHrefs(container);

        GUIDE_SEED_CATEGORIES.forEach(category =>
            expect(hrefs).toContain(guideCategoryPath(category))
        );
        expect(hrefs).toContain('/methodology');
        expect(hrefs).toContain('/backtesting');
        expect(hrefs).toContain(GUIDE_PATH);
        SIGNAL_HUBS.forEach(hub =>
            expect(hrefs).toContain(signalHubPath(hub.slug))
        );
    });

    it('FAQ 답변 속 사이트 경로 링크는 접힌 문항에도 있다', async () => {
        const { container } = await renderHome('ko');

        const faqLinks = Array.from(
            container.querySelectorAll('main details a[href]')
        ).map(a => a.getAttribute('href'));
        expect(faqLinks).toContain('/market');
    });
});

describe('홈 메일 카드 자리', () => {
    const CARD_LINE =
        '공포 탐욕 지수가 고른 구간에 들어서면 점수가 확정된 뒤 메일로 알려 드려요';
    const SYMBOL_HINT = '종목별 알림은 종목 화면의 알림 버튼으로 켤 수 있어요.';

    it('공개 전에는 아무것도 그리지 않는다', async () => {
        launched.value = false;
        const { container } = await renderHome('ko');

        expect(container.textContent).not.toContain(CARD_LINE);
        expect(
            container.querySelector('button[aria-haspopup="dialog"]')
        ).toBeNull();
    });

    it('공개 후에는 오늘의 시장 카드 바깥, 그 뒤에 미국과 한국 문구로 그린다', async () => {
        launched.value = true;
        const { container } = await renderHome('ko');

        const card = Array.from(container.querySelectorAll('p')).find(p =>
            p.textContent?.includes(CARD_LINE)
        );
        expect(card?.textContent).toBe(`미국과 한국 ${CARD_LINE}`);
        const todayMarket = defined(
            container.querySelector(
                'section[aria-labelledby="home-today-market-heading"]'
            )
        );
        const cardEl = defined(card);
        expect(todayMarket.contains(cardEl)).toBe(false);
        expect(
            todayMarket.compareDocumentPosition(cardEl) &
                Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
    });

    it('주 버튼은 하나이고, 종목별 알림은 버튼 없이 한 줄과 홈 검색 상자 링크로만 알린다', async () => {
        launched.value = true;
        const { container } = await renderHome('ko');

        const hint = defined(
            Array.from(container.querySelectorAll('p')).find(p =>
                p.textContent?.includes(SYMBOL_HINT)
            )
        );
        const card = defined(hint.parentElement);
        expect(card.querySelectorAll('button')).toHaveLength(1);
        expect(defined(hint.querySelector('a')).getAttribute('href')).toBe(
            '#search'
        );
    });
});
