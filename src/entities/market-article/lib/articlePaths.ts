import { KST_OFFSET_HOURS, MS_PER_HOUR } from '@/shared/config/time';
import type {
    MarketArticleKindValue,
    MarketArticleMarketValue,
} from '@/shared/db/constants';
import {
    archiveMonthKey,
    archiveMonthPathTail,
    parseArchiveMonthSegments,
    type ArchiveMonth,
} from '@/shared/lib/archiveMonth';

/** 시장 글 허브(최신 글과 날짜 목록). */
export const MARKET_DAILY_PATH = '/market/daily';

/**
 * 미국 장 마감 글의 경로. `sessionDate`는 ET 세션 날짜(`YYYY-MM-DD`)이고 글의 `slug`와 같다.
 * 사이트맵·RSS·canonical·내부 링크가 모두 이 함수 하나로 주소를 만든다.
 */
export function marketDailyArticlePath(sessionDate: string): string {
    return `${MARKET_DAILY_PATH}/us/${sessionDate}`;
}

/**
 * 미국 장 시작 전 글의 경로. 같은 날짜의 마감 글(`marketDailyArticlePath`)과 `slug`가 같고 `/preopen`으로 갈린다.
 */
export function marketDailyPreopenPath(sessionDate: string): string {
    return `${marketDailyArticlePath(sessionDate)}/preopen`;
}

/**
 * 한국 장 마감 글의 경로. `sessionDate`는 KST 세션 날짜(`YYYY-MM-DD`)이고 글의 `slug`와 같다.
 */
export function marketDailyKrArticlePath(sessionDate: string): string {
    return `${MARKET_DAILY_PATH}/kr/${sessionDate}`;
}

/** 한국 장 시작 전 글의 경로. 같은 날짜의 마감 글과 `slug`가 같고 `/preopen`으로 갈린다. */
export function marketDailyKrPreopenPath(sessionDate: string): string {
    return `${marketDailyKrArticlePath(sessionDate)}/preopen`;
}

/**
 * 시장별 허브(`/market/daily/us`, `/market/daily/kr`)의 경로. 그 시장의 장 마감·장 시작 전 글을 한곳에 모은다. 사이트맵·
 * llms.txt·canonical·내부 링크가 이 함수 하나로 주소를 만든다.
 */
export function marketDailyMarketHubPath(
    market: MarketArticleMarketValue
): string {
    return `${MARKET_DAILY_PATH}/${market}`;
}

/** 월별 보관함의 경로(`/market/daily/us/2026/12`). 달은 두 자리로 맞춘다. */
export function marketDailyMonthPath(
    market: MarketArticleMarketValue,
    archive: ArchiveMonth
): string {
    return `${marketDailyMarketHubPath(market)}/${archiveMonthPathTail(archive)}`;
}

/**
 * 경로의 연·월 조각이 읽어 볼 만한 달인지 본다: 연은 네 자리, 월은 두 자리 `01`~`12`이고, 미래의 달이 아니며, 글이 있을 수 있는
 * 가장 이른 달(`MARKET_ARTICLE_EARLIEST_DATE`의 달)보다 이르지 않다. `parseArticleDateParam`과 같은 이유로 추측한 주소가 DB 읽기로
 * 번지지 않게 하는 입구다("2026/1"처럼 한 자리 달은 정식 주소가 아니라 없는 주소로 본다).
 */
export function parseArchiveMonthParams(
    year: string,
    month: string,
    now: Date,
    market: MarketArticleMarketValue = 'us'
): ArchiveMonth | null {
    const archive = parseArchiveMonthSegments(year, month);
    if (archive === null) return null;
    const key = archiveMonthKey(archive);
    if (key < MARKET_ARTICLE_EARLIEST_DATE.slice(0, 7)) return null;
    if (key > todayOf(now, market).slice(0, 7)) return null;
    return archive;
}

/**
 * 글에 맞는 경로. 허브·사이트맵·RSS·JSON-LD가 한 함수로 주소를 만든다. `market`이 없으면 미국이다(옛 호출부).
 */
export function marketDailyPathOf(article: {
    kind: MarketArticleKindValue;
    slug: string;
    market?: MarketArticleMarketValue;
}): string {
    if (article.market === 'kr')
        return article.kind === 'preopen'
            ? marketDailyKrPreopenPath(article.slug)
            : marketDailyKrArticlePath(article.slug);
    return article.kind === 'preopen'
        ? marketDailyPreopenPath(article.slug)
        : marketDailyArticlePath(article.slug);
}

/** 글이 있을 수 있는 가장 이른 세션 날짜. 이보다 앞선 주소는 DB를 읽지 않고 없는 글로 본다. */
export const MARKET_ARTICLE_EARLIEST_DATE = '2026-12-01';

/**
 * "오늘" 날짜. 한국 글의 세션 날짜는 KST라 UTC 날짜로 재면 한국 오전(UTC 전날 15~24시)에 오늘 글이 미래로 보인다 — 장 시작 전
 * 글(08:00 KST)이 바로 이 시각에 나온다.
 */
function todayOf(now: Date, market: MarketArticleMarketValue): string {
    const shifted =
        market === 'kr'
            ? new Date(now.getTime() + KST_OFFSET_HOURS * MS_PER_HOUR)
            : now;
    return shifted.toISOString().slice(0, 10);
}

const ARTICLE_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * 경로의 날짜 조각이 읽어 볼 만한 세션 날짜인지 본다: 실제 달력 날짜인 `YYYY-MM-DD`이고, 미래가 아니며,
 * `MARKET_ARTICLE_EARLIEST_DATE`보다 이르지 않다. 추측한 주소가 DB 읽기로 번지지 않게 하는 입구다.
 * 미래 판정은 미국 글이 UTC 날짜 기준이라 ET와 하루 어긋날 수 있지만, 그만큼은 DB가 `missing`으로 답한다. 한국 글은 KST 날짜 기준이다.
 */
export function parseArticleDateParam(
    value: string,
    now: Date,
    market: MarketArticleMarketValue = 'us'
): string | null {
    const match = ARTICLE_DATE_PATTERN.exec(value);
    if (!match) return null;
    const [year, month, day] = [match[1], match[2], match[3]].map(Number);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    if (
        parsed.getUTCFullYear() !== year ||
        parsed.getUTCMonth() !== month - 1 ||
        parsed.getUTCDate() !== day
    )
        return null;
    if (value < MARKET_ARTICLE_EARLIEST_DATE) return null;
    if (value > todayOf(now, market)) return null;
    return value;
}
