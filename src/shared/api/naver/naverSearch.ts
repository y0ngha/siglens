import { sleep } from '@/shared/lib/sleep';

/**
 * NAVER API HUB 뉴스·웹문서 검색의 저수준 클라이언트 — 엔드포인트·인증·HTML 정리·날짜 파싱.
 *
 * 세 소비자가 있다.
 * - `entities/news-article/server/naverNewsClient.ts` — 종목 단위(`005930.KS` → "삼성전자")
 * - `entities/market-news/api/naverMarketNewsClient.ts` — 시장 단위("코스피")
 * - `features/agent-tools/server/tools/webSearch.ts` — 에이전트 `web_search`(한국어 질의에서 Brave와 혼합)
 *
 * 소비자마다 엔드포인트·헤더·마크업 정리를 따로 갖고 있으면, 네이버가 또 한 번 이관할 때
 * (아래 2026-07 사례) 한쪽만 고쳐지고 다른 쪽은 401을 조용히 삼킨다.
 *
 * 구 개발자센터(`openapi.naver.com/v1/search/news.json`)는 2026-07-31부로 **신규 신청이
 * 마감**됐고 검색 API가 네이버 클라우드의 API HUB로 이관됐다(레거시 인증 지원은
 * 2027-06-30 종료). 도메인·경로·헤더가 모두 바뀌어 도메인만 갈아끼우는 것으로는 안 된다.
 *
 * **실측(2026-08-17)**: 새로 발급한 키로 구 엔드포인트를 호출하면
 * `401 NID AUTH Result Invalid`, HUB 엔드포인트는 `200 OK`(총 4,427,608건).
 */
const NAVER_NEWS_ENDPOINT =
    'https://naverapihub.apigw.ntruss.com/search/v1/news';
/** 웹문서 검색(NCP API HUB). 에이전트 `web_search` 전용 애플리케이션 키로 호출한다. */
const NAVER_WEB_ENDPOINT =
    'https://naverapihub.apigw.ntruss.com/search/v1/webkr';

/**
 * 한 번의 호출이 받는 최대 건수(`display`).
 *
 * 네이버가 2027-01-25 16:00(KST)부터 적용하는 제한이다: `display` 최대 20, `start` 최대 181, 최신순 정렬(`sort=date`)
 * 종료, 애플리케이션당 하루 5,000건·초당 20건. 그때부터 넘기면 오류가 돌아온다. 그래서 더 많이 필요하면 나눠 받고,
 * 정확도순만 쓴다.
 */
const NAVER_PAGE_SIZE = 20;

/** 검색 한 번으로 닿을 수 있는 결과 수(`start` 최대 181 + 한 페이지 20건). */
const NAVER_MAX_RESULTS = 200;

/**
 * 같은 애플리케이션 키의 호출을 시작하는 간격(초당 10건). 뉴스 수집 키(`NAVER_CLIENT_*`)의 한도는 siglens-radar와 나눠
 * 쓰므로 초당 20건의 절반만 쓴다. 간격이 없으면 프리웜이 한국 종목 여섯 개를 함께 돌릴 때 30건이 1초 안에 몰린다.
 * 서버 프로세스마다 따로 센다 — 배포 중처럼 인스턴스가 둘이면 합쳐서 초당 20건까지 나갈 수 있다.
 */
const NAVER_CALL_GAP_MS = 100;

/**
 * 검색 1회(나눠 받는 호출 전부)의 타임아웃. 레포 공통 규약(`shared/api/fmp/httpClient` 10초,
 * `shared/api/yahoo/createYahooClient` 8초)을 따른다 — bare `fetch`는 undici 기본
 * 300초라, 소켓 하나가 멈추면 prewarm 유닛 예산(120초)을 통째로 넘긴다.
 */
const NAVER_FETCH_TIMEOUT_MS = 8_000;

/** 네이버 검색 결과의 단일 기사(원본 형태). */
export interface NaverNewsItem {
    title?: string;
    originallink?: string;
    link?: string;
    description?: string;
    pubDate?: string;
}

/** 웹문서 검색 결과의 단일 문서(원본 형태). 날짜 필드가 없다. */
export interface NaverWebItem {
    title?: string;
    link?: string;
    description?: string;
}

interface NaverFailure {
    readonly ok: false;
    readonly kind: 'fetch_failed' | 'non_ok' | 'malformed';
    readonly status?: number;
}

type NaverPageOutcome<T> = { ok: true; items: T[] } | NaverFailure;

/** `cutShortBy`는 뒤쪽 페이지의 실패다. 앞에서 받은 `items`는 그대로 쓸 수 있다. */
type NaverSearchOutcome<T> =
    | { ok: true; items: T[]; cutShortBy?: NaverFailure }
    | NaverFailure;

/** 애플리케이션 키마다 다음 호출을 시작해도 되는 시각(`performance.now()` 기준). */
const nextCallAt = new Map<string, number>();

/** 같은 키의 호출을 한 줄로 세워 {@link NAVER_CALL_GAP_MS} 간격으로 내보낸다. */
async function waitTurn(applicationId: string): Promise<void> {
    const now = performance.now();
    const turn = Math.max(now, nextCallAt.get(applicationId) ?? now);
    nextCallAt.set(applicationId, turn + NAVER_CALL_GAP_MS);
    if (turn > now) await sleep(turn - now);
}

/** 두 엔드포인트가 공유하는 호출 1건 — 순서 대기·인증·JSON 파싱. */
async function requestNaverPage<T>(
    endpoint: string,
    params: Record<string, string>,
    creds: NaverCredentials,
    signal: AbortSignal
): Promise<NaverPageOutcome<T>> {
    const url = `${endpoint}?${new URLSearchParams(params)}`;
    await waitTurn(creds.id);
    let response: Response;
    try {
        response = await fetch(url, {
            headers: {
                // API HUB는 NCP API Gateway 규약을 쓴다 — 구 개발자센터의
                // `X-Naver-Client-*` 헤더로는 401이 떨어진다(모듈 주석 참조).
                'X-NCP-APIGW-API-KEY-ID': creds.id,
                'X-NCP-APIGW-API-KEY': creds.secret,
            },
            // 신선도가 핵심이라 상위 계층(news 테이블 + ISR 태그)이 캐싱을 맡는다.
            cache: 'no-store',
            signal,
        });
    } catch {
        return { ok: false, kind: 'fetch_failed' };
    }
    if (!response.ok)
        return { ok: false, kind: 'non_ok', status: response.status };
    // A 200 does not guarantee a JSON body (gateway interstitial, outage page).
    try {
        const body = (await response.json()) as { items?: T[] };
        return { ok: true, items: body.items ?? [] };
    } catch {
        return { ok: false, kind: 'malformed' };
    }
}

/**
 * `count`건을 {@link NAVER_PAGE_SIZE}건씩 차례로 받는다. 로그는 호출부가 맡는다.
 *
 * 결과가 모자란 검색은 덜 찬 페이지에서 멈춰 하루 한도를 아낀다. 첫 페이지가 실패하면 실패로, 뒤쪽 페이지가
 * 실패하면 앞에서 받은 것과 그 실패를 함께 돌려준다. 받는 사이에 순위가 밀리면 같은 결과가 두 페이지에 걸쳐
 * 올 수 있어, 중복은 호출부가 거른다.
 */
async function requestNaver<T>(
    endpoint: string,
    params: Record<string, string>,
    count: number,
    creds: NaverCredentials,
    signal?: AbortSignal
): Promise<NaverSearchOutcome<T>> {
    const timeout = AbortSignal.timeout(NAVER_FETCH_TIMEOUT_MS);
    const pageSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
    const wanted = Math.min(count, NAVER_MAX_RESULTS);
    const items: T[] = [];
    for (let start = 1; start <= wanted; start += NAVER_PAGE_SIZE) {
        const display = Math.min(NAVER_PAGE_SIZE, wanted - start + 1);
        const page = await requestNaverPage<T>(
            endpoint,
            { ...params, display: String(display), start: String(start) },
            creds,
            pageSignal
        );
        if (!page.ok)
            return items.length === 0
                ? page
                : { ok: true, items, cutShortBy: page };
        items.push(...page.items);
        if (page.items.length < display) break;
    }
    return { ok: true, items };
}

const HTML_TAG_RE = /<[^>]*>/g;
const NAMED_ENTITIES: Record<string, string> = {
    '&quot;': '"',
    '&apos;': "'",
    '&lt;': '<',
    '&gt;': '>',
    '&nbsp;': ' ',
    // `&amp;`는 마지막에 풀어야 `&amp;lt;` 같은 이중 인코딩이 태그로 되살아나지 않는다.
    '&amp;': '&',
};

/**
 * 네이버는 검색어와 일치하는 구간을 `<b>` 태그로 감싸고 본문을 HTML 엔티티로 인코딩해
 * 보낸다. 그대로 저장하면 제목에 마크업이 섞이고, AI 분석 입력에도 태그가 들어간다.
 *
 * 소비자는 네이버만이 아니다 — SIGLENS AI `web_search`(`features/agent-tools/server/tools/webSearch.ts`)가
 * Brave 결과(`<strong>` 하이라이트, `&#x27;` 같은 숫자 참조)도 이 함수로 정리한다. 네이버
 * 전용으로 동작을 바꾸면 Brave 경로도 함께 바뀐다.
 */
export function stripNaverMarkup(raw: string): string {
    let text = raw.replace(HTML_TAG_RE, '');
    for (const [entity, char] of Object.entries(NAMED_ENTITIES)) {
        // Numeric references (`&#x27;`, `&#39;` — Brave snippets use them) go
        // right before `&amp;`, for the same double-encoding reason.
        if (entity === '&amp;') text = decodeNumericEntities(text);
        text = text.split(entity).join(char);
    }
    return text.trim();
}

const NUMERIC_ENTITY_RE = /&#(x[0-9a-f]+|\d+);/gi;

function decodeNumericEntities(text: string): string {
    return text.replace(NUMERIC_ENTITY_RE, (match, code: string) => {
        const point =
            code[0] === 'x' || code[0] === 'X'
                ? Number.parseInt(code.slice(1), 16)
                : Number.parseInt(code, 10);
        return Number.isInteger(point) && point > 0 && point <= 0x10ffff
            ? String.fromCodePoint(point)
            : match;
    });
}

/**
 * 네이버 `pubDate`는 RFC 1123(`Mon, 26 Sep 2016 07:50:00 +0900`) 형식이다.
 * `Date`가 그대로 파싱하며 오프셋이 들어 있어 UTC 변환이 정확하다 —
 * FMP처럼 타임존 없는 문자열을 보정할 필요가 없다.
 */
export function toIsoPublishedAt(pubDate: string | undefined): string | null {
    if (!pubDate) return null;
    const parsed = new Date(pubDate);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

/** 자격증명이 모두 설정돼 있는지. 없으면 호출부는 빈 결과로 degrade한다. */
export function hasNaverCredentials(): boolean {
    return Boolean(
        process.env.NAVER_CLIENT_ID && process.env.NAVER_CLIENT_SECRET
    );
}

/** NCP API HUB 애플리케이션 자격증명 한 쌍. */
export interface NaverCredentials {
    readonly id: string;
    readonly secret: string;
}

function credentials(): NaverCredentials | null {
    const id = process.env.NAVER_CLIENT_ID;
    const secret = process.env.NAVER_CLIENT_SECRET;
    return id && secret ? { id, secret } : null;
}

/**
 * SIGLENS AI `web_search` 전용 애플리케이션(`NAVER_AI_CLIENT_*`). 뉴스 수집용
 * `NAVER_CLIENT_*`와 **일부러 분리**한다 — 에이전트 검색량이 `/news/kr` 수집의
 * 일일 쿼터를 깎아 먹거나, 한쪽 키 회수가 다른 쪽을 같이 죽이면 안 된다.
 */
export function naverAiCredentials(): NaverCredentials | null {
    const id = process.env.NAVER_AI_CLIENT_ID;
    const secret = process.env.NAVER_AI_CLIENT_SECRET;
    return id && secret ? { id, secret } : null;
}

/**
 * 뉴스 검색의 공통 요청. 정렬은 정확도순(`sim`) 하나다 — 최신순은 2027-01-25에 없어진다.
 *
 * 정확도순은 **최신을 보장하지는 않는다.** 조용한 한 주에는 상위 결과가 전부 lookback 창 밖으로 밀려 피드가
 * 통째로 빌 수 있다. 최신 기사가 꼭 필요한 소비자는 더 많이 받아 발행 시각으로 거르거나(`fetchLatestNews`,
 * `webSearch`), 검색어에 오늘 날짜를 넣는다(`naverMarketNewsClient`).
 */
function requestNaverNews(
    query: string,
    count: number,
    creds: NaverCredentials,
    signal?: AbortSignal
): Promise<NaverSearchOutcome<NaverNewsItem>> {
    return requestNaver<NaverNewsItem>(
        NAVER_NEWS_ENDPOINT,
        { query, sort: 'sim' },
        count,
        creds,
        signal
    );
}

function logNewsFailure(
    logTag: string,
    query: string,
    failure: NaverFailure
): void {
    if (failure.kind === 'non_ok') {
        // **warn이 아니라 error다.** 키 회수·NCP 구독 만료·일일 쿼터 소진이 전부
        // 여기로 떨어지는데, `/news/kr`은 소스가 이것 하나뿐이라 빈 결과가 곧
        // 200 + "불러오지 못했어요" + noindex로 굳는다. 부분 신호조차 없다.
        // CloudWatch 알람이 `"non-OK response"`(ASCII) 접두를 센다.
        console.error(`${logTag} non-OK response`, query, failure.status);
        return;
    }
    console.warn(
        failure.kind === 'fetch_failed'
            ? `${logTag} fetch failed`
            : `${logTag} malformed JSON body`,
        query
    );
}

/**
 * 네이버 뉴스 검색 1회. 실패(자격증명 없음·네트워크·non-OK)는 전부 `[]`로 degrade한다 —
 * 뉴스는 부가 정보라 예외를 위로 던지면 페이지 전체가 같이 죽는다. 뒤쪽 페이지만 실패하면 로그를 남기고 앞에서
 * 받은 기사를 돌려준다.
 *
 * @param query - 검색어(한국어). 종목명 또는 시장 키워드.
 * @param count - 받을 기사 수(최대 {@link NAVER_MAX_RESULTS}). {@link NAVER_PAGE_SIZE}건마다 호출 1건이다.
 * @param logTag - 로그 접두사. 어느 소비자가 실패했는지 구분하기 위해 주입받는다.
 */
export async function searchNaverNews(
    query: string,
    count: number,
    logTag: string,
    /** Caller's cancel signal (an agent turn's); combined with the own 8s timeout. */
    signal?: AbortSignal,
    /** 다른 애플리케이션 키로 부를 때(에이전트). 기본은 뉴스 수집용 `NAVER_CLIENT_*`. */
    credsOverride?: NaverCredentials
): Promise<NaverNewsItem[]> {
    const creds = credsOverride ?? credentials();
    if (!creds) {
        // **조용히 끝내지 않는다.** 키가 없거나 SSM 로테이션이 컨테이너에 닿지
        // 않으면 `/news/kr`이 200 + "불러오지 못했어요" + noindex로 굳는데,
        // 로그가 한 줄도 없으면 CloudWatch에 아무 흔적이 남지 않는다.
        console.error(
            `${logTag} NAVER_CLIENT_ID/SECRET 미설정 — 빈 결과로 degrade`,
            query
        );
        return [];
    }

    const outcome = await requestNaverNews(query, count, creds, signal);
    const failure = outcome.ok ? outcome.cutShortBy : outcome;
    if (failure !== undefined) logNewsFailure(logTag, query, failure);
    return outcome.ok ? outcome.items : [];
}

/**
 * 실패를 던지는 네이버 뉴스 검색. "기사 없음"과 "가져오지 못함"을 구분해 알려야 하는 호출부(최신 기사 도구)용이다.
 * {@link searchNaverNews}는 둘 다 `[]`로 돌려준다. 뒤쪽 페이지만 실패해도 던진다 — 일부만 받은 목록을 온전한 결과로
 * 알고 캐시에 두면, 빠진 기사가 있다는 사실이 가려진다.
 */
export async function searchNaverNewsOrThrow(
    query: string,
    count: number
): Promise<NaverNewsItem[]> {
    const creds = credentials();
    if (!creds) throw new Error('naver news credentials are missing');
    const outcome = await requestNaverNews(query, count, creds);
    const failure = outcome.ok ? outcome.cutShortBy : outcome;
    if (outcome.ok && failure === undefined) return outcome.items;
    throw new Error(
        `naver news ${failure?.kind}${failure?.status === undefined ? '' : ` ${failure.status}`}`
    );
}

/**
 * 네이버 웹문서 검색 1회 — 정부·기관·기업 페이지처럼 뉴스가 아닌 한국어 웹을 위한
 * 보조 경로(에이전트 `web_search`). 뉴스와 같은 계약(절대 throw하지 않음). 로그는
 * `/news/kr` 알람 필터(`non-OK response`)와 겹치지 않는 문구를 쓴다 — 이 경로의
 * 장애는 뉴스 수집 장애가 아니다.
 *
 * @param query - 검색어(한국어).
 * @param count - 받을 문서 수(최대 {@link NAVER_MAX_RESULTS}).
 * @param logTag - 로그 접두사.
 * @param creds - 호출에 쓸 애플리케이션 키(에이전트는 {@link naverAiCredentials}).
 * @param signal - 호출자 취소 신호(에이전트 턴). 자체 8초 타임아웃과 결합.
 * @returns 문서 목록. 실패면 `[]`.
 */
export async function searchNaverWeb(
    query: string,
    count: number,
    logTag: string,
    creds: NaverCredentials,
    signal?: AbortSignal
): Promise<NaverWebItem[]> {
    const outcome = await requestNaver<NaverWebItem>(
        NAVER_WEB_ENDPOINT,
        { query },
        count,
        creds,
        signal
    );
    const failure = outcome.ok ? outcome.cutShortBy : outcome;
    if (failure?.kind === 'non_ok')
        console.warn(`${logTag} webkr request rejected`, failure.status);
    else if (failure !== undefined)
        console.warn(`${logTag} webkr ${failure.kind}`, query);
    return outcome.ok ? outcome.items : [];
}
