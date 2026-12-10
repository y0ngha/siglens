import type { MarketArticleKindValue } from '@/shared/db/constants';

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

/** 글 종류에 맞는 경로. 허브·사이트맵·RSS·JSON-LD가 한 함수로 주소를 만든다. */
export function marketDailyPathOf(article: {
    kind: MarketArticleKindValue;
    slug: string;
}): string {
    return article.kind === 'preopen'
        ? marketDailyPreopenPath(article.slug)
        : marketDailyArticlePath(article.slug);
}

/** 글이 있을 수 있는 가장 이른 세션 날짜. 이보다 앞선 주소는 DB를 읽지 않고 없는 글로 본다. */
export const MARKET_ARTICLE_EARLIEST_DATE = '2026-12-01';

const ARTICLE_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * 경로의 날짜 조각이 읽어 볼 만한 세션 날짜인지 본다: 실제 달력 날짜인 `YYYY-MM-DD`이고, 미래가 아니며,
 * `MARKET_ARTICLE_EARLIEST_DATE`보다 이르지 않다. 추측한 주소가 DB 읽기로 번지지 않게 하는 입구다.
 * 미래 판정은 UTC 날짜 기준이라 ET와 하루 어긋날 수 있지만, 그만큼은 DB가 `missing`으로 답한다.
 */
export function parseArticleDateParam(value: string, now: Date): string | null {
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
    if (value > now.toISOString().slice(0, 10)) return null;
    return value;
}
