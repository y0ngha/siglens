import { isDefaultOnFlagEnabled } from '@/shared/lib/defaultOnEnvFlag';

/**
 * 미국 장 마감 글(`/market/daily`)이 쓰는 상수.
 *
 * 러셀 2000(`dashboard-tickers`의 `RUSSELL_2000`)과 금은 대시보드 범위(`US_DASHBOARD_SCOPE`)에 없어서 글 쪽에서만 더한다 — 대시보드 캐시 지문과
 * `/market` 화면을 바꾸지 않는다.
 */

/**
 * 글 입력에서 지수를 부르는 이름(심볼 → 라벨). 제목과 본문이 같은 이름을 쓰고 독자가 검색하는 표기를 따른다.
 * 대시보드의 `koreanName`('미국 대형주 500', '공포지수')은 화면용이라 글에는 쓰지 않는다. 여기에 없는 심볼은 저장된
 * 이름을 그대로 쓴다.
 */
export const ARTICLE_INDEX_LABELS: Readonly<Record<string, string>> = {
    GSPC: 'S&P 500',
    IXIC: '나스닥',
    DJI: '다우',
    RUT: '러셀 2000',
    VIX: 'VIX',
};

/** `^GSPC`와 `GSPC`를 같은 지수로 본다. 스냅샷은 캐럿 없는 표기, 시세 제공사는 캐럿 있는 표기를 쓴다. */
export function bareIndexSymbol(symbol: string): string {
    return symbol.replace(/^\^/, '');
}

/** 글에 쓰는 지수 이름. `ARTICLE_INDEX_LABELS`에 없는 심볼(반도체 지수·ETF·개별 종목)은 저장된 이름 `fallback`이다. */
export function articleIndexLabel(symbol: string, fallback: string): string {
    const bare = bareIndexSymbol(symbol);
    return Object.hasOwn(ARTICLE_INDEX_LABELS, bare)
        ? ARTICLE_INDEX_LABELS[bare]
        : fallback;
}

/** 금 선물 시세 심볼(FMP). 금은 장 마감 뒤 FMP 시세를 직접 읽는다(다른 자산은 `macro_snapshots`). */
export const GOLD_SYMBOL = 'GCUSD';

/** 가격 앞에 `$`를 붙이지 않는 자산: 지수 포인트(`^NDX`, 달러 인덱스)와 원화 환율. */
const NON_USD_PRICE_PREFIX: Readonly<Record<string, string>> = {
    '^NDX': '',
    'DX-Y.NYB': '',
    'KRW=X': '₩',
};

/** 표에서 이 심볼의 가격 앞에 붙는 기호. 모르는 심볼은 `fallback`(달러)이다. */
export function articleAssetPricePrefix(
    symbol: string,
    fallback: string
): string {
    return Object.hasOwn(NON_USD_PRICE_PREFIX, symbol)
        ? NON_USD_PRICE_PREFIX[symbol]
        : fallback;
}

/**
 * 사이트맵에 싣는 글의 범위(일). 좁게 시작해 색인이 따라오는 것을 보고 넓힌다(spec §14-7).
 */
export const MARKET_ARTICLE_SITEMAP_DAYS = 60;

/**
 * 색인 대상이 되려면 요약과 단락을 합친 서술이 이 글자 수(공백 제외, 코드포인트) 이상이어야 한다.
 *
 * 레포에는 서술 길이를 직접 재는 색인 게이트가 없다. 가장 가까운 기준은 두 가지다. 설명문은
 * 150~160자 안의 한두 문장이고(`UX_WRITING.md#UW-12`), 평이화 설명은 40자 미만이면 내용이 없는 것으로
 * 본다(`PLAIN_DESCRIPTION_MIN_LENGTH`). 글의 서술은 요약 두세 문장(설명문 한 덩이, 약 150자)에 3~6단락
 * (plan §1-2)이라, 단락 하나가 최소 한두 문장(약 80자)이라고 보고 3단락 하한을 더해 400으로 잡았다.
 * 이보다 짧으면 표만 있는 글에 가까워 noindex로 둔다. 첫 2주 실측으로 조정한다.
 */
export const MARKET_ARTICLE_MIN_NARRATIVE_CHARS = 400;

/**
 * 장 시작 전 글의 색인 하한(공백 제외, 코드포인트). 장 시작 전 글은 요약과 2~4단락의 짧은 판이라(core
 * `MARKET_PREOPEN_MIN_PARAGRAPHS`~`MAX`) 마감 글보다 낮게 둔다.
 *
 * 200인 이유: 발표할 지표가 없는 날의 오늘 일정 단락은 "눈에 띄는 일정이 없어요" 한 문장(약 30자)이 정상이다. 한국 장 시작 전
 * 글(12월 14일 세션)을 2026-12-11에 로컬 실 LLM으로 생성해 잰 값은 요약 50자 + 간밤·선물 단락 162자 + 일정 28자 = 240자였는데 하한 250에 걸려 정상 글이 noindex가 됐다.
 * 200은 요약(약 50자) + 본문 단락 하나(약 120자) + 한 문장짜리 일정(약 30자)이 닿는 선이다. 일정 단락 하나만 있고 본문이
 * 비었거나(요약 + 일정 = 약 80자) 본문이 한두 문장뿐인 글(약 150자대)은 여전히 걸린다. 단락 수 하한(2)은 그대로다.
 * 첫 2주 실측으로 조정한다.
 */
export const MARKET_PREOPEN_MIN_NARRATIVE_CHARS = 200;

/**
 * 장 시작 전 글(`kind: 'preopen'`) 크론 스위치. **기본 꺼짐** — `true`/`1`/`on`/`yes`만 켠다. 운영에서 실글을 확인한 뒤
 * 켠다. 꺼져 있으면 `market-report`는 장 시작 전 시각에도 아무것도 만들지 않는다(마감 글 경로는 이 값과 무관하다).
 */
export function isMarketPreopenEnabled(): boolean {
    const raw = process.env.MARKET_PREOPEN_ENABLED?.trim().toLowerCase();
    if (raw === undefined) return false;
    return ['true', '1', 'on', 'yes'].includes(raw);
}

/**
 * 시장 글 크론의 킬 스위치. **기본 켜짐** — `false`/`0`/`off`/`no`만 끈다(`isDefaultOnFlagEnabled`).
 * 꺼지면 크론은 아무것도 부르지 않고 끝나며, 페이지는 마지막 발행분을 그대로 보여 준다.
 */
export function isMarketReportEnabled(): boolean {
    return isDefaultOnFlagEnabled(process.env.MARKET_REPORT_ENABLED);
}

/**
 * 서술 작성 킬 스위치. **기본 켜짐** — `false`/`0`/`off`/`no`만 끈다. 꺼지면 크론은 LLM을 부르지 않고 표만 있는
 * `data_only` 글을 낸다(`dataOnlyComposer`). 모델 공급자 장애나 비용 이상이 있을 때 글 발행은 그대로 두고 서술만
 * 멈추려는 것이다.
 */
export function isMarketReportNarrativeEnabled(): boolean {
    return isDefaultOnFlagEnabled(process.env.MARKET_REPORT_NARRATIVE_ENABLED);
}

/**
 * 한국 장 마감·시작 전 글 크론(`/api/cron/market-report-kr`) 스위치. **기본 꺼짐** — `true`/`1`/`on`/`yes`만 켠다. 운영에서
 * 실글을 확인한 뒤 켠다. 꺼져 있으면 크론은 락만 잡았다 풀고 아무것도 만들지 않는다. 미국 글 스위치(`MARKET_REPORT_ENABLED`)와
 * 따로다 — 한쪽을 끄거나 켜도 다른 쪽은 그대로다. 서술(LLM) 킬 스위치(`MARKET_REPORT_NARRATIVE_ENABLED`)는 두 시장이 함께 쓴다.
 */
export function isMarketReportKrEnabled(): boolean {
    const raw =
        process.env.MARKET_REPORT_KR_ENABLED?.trim().toLowerCase() ?? '';
    return ['true', '1', 'on', 'yes'].includes(raw);
}

/**
 * 금액 지표(재정수지·무역수지)의 값 뒤에 붙이는 통화 이름(`-1,830억 달러`). FMP 단위 칸에는 배수(`B`)만 있고 통화가 비어 있어
 * 수치만으로는 무슨 돈인지 모른다. 글 표(경제지표)와 모델 입력이 같은 낱말을 쓰도록 한 곳에 둔다.
 */
export const MARKET_ARTICLE_USD_LABEL = '달러';

/**
 * 그날(밤사이) 실적 결과로 싣는 회사의 시가총액 하한(달러). 500억 달러. 설정 상수라 글이 너무 비면 여기서 낮춘다.
 */
export const EARNINGS_OUTCOME_MIN_MARKET_CAP_USD = 50_000_000_000;

/** 실적 결과로 싣는 최대 회사 수(시가총액 큰 순). */
export const EARNINGS_OUTCOME_LIMIT = 8;

/** 발언 요지로 싣는 인물당 기사 수 상한(최신순). */
export const REMARK_ITEMS_PER_SPEAKER = 3;

/**
 * 발언 기사가 글의 기사 목록(`news`)에 새로 붙는 건수 상한. 목록에 이미 있는 기사를 재사용하는 것은 세지 않는다. 목록은 일반
 * 뉴스(최대 25건)에 이 건수까지 더해 자란다.
 */
export const REMARK_APPENDED_SOURCES_LIMIT = 6;
