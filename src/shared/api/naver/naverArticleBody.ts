import 'server-only';
import { fetchExternalText } from '@/shared/api/externalFetch';
import { describeExternalFailure } from '@/shared/api/externalResult';
import { stripNaverMarkup } from '@/shared/api/naver/naverSearch';
import { OFFLINE_BUILD_SERVICE } from '@/shared/api/offlineBuild';

/**
 * 네이버 뉴스 기사 페이지(`n.news.naver.com`)의 본문.
 *
 * 네이버 검색 API는 본문 대신 앞 ~120자 조각(`description`)만 준다. 그 조각만 요약하면 뒷부분을 모델이 지어 넣어,
 * 기사 본문과 반대인 요약이 시황 글의 근거로 들어갔다(본문은 "기관 순매수가 지수를 끌어올렸다", 요약은 "기관 대규모 매도").
 * 그래서 분석할 기사만 네이버 기사 페이지에서 본문을 읽어 요약 모델에 넘긴다. 본문은 요약에만 쓰고 저장하거나 화면에
 * 싣지 않는다(호출부 `ingestMarketNewsCategory` 참조).
 */

/** 본문 영역. 네이버 기사 페이지는 본문을 `<article id="dic_area">` 하나에 담고 그 안에 `<article>`을 겹치지 않는다. */
const BODY_RE = /<article\b[^>]*\bid="dic_area"[^>]*>([\s\S]*?)<\/article>/i;
/** 본문 안에서 글이 아닌 부분: 스크립트, 스타일, 사진 설명. */
const NON_TEXT_RE =
    /<(script|style)\b[\s\S]*?<\/\1>|<em\b[^>]*class="[^"]*img_desc[^"]*"[^>]*>[\s\S]*?<\/em>/gi;
const LINE_BREAK_RE = /<br\s*\/?>|<\/(?:p|div)>/gi;
/** 요약 모델에 넘기는 본문 상한(글자). 더 긴 기사는 앞부분만 넘기고 잘렸다고 알린다(`truncated`). */
export const NAVER_ARTICLE_BODY_MAX_CHARS = 4000;

export interface NaverArticleBody {
    readonly text: string;
    /** 상한에서 잘랐으면 `true`. 요약 모델에 "뒷부분이 없다"고 알리는 core `bodyTruncated`로 쓴다. */
    readonly truncated: boolean;
}

/** 기사 페이지 HTML에서 본문 글만 줄 단위로 뽑는다. 본문 영역이 없거나 비었으면 `null`. */
export function parseNaverArticleBody(html: string): NaverArticleBody | null {
    const match = BODY_RE.exec(html);
    if (match === null) return null;
    const lines = match[1]
        .replace(NON_TEXT_RE, '')
        .replace(LINE_BREAK_RE, '\n')
        .split('\n')
        .map(line => stripNaverMarkup(line).replace(/\s+/g, ' ').trim())
        .filter(line => line !== '');
    const text = lines.join('\n');
    if (text === '') return null;
    return text.length > NAVER_ARTICLE_BODY_MAX_CHARS
        ? { text: text.slice(0, NAVER_ARTICLE_BODY_MAX_CHARS), truncated: true }
        : { text, truncated: false };
}

/**
 * 네이버 기사 페이지에서 본문을 읽는다. 던지지 않는다 — 못 읽으면 `null`이고 호출부는 검색 조각으로 요약한다.
 *
 * @param url - `isNaverArticleUrl`을 통과한 주소.
 */
export async function fetchNaverArticleBody(
    url: string
): Promise<NaverArticleBody | null> {
    const page = await fetchExternalText({
        service: OFFLINE_BUILD_SERVICE.NAVER_NEWS,
        url,
        accept: 'text/html',
    });
    if (!page.ok) {
        console.warn(
            '[naver-article] body unavailable:',
            describeExternalFailure(page)
        );
        return null;
    }
    const body = parseNaverArticleBody(page.data);
    if (body === null) console.warn('[naver-article] body not found in page');
    return body;
}
