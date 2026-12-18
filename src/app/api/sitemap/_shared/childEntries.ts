import 'server-only';
import {
    buildMarketHubSitemapEntries,
    buildMarketMonthSitemapEntries,
} from '@/app/api/sitemap/_shared/buildMarketArchiveSitemapEntries';
import { buildMarketArticleSitemapEntries } from '@/app/api/sitemap/_shared/buildMarketArticleSitemapEntries';
import { buildMarketExpectationsEntries } from '@/app/api/sitemap/_shared/buildMarketExpectationsSitemapEntries';
import { buildMarketIssueIndexSitemapEntries } from '@/app/api/sitemap/_shared/buildMarketIssueIndexSitemapEntries';
import { buildMarketIssueSitemapEntries } from '@/app/api/sitemap/_shared/buildMarketIssueSitemapEntries';
import backtestData from '@/entities/backtest-case/data/data.json';
import { validateBacktestRunData } from '@/entities/backtest-case/lib/validate';
import { readFinancialsIndexableMap } from '@/entities/financials-statements/server/indexableStamp';
import { readFundamentalIndexableMap } from '@/entities/fundamental-facts/server/indexableStamp';
import { loadGuideCatalog } from '@/entities/guide/api';
import {
    loadIndexableArticleEntriesStatic,
    loadIndexableKrArticleEntriesStatic,
    loadIndexableKrPreopenEntriesStatic,
    loadIndexablePreopenEntriesStatic,
    loadMonthCountsStatic,
} from '@/entities/market-article/api/marketArticleStaticCache';
import { marketArticleSitemapSinceDate } from '@/entities/market-article/lib/isArticleIndexable';
import { loadMarketExpectationsStatic } from '@/entities/market-expectations/api/loadMarketExpectations';
import {
    loadIssueSitemapItemsStatic,
    loadAllPublicIssueListStatic,
} from '@/entities/market-issue/api/marketIssueStaticCache';
import { issueSitemapSinceDate } from '@/entities/market-issue/lib/issueVisibility';
import { loadSignalHubCounts } from '@/entities/signal-history/api';
import { signalHubWindowStart } from '@/entities/signal-history/lib/signalHubRows';
import { SIGNAL_HUBS } from '@/entities/signal-history/lib/signalHubs';
import { backtestingDataDate } from '@/entities/sitemap-entry/lib/backtestingDataDate';
import { buildCryptoPopularEntries } from '@/entities/sitemap-entry/lib/buildCryptoPopularEntries';
import { buildPopularEntries } from '@/entities/sitemap-entry/lib/buildPopularEntries';
import { buildSignalHubSitemapEntries } from '@/entities/sitemap-entry/lib/buildSignalHubSitemapEntries';
import { buildStaticEntries } from '@/entities/sitemap-entry/lib/buildStaticEntries';
import { maxLastModified } from '@/entities/sitemap-entry/lib/maxLastModified';
import { splitGuideSitemapEntries } from '@/entities/sitemap-entry/lib/splitGuideSitemapEntries';
import type { SitemapEntry } from '@/entities/sitemap-entry/model';
import {
    loadPopularSitemapInputs,
    loadStaticSitemapInputs,
} from '@/entities/sitemap-entry/server';
import { POPULAR_TICKERS } from '@/shared/config/popular-tickers';
import {
    MARKET_ARTICLE_MARKET_VALUES,
    type MarketArticleMarketValue,
} from '@/shared/db/constants';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';

/**
 * 사이트맵에 싣는 시장 글(미국·한국의 장 마감·장 시작 전, `published`이고 `indexable`, 최근 `MARKET_ARTICLE_SITEMAP_DAYS`일).
 *
 * **못 읽어도 던지지 않고 `[]`다.** 여기서 던지면 정적 사이트맵과 RSS(`loadDeclaredUrls`)가 통째로 503이 된다 —
 * 글 목록 한 칸이 빠지는 쪽이 훨씬 낫다. 로더가 DB 오류를 이미 `degraded`로 삼키고 로그를 남기므로 여기서는
 * 예상 밖의 예외(캐시 계층)만 한 번 더 막는다.
 */
async function loadMarketArticleIndexEntries(now: Date) {
    try {
        const sinceDate = marketArticleSitemapSinceDate(now);
        const [close, preopen, krClose, krPreopen] = await Promise.all([
            loadIndexableArticleEntriesStatic(sinceDate),
            loadIndexablePreopenEntriesStatic(sinceDate),
            loadIndexableKrArticleEntriesStatic(sinceDate),
            loadIndexableKrPreopenEntriesStatic(sinceDate),
        ]);
        return [
            ...(close.status === 'found' ? close.value : []),
            ...(preopen.status === 'found' ? preopen.value : []),
            ...(krClose.status === 'found' ? krClose.value : []),
            ...(krPreopen.status === 'found' ? krPreopen.value : []),
        ];
    } catch (error) {
        console.error(
            '[sitemap] market articles failed:',
            redactDbErrorForLog(error)
        );
        return [];
    }
}

/**
 * 사이트맵에 싣는 주요 이슈(색인 대상, 마지막 기사가 최근 `ISSUE_SITEMAP_DAYS`일 안). 시장 글과 같은 이유로 못 읽어도
 * 던지지 않고 `[]`다 — 이슈 목록 한 칸이 빠지는 쪽이 정적 사이트맵 전체가 503이 되는 것보다 낫다.
 */
async function loadMarketIssueEntries(now: Date) {
    try {
        const sinceDate = issueSitemapSinceDate(now);
        // 두 시장을 각각 명시해 읽는다(한국 이슈는 `MARKET_ISSUES_KR_ENABLED`가 켜진 뒤에만 행이 생긴다). 한 시장을 못 읽어도
        // 다른 시장의 항목은 싣는다.
        const loads = await Promise.all([
            loadIssueSitemapItemsStatic('us', sinceDate),
            loadIssueSitemapItemsStatic('kr', sinceDate),
        ]);
        return buildMarketIssueSitemapEntries(
            loads
                .flatMap(load => (load.status === 'found' ? load.value : []))
                .toSorted(
                    (left, right) =>
                        Date.parse(right.modifiedAt) -
                        Date.parse(left.modifiedAt)
                )
        );
    } catch (error) {
        console.error(
            '[sitemap] market issues failed:',
            redactDbErrorForLog(error)
        );
        return [];
    }
}

/**
 * 시장 기대 페이지의 lastmod. 페이지가 색인 대상(`indexable`)일 때만 날짜를 돌려준다 — 페이지의 robots와 같은 판정이다.
 * 못 읽으면 던지지 않고 `undefined`(= 싣지 않음)다: 여기서 던지면 정적 sitemap 전체가 503이 된다.
 */
async function loadMarketExpectationsLastModified(): Promise<Date | undefined> {
    try {
        const load = await loadMarketExpectationsStatic();
        if (
            load.status !== 'found' ||
            !load.value.indexable ||
            load.value.asOf === null
        ) {
            return undefined;
        }
        const asOf = new Date(load.value.asOf);
        return Number.isNaN(asOf.getTime()) ? undefined : asOf;
    } catch (error) {
        console.error(
            '[sitemap] market expectations failed:',
            redactDbErrorForLog(error)
        );
        return undefined;
    }
}

/**
 * 시장 글 월별 보관함의 줄(미국·한국). 색인 대상 글이 있는 달만 싣는다. 못 읽어도 던지지 않고 `[]`다 — 시장 글과 같은 이유다
 * (보관함 줄이 빠지는 쪽이 sitemap 전체가 503이 되는 것보다 낫다).
 */
async function loadMarketMonthEntries() {
    try {
        const loads = await Promise.all(
            MARKET_ARTICLE_MARKET_VALUES.map(
                async (market: MarketArticleMarketValue) => ({
                    market,
                    load: await loadMonthCountsStatic(market),
                })
            )
        );
        return loads.flatMap(({ market, load }) =>
            load.status === 'found'
                ? buildMarketMonthSitemapEntries(market, load.value)
                : []
        );
    } catch (error) {
        console.error(
            '[sitemap] market month archives failed:',
            redactDbErrorForLog(error)
        );
        return [];
    }
}

/**
 * 주요 이슈 인덱스(`/market/issues`)와 월별 보관함의 줄. 페이지가 읽는 것과 같은 공개 이슈 목록(두 시장)으로 만든다. 못 읽어도 던지지
 * 않고 `[]`다.
 */
async function loadMarketIssueIndexEntries(now: Date) {
    try {
        const load = await loadAllPublicIssueListStatic();
        return load.status === 'found'
            ? buildMarketIssueIndexSitemapEntries(load.value, now)
            : [];
    } catch (error) {
        console.error(
            '[sitemap] market issue index failed:',
            redactDbErrorForLog(error)
        );
        return [];
    }
}

/**
 * `/api/sitemap/static`의 엔트리 — 정적 페이지, 차트 가이드, 신호 허브. **시장 콘텐츠(시장 글·이슈·시장 기대·시장 용어 해설)는
 * 싣지 않는다**: 발행·갱신 때마다 움직이는 값이라 정적 sitemap의 날짜가 자주 바뀌고, 시장 콘텐츠 sitemap
 * (`loadMarketChildEntries`)이 따로 맡는다.
 *
 * 자식 라우트는 이 결과를 XML로 내보내고, 인덱스(`/api/sitemap`)는 같은 결과의 최댓값을 자식의 `lastmod`로 광고한다. 두 쪽이
 * 입력을 각자 조립하면(예: 인덱스만 산문 게이트나 백테스팅 데이터일을 빠뜨리면) 인덱스가 자식 파일에 존재하지 않는 엔트리의
 * 시각을 광고하게 된다 — 그래서 입력 로딩과 빌드를 한 함수로 묶는다. 입력 로더는 `unstable_cache`라 인덱스·자식이 같은 캐시
 * 항목을 공유한다.
 */
export async function loadStaticFileEntries(
    now: Date
): Promise<SitemapEntry[]> {
    const [inputs, guideCatalog, signalHubCounts] = await Promise.all([
        loadStaticSitemapInputs(),
        loadGuideCatalog(DEFAULT_LOCALE),
        loadSignalHubCounts(
            SIGNAL_HUBS.map(hub => hub.signalType),
            signalHubWindowStart(now)
        ),
    ]);
    const staticEntries = buildStaticEntries(now, {
        ...inputs,
        // 화면이 쓰는 것과 같은 데이터 — `/backtesting` 본문은 이 정적 데이터가
        // 전부라 데이터 기간의 끝이 곧 콘텐츠 기준일이다.
        backtestingDataDate: backtestingDataDate(
            validateBacktestRunData(backtestData)
        ),
    });
    // 차트 가이드는 항목이 DB에서 와서 `buildStaticEntries`(순수·상수)에 못 담는다.
    // 카탈로그가 없으면(오프라인 빌드·시드 전) 가이드 페이지가 noindex로 degrade하므로 싣지 않는다.
    return [
        ...staticEntries,
        ...splitGuideSitemapEntries(guideCatalog?.entries ?? [], now)
            .staticEntries,
        ...buildSignalHubSitemapEntries(signalHubCounts),
    ];
}

/** 시장 콘텐츠 sitemap의 엔트리와 인덱스가 광고할 lastmod. */
export interface MarketChildSitemap {
    readonly entries: SitemapEntry[];
    /**
     * 인덱스가 광고하는 시각: **발행·갱신으로 바뀌는 콘텐츠**의 가장 늦은 시각이다. 시장 기대(`/market/expectations`)는 한 시간마다
     * 새로 받는 값이라 이 계산에서 뺀다 — 넣으면 이 sitemap의 날짜가 시간마다 움직여 정적 sitemap에서 덜어 낸 의미가 없다.
     * 콘텐츠 엔트리가 하나도 없고 기대만 있으면 기대의 시각이다. 엔트리가 하나도 없으면 `null`이라 인덱스가 이 자식을 싣지 않는다.
     */
    readonly lastModified: Date | null;
}

/**
 * `/api/sitemap/market`의 엔트리 — 시장 글(허브, 시장별 허브, 월별 보관함, 글), 주요 이슈(인덱스, 월별 보관함, 이슈), 시장 기대,
 * 시장 용어 해설. 입력 로더는 정적 sitemap과 같이 `unstable_cache`라 인덱스와 자식 라우트가 같은 캐시 항목을 읽고, 엔트리는
 * 이 한 함수로 만든다(인덱스 lastmod가 자식 파일의 최댓값과 어긋나지 않게).
 */
export async function loadMarketChildEntries(
    now: Date
): Promise<MarketChildSitemap> {
    const [
        guideCatalog,
        marketArticles,
        monthEntries,
        expectationsLastModified,
        marketIssueEntries,
        issueIndexEntries,
    ] = await Promise.all([
        loadGuideCatalog(DEFAULT_LOCALE),
        loadMarketArticleIndexEntries(now),
        loadMarketMonthEntries(),
        loadMarketExpectationsLastModified(),
        loadMarketIssueEntries(now),
        loadMarketIssueIndexEntries(now),
    ]);
    const contentEntries = [
        // `/market/daily`는 미국 허브(`/market/daily/us`)의 별칭이라 canonical만 싣는다(시장 허브 줄).
        ...buildMarketHubSitemapEntries(marketArticles),
        ...monthEntries,
        ...buildMarketArticleSitemapEntries(marketArticles),
        ...issueIndexEntries,
        ...marketIssueEntries,
        // 시장 용어 해설(`/guide/macro`): 카탈로그를 못 읽으면(오프라인 빌드·시드 전) 싣지 않는다. 차트 가이드는 정적 sitemap 몫이다.
        ...splitGuideSitemapEntries(guideCatalog?.entries ?? [], now)
            .macroEntries,
    ];
    // 시장 기대는 페이지가 색인 대상(금리 구역이 26시간 이내이고 구역 3개 이상)일 때만 싣는다.
    const expectationsEntries = buildMarketExpectationsEntries(
        expectationsLastModified
    );
    const entries = [...contentEntries, ...expectationsEntries];
    if (entries.length === 0) return { entries, lastModified: null };
    return {
        entries,
        lastModified: maxLastModified(
            contentEntries.length > 0 ? contentEntries : expectationsEntries,
            now
        ),
    };
}

/**
 * 정적·시장 sitemap이 선언한 **모든** 주소(종목 sitemap 제외). RSS의 "sitemap에 있는 주소만 싣는다" 판정과 IndexNow의
 * 허브 대조·정적 페이지 lastmod 감시가 읽는다 — 파일을 둘로 나눠도 이 소비자들은 같은 집합을 본다.
 */
export async function loadStaticChildEntries(
    now: Date
): Promise<SitemapEntry[]> {
    const [staticEntries, market] = await Promise.all([
        loadStaticFileEntries(now),
        loadMarketChildEntries(now),
    ]);
    return [...staticEntries, ...market.entries];
}

/** `/api/sitemap/popular`의 엔트리 — 인기 종목 sitemap 입력으로 만든다. */
export async function loadPopularChildEntries(
    now: Date
): Promise<SitemapEntry[]> {
    // 펀더멘털·재무제표 판정 스탬프는 Redis MGET 한 번씩이라 1시간 캐시 블롭에 넣지 않고 매번 읽는다.
    const [inputs, fundamentalIndexable, financialsIndexable] =
        await Promise.all([
            loadPopularSitemapInputs(),
            readFundamentalIndexableMap(POPULAR_TICKERS),
            readFinancialsIndexableMap(POPULAR_TICKERS),
        ]);
    return buildPopularEntries(now, {
        ...inputs,
        fundamentalIndexable,
        financialsIndexable,
    });
}

/** `/api/sitemap/crypto`의 엔트리 — 인기 코인 sitemap 입력으로 만든다. */
export async function loadCryptoChildEntries(
    now: Date
): Promise<SitemapEntry[]> {
    return buildCryptoPopularEntries(now, await loadPopularSitemapInputs());
}
