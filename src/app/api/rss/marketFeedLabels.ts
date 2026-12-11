import type { MarketArticleListItem } from '@/entities/market-article/model';
import type { MarketIssueMarket } from '@/shared/config/marketIssues';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { brandName } from '@/shared/lib/brandName';

/**
 * 시장 전용 RSS 피드(`/rss/market.xml`)의 분류 이름과 글쓴이. 한국어 전용 피드라 문구를 여기 둔다(API 라우트는 i18n 추출 밖이다,
 * `sources.ts`와 같다). 리더가 피드 안에서 시장·종류로 묶는 이름이라 화면의 이름과 같게 쓴다.
 */
export const MARKET_FEED_CATEGORY = {
    us: '미국 증시',
    kr: '한국 증시',
    preopen: '개장 전',
    close: '마감',
    issue: '주요 이슈',
    glossary: '시장 용어',
} as const;

/** 글쓴이. 사람이 쓴 글이 아니라 사이트라 브랜드 이름(한국어 표기)이다. */
export const MARKET_FEED_CREATOR = brandName(DEFAULT_LOCALE);

export interface MarketFeedMeta {
    readonly categories: readonly string[];
    readonly creator: string;
}

/** 시장 글의 분류: 시장(미국·한국 증시)과 종류(개장 전·마감). */
export function marketFeedArticleMeta(
    article: Pick<MarketArticleListItem, 'market' | 'kind'>
): MarketFeedMeta {
    return {
        categories: [
            article.market === 'kr'
                ? MARKET_FEED_CATEGORY.kr
                : MARKET_FEED_CATEGORY.us,
            article.kind === 'preopen'
                ? MARKET_FEED_CATEGORY.preopen
                : MARKET_FEED_CATEGORY.close,
        ],
        creator: MARKET_FEED_CREATOR,
    };
}

/**
 * 시장 이슈의 분류: 시장(미국·한국 증시)과 종류(주요 이슈). 시장 글과 같은 순서(시장, 종류)라 리더가 전체 피드 안에서 시장으로 묶을 수
 * 있다.
 */
export function marketFeedIssueMeta(market: MarketIssueMarket): MarketFeedMeta {
    return {
        categories: [
            market === 'kr' ? MARKET_FEED_CATEGORY.kr : MARKET_FEED_CATEGORY.us,
            MARKET_FEED_CATEGORY.issue,
        ],
        creator: MARKET_FEED_CREATOR,
    };
}

/** 시장 피드 하나의 제목과 설명. 제목 앞에는 브랜드 표기가 붙는다(`MARKET_FEED_BRAND`). */
export interface MarketFeedCopy {
    readonly title: string;
    readonly description: string;
}

/**
 * 시장 피드 세 개(전체, 미국, 한국)의 제목과 설명. 한 곳에 모아 피드끼리 어휘가 어긋나지 않게 한다(`/rss.xml`의 채널 문구는 그
 * 라우트에 있다). 설명은 메타 설명처럼 합니다체이고, 시장 피드가 싣는 갈래(시황, 그 시장의 이슈)를 그대로 적는다. 전체 피드만
 * 시장 용어 해설을 싣는다.
 */
export const MARKET_FEED_COPY = {
    all: {
        title: '증시 시황과 주요 이슈',
        description:
            '미국과 한국 증시의 개장 전과 마감 시황, 시장을 움직인 주요 이슈, 시장 용어 해설을 모았습니다.',
    },
    us: {
        title: '미국 증시 시황과 이슈',
        description:
            '미국 증시의 개장 전과 마감 시황, 미국 시장을 움직인 주요 이슈를 모았습니다.',
    },
    kr: {
        title: '한국 증시 시황과 이슈',
        description:
            '코스피와 코스닥의 개장 전과 마감 시황, 한국 시장을 움직인 주요 이슈를 모았습니다.',
    },
} as const satisfies Record<'all' | MarketIssueMarket, MarketFeedCopy>;
