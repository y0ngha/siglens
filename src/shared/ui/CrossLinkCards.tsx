import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { getDescriptor } from '@/shared/config/marketProfile/registry';
import {
    type MarketProfileId,
    type AssetClass,
    type MarketRegion,
    type TabKey,
} from '@/shared/config/marketProfile/types';
import { LINK_ACTION } from '@/shared/lib/buttonStyles';
import { CARD_LINK_CLASSES } from '@/shared/lib/cardStyles';
import { cn } from '@/shared/lib/cn';
import {
    INDEXABLE_SYMBOL_TABS,
    type SymbolSeoTab,
} from '@/shared/lib/seoSymbol';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { HEADING_SUBSECTION } from '@/shared/lib/typographyStyles';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';

/** All cross-linked page types in the symbol sub-navigation. */
const ALL_PAGES = [
    'chart',
    'news',
    'fundamental',
    'financials',
    'options',
    'fear-greed',
    'congress',
    'flows',
    'overall',
] as const;

/** Union of all page keys. */
type PageKey = (typeof ALL_PAGES)[number];

/**
 * 라벨·설명은 **키만** 여기 두고 `t()`는 컴포넌트에서 부른다.
 *
 * 한국어 문자열 테이블을 두면 종목 탭 하단의 cross-link 카드가 네 로케일 전부
 * 한국어로 나간다(`shared.symbolTab`도 같은 이유로 키만 둔다).
 * 번역자를 인자로 받는 헬퍼로 바꾸면 추출기가 이 파일을 건너뛰므로
 * (`noTranslatorParamCall` 가드 참고) 키만 내보낸다.
 *
 * `shared.crossLink`는 배열 조회라 추출기에는 동적이다 —
 * `manualKeys.preserve`에 등록돼 있어야 유지된다.
 */
function descriptionKey(
    page: PageKey,
    assetClass: AssetClass,
    region: MarketRegion
): string {
    // overall 카피만 자산군을 탄다 — 크립토엔 실적·옵션 축이 없다.
    if (page === 'overall' && assetClass === 'crypto') {
        return 'descriptionOverallCrypto';
    }
    // 한국 수급 탭은 DART 지분공시다 — 기관 매매·공매도 카피를 쓰지 않는다.
    if (page === 'flows' && region === 'kr') return 'descriptionFlowsKr';
    return `description.${page}`;
}

function titleKey(page: PageKey, region: MarketRegion): string {
    if (page === 'flows' && region === 'kr') return 'titleFlowsKr';
    return `title.${page}`;
}

/** 카드 키 → 탭 SEO 키. 차트 탭만 이름이 갈린다(`chart` ↔ `technical`). */
const SEO_TAB_OF_PAGE: Record<PageKey, SymbolSeoTab> = {
    chart: 'technical',
    news: 'news',
    fundamental: 'fundamental',
    financials: 'financials',
    options: 'options',
    'fear-greed': 'fear-greed',
    congress: 'congress',
    flows: 'flows',
    overall: 'overall',
};

const INDEXABLE_PAGES: ReadonlySet<PageKey> = new Set(
    ALL_PAGES.filter(p =>
        (INDEXABLE_SYMBOL_TABS as readonly SymbolSeoTab[]).includes(
            SEO_TAB_OF_PAGE[p]
        )
    )
);

const HREF: Record<PageKey, (symbol: string) => string> = {
    chart: symbol => `/${symbol}`,
    news: symbol => `/${symbol}/news`,
    fundamental: symbol => `/${symbol}/fundamental`,
    financials: symbol => `/${symbol}/financials`,
    options: symbol => `/${symbol}/options`,
    'fear-greed': symbol => `/${symbol}/fear-greed`,
    congress: symbol => `/${symbol}/congress`,
    flows: symbol => `/${symbol}/flows`,
    overall: symbol => `/${symbol}/overall`,
};

interface CrossLinkCardsProps {
    /** Ticker symbol (already uppercased). */
    symbol: string;
    /** The current page — rendered as a non-link "current page" marker (aria-current). */
    current: PageKey;
    /**
     * Market profile of the symbol. Used to filter ALL_PAGES to only the tabs
     * allowed for this asset class (e.g. crypto: chart/news/fear-greed/overall).
     *
     * The default is kept deliberately, not because it's safe in general, but
     * because it's *provably* safe for its only remaining implicit callers:
     * `congress/page.tsx`, `congress/CongressDegraded.tsx`, and
     * `options/OptionsPageClient.tsx` render this component only after their
     * page already 404s any symbol whose tab set doesn't include
     * `congress`/`options` (`isTabAllowedForSymbol`) — and only `us-equity`
     * carries those tabs (`US_EQUITY_DESCRIPTOR.tabs`). So `marketProfile`
     * is provably `'us-equity'` there, and the default is accurate rather than
     * assumed. `flows` now opens for kr-equity too (DART ownership filings), so
     * `flows/page.tsx` and `flows/FlowsDegraded.tsx` pass `marketProfile` explicitly.
     *
     * An audit (2026-08-18) found the opposite case: `fundamental`/`financials`
     * render for BOTH us-equity and kr-equity, so their call sites omitting
     * this prop silently fell back to `'us-equity'` and rendered live links to
     * `/options` and `/congress` for Korean symbols — pages that
     * `isTabAllowedForSymbol` then 404s (soft-404: `notFound()` inside a
     * Suspense boundary still returns HTTP 200, see
     * `e2e/specs/kr-equity-seo.spec.ts`). That fix passes `marketProfile`
     * explicitly at those two call sites; it does not remove this default,
     * to avoid an unrelated diff across the three still-provably-safe callers
     * above. If a *new* call site ever needs to render both congress/flows/options
     * copy for a non-us-equity symbol, that's exactly the moment this default
     * stops being safe — pass `marketProfile` explicitly there too.
     */
    marketProfile?: MarketProfileId;
    /**
     * true면 **색인되는 탭**(차트·뉴스·공포탐욕, `INDEXABLE_SYMBOL_TABS`)의 카드만 낸다.
     *
     * 항상-noindex 탭(overall·options·congress·flows)과 데이터가 있을 때만 색인되는 탭(fundamental·financials —
     * 종목마다 갈려 카드 단계에서 알 수 없다)으로 가는 카드는 크롤 예산만 쓴다. 상단 탭 바는 그대로 두므로(내부 nofollow는 PageRank를 모으지 않고 버린다 —
     * Google 비권장) 사용자 내비게이션은 줄지 않는다. 뉴스·공포탐욕 페이지가 쓴다.
     */
    indexableOnly?: boolean;
    /**
     * 주면 카드 그리드 대신 **이어서 볼 분석** 링크 몇 개(파란 글자 + 화살표, `LINK_ACTION`)만 낸다.
     * 순서대로 그리고, 이 종목에 없는 탭과 `current`는 뺀다. 현재 페이지 카드도 그리지 않는다.
     *
     * 결과를 다 읽은 사람에게 다음 한 걸음을 권하는 자리(종합 탭)가 쓴다. 상단 탭 바가 모든 탭을
     * 이미 링크하므로 사용자 내비게이션은 줄지 않는다. 링크와 설명 문장은 서버 HTML에 그대로 남는다.
     */
    links?: readonly PageKey[];
    /**
     * 이 종목의 탭 레일이 실제로 보이는 탭 키(`symbolTabKeys` = `tabsFor(profile, assetCategory)`). 주면 프로필
     * 탭 목록 대신 이 목록으로 카드를 거른다 — 미국 ETF는 미국 주식 프로필을 쓰지만 재무제표 탭이 없어서, 프로필만
     * 보면 레일에 없는 `/SPY/financials` 카드가 나간다. 레이어상 이 컴포넌트는 판정(`views`)을 직접 부르지 못해
     * 페이지가 계산해 넘긴다. 생략하면 예전처럼 프로필의 탭 전체다.
     */
    tabKeys?: readonly TabKey[];
}

/** {@link CrossLinkCards}의 `links` 모드 — 카드 대신 화살표 링크 목록. */
function CrossLinkNextList({
    symbol,
    pages,
    assetClass,
    region,
}: {
    symbol: string;
    pages: readonly PageKey[];
    assetClass: AssetClass;
    region: MarketRegion;
}) {
    const t = useTranslations('shared.ui');
    const tCard = useTranslations('shared.crossLink');
    const headingId = useId();
    if (pages.length === 0) return null;
    return (
        <nav className="mt-12" aria-labelledby={headingId}>
            <h2 id={headingId} className={HEADING_SUBSECTION}>
                {t('CrossLinkCards.next')}
            </h2>
            <ul className="mt-2 space-y-2">
                {pages.map(p => (
                    <li key={p}>
                        <Link
                            href={HREF[p](symbol)}
                            prefetch={false}
                            className={LINK_ACTION}
                        >
                            {tCard('viewLink', {
                                v0: tCard(titleKey(p, region)),
                            })}{' '}
                            <span aria-hidden="true">→</span>
                        </Link>
                        <p className="text-sm text-secondary-400">
                            {tCard(descriptionKey(p, assetClass, region))}
                        </p>
                    </li>
                ))}
            </ul>
        </nav>
    );
}

// 현재 페이지 카드는 self-link로 두지 않고 비활성 div + aria-current="page"로 표시한다.
// (a) self-link는 SEO 신호가 약하고 접근성에서 혼란을 주며, (b) 6장 그리드에서 한 칸이
// 빠지면 lg:grid-cols-3 레이아웃이 비대칭이 되어 UX가 어색하다.
export function CrossLinkCards({
    symbol,
    current,
    marketProfile = 'us-equity',
    indexableOnly = false,
    links,
    tabKeys,
}: CrossLinkCardsProps) {
    const t = useTranslations('shared.ui');
    const headingId = useId();
    // 전용 네임스페이스 — 카드 라벨·설명은 페이지 키로 조회한다.
    const tCard = useTranslations('shared.crossLink');
    const descriptor = getDescriptor(marketProfile);
    const allowedTabKeys = new Set(
        tabKeys === undefined
            ? descriptor.tabs
            : tabKeys.filter(key => descriptor.tabs.includes(key))
    );
    const assetClass = descriptor.assetClass;
    if (links !== undefined) {
        return (
            <CrossLinkNextList
                symbol={symbol}
                pages={links.filter(
                    p => p !== current && allowedTabKeys.has(p)
                )}
                assetClass={assetClass}
                region={descriptor.region}
            />
        );
    }
    const visiblePages = ALL_PAGES.filter(
        p => allowedTabKeys.has(p) && (!indexableOnly || INDEXABLE_PAGES.has(p))
    );

    return (
        <section
            className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
            aria-labelledby={headingId}
        >
            {/*
             * 카드 제목이 h3인데 이 구역에 h2가 없으면, 문서 개요상 h3 여덟
             * 개가 바로 앞 FAQ의 h2 밑으로 들어간다(심볼 탭 전역). 보이는 제목을
             * 새로 만들 자리는 아니므로 sr-only h2를 두고
             * `aria-labelledby`로 랜드마크 이름까지 그쪽에 맡긴다 — `aria-label`을
             * 그대로 두면 이름은 있지만 개요는 여전히 비어 있다.
             *
             * `sr-only`는 `position: absolute`라 그리드 트랙을 차지하지 않는다.
             */}
            <h2 id={headingId} className="sr-only">
                {t('CrossLinkCards.be1af0')}
            </h2>
            {visiblePages.map(p => {
                const isCurrent = p === current;
                const description = tCard(
                    descriptionKey(p, assetClass, descriptor.region)
                );
                const title = tCard(titleKey(p, descriptor.region));
                if (isCurrent) {
                    return (
                        <div
                            key={p}
                            aria-current="page"
                            className={cn(
                                SURFACE_CARD,
                                'cursor-default border-primary-500 p-6 ring-1 ring-primary-500/30'
                            )}
                        >
                            <h3 className={HEADING_SUBSECTION}>{title}</h3>
                            <p className="mt-2 text-sm text-secondary-400">
                                {description}
                            </p>
                            <p className="mt-3 text-xs font-medium text-primary-400">
                                {t('CrossLinkCards.7863c7')}
                            </p>
                        </div>
                    );
                }
                return (
                    <Link
                        key={p}
                        href={HREF[p](symbol)}
                        // SymbolTabs와 같은 형제 탭 집합을 카드로 한 번 더 노출하는
                        // 섹션이다. prefetch를 켜두면 같은 페이로드를 탭에 이어 두 번째로
                        // 예약하게 되므로 끈다.
                        prefetch={false}
                        // 보더만으로 배경과 가르지 않는다 — 다른 카드처럼 떠 있는 면
                        // (`SURFACE_CARD`)이 카드를 드러내고,
                        // 제목·설명 텍스트가 링크의 식별 수단이라 경계선이 필요 없다
                        // (DESIGN.md의 경계 예외). 현재 탭 카드와의 구분은 그쪽의
                        // 브랜드 경계·링이 맡는다.
                        className={cn(
                            CARD_LINK_CLASSES,
                            'p-6 focus-visible:ring-offset-2'
                        )}
                    >
                        <h3 className={HEADING_SUBSECTION}>{title}</h3>
                        <p className="mt-2 text-sm text-secondary-400">
                            {description}
                        </p>
                    </Link>
                );
            })}
        </section>
    );
}
