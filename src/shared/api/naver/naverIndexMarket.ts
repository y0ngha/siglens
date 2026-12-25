import 'server-only';
import { isPlainRecord } from '@/shared/lib/isPlainRecord';
import { parseNaverNumber } from './naverInvestorTrend';

/**
 * 네이버 증권 모바일 API의 **지수 단위** 시장 지표 어댑터(키 없음, 공식 API가 아니라 모바일 웹이 쓰는 JSON이다).
 *
 * - `/api/index/{KOSPI|KOSDAQ}/trend`: 그날 투자자별(개인·외국인·기관) 순매수. 단위는 **억원**, 부호 있는 쉼표 문자열이다
 *   (`'-17,931'`). 장중에는 그 시점까지의 누적이고 장 마감 직후에는 잠정치라 확정치와 조금 다를 수 있다. `bizdate`가 이 값이
 *   가리키는 거래일이다 — 호출부가 기대한 세션과 맞는지 반드시 대조한다.
 * - `/api/index/{KOSPI|KOSDAQ}/basic`: 지수의 현재가·전일 대비 등락률·값의 시각(`localTradedAt`). 지연이 없어 장 마감 뒤의
 *   값이 공식 종가다(2026-12-24 분 단위 값: 15:30 `5246.42`, 15:32부터 `5246.43`으로 고정). 마감 글과 `/market/kr`이 20분 늦은
 *   야후 지수 대신 이 값을 쓴다.
 * - `/api/index/FUT/basic`: 코스피 200 선물(최근월물)의 현재가·전일 대비 등락률·마지막 체결 시각(`localTradedAt`, KST 오프셋이
 *   붙은 ISO). 장이 닫혀 있으면 마지막 체결이다. 20분 지연 시세다.
 *
 * 본문 형태가 어긋나면 **던진다**(실패). 네이버는 읽는 쪽 종료·형태 변경을 알리지 않으므로 값이 비어 있는 것과 형태가 틀린 것을
 * 같은 "못 읽음"으로 다룬다. 호출부는 선택 소스로 감싸 `missing`에 적거나(순매수·선물), 로그를 남기고 야후 값을 둔다(지수
 * 종가).
 */
const NAVER_INDEX_ENDPOINT = 'https://m.stock.naver.com/api/index';

/** 레포 공통 외부 호출 규약(8~10초)을 따른다. bare `fetch`는 소켓이 멈추면 300초를 기다린다. */
const NAVER_INDEX_TIMEOUT_MS = 8_000;

export type NaverIndexMarket = 'KOSPI' | 'KOSDAQ';

export interface NaverIndexInvestorFlow {
    market: NaverIndexMarket;
    /** 이 값이 가리키는 거래일(`YYYY-MM-DD`, KST). */
    bizdate: string;
    /** 억원, 음수는 순매도. */
    foreignNet: number;
    institutionNet: number;
    individualNet: number;
}

/** `basic` 본문에서 지수와 선물이 함께 쓰는 값. */
interface NaverIndexBasic {
    price: number;
    /** 전일 대비 등락률(%, 부호 있음). */
    changePct: number;
    /** 마지막 체결 시각(ISO, UTC로 정규화). */
    tradedAt: string;
}

export interface NaverIndexClose extends NaverIndexBasic {
    market: NaverIndexMarket;
}

export interface NaverKospi200Futures extends NaverIndexBasic {
    /** 네이버가 알려 주는 장 상태(`OPEN`·`CLOSE` 등). 모르면 null. */
    marketStatus: string | null;
}

function formatBizdate(raw: unknown): string | null {
    if (typeof raw !== 'string' || !/^\d{8}$/.test(raw)) return null;
    const iso = `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
    // 20261399 같은 달력에 없는 날짜는 Date가 다른 날로 굴려 주므로, 왕복해서 같은지 본다.
    const parsed = new Date(`${iso}T00:00:00Z`);
    if (
        Number.isNaN(parsed.getTime()) ||
        parsed.toISOString().slice(0, 10) !== iso
    )
        return null;
    return iso;
}

/** 지수 매매동향 본문 → 투자자별 순매수. 날짜나 세 값 중 하나라도 못 읽으면 던진다(일부만 싣는 것이 더 위험하다). */
export function parseNaverIndexInvestorFlow(
    market: NaverIndexMarket,
    body: unknown
): NaverIndexInvestorFlow {
    if (!isPlainRecord(body)) throw new Error('naver index trend: bad body');
    const bizdate = formatBizdate(body.bizdate);
    const foreignNet = parseNaverNumber(body.foreignValue);
    const institutionNet = parseNaverNumber(body.institutionalValue);
    const individualNet = parseNaverNumber(body.personalValue);
    if (
        bizdate === null ||
        foreignNet === null ||
        institutionNet === null ||
        individualNet === null
    )
        throw new Error('naver index trend: unreadable field');
    return { market, bizdate, foreignNet, institutionNet, individualNet };
}

/** `basic` 본문 → 현재가·등락률·체결 시각. 가격이 0 이하이거나 하나라도 읽히지 않으면 던진다. */
function parseNaverIndexBasic(body: unknown, label: string): NaverIndexBasic {
    if (!isPlainRecord(body)) throw new Error(`naver ${label}: bad body`);
    const price = parseNaverNumber(body.closePrice);
    const changePct = parseNaverNumber(body.fluctuationsRatio);
    const tradedAtMs =
        typeof body.localTradedAt === 'string'
            ? Date.parse(body.localTradedAt)
            : Number.NaN;
    if (
        price === null ||
        !(price > 0) ||
        changePct === null ||
        !Number.isFinite(tradedAtMs)
    )
        throw new Error(`naver ${label}: unreadable field`);
    return { price, changePct, tradedAt: new Date(tradedAtMs).toISOString() };
}

/** 코스피·코스닥 기본 시세 본문 → 지수 값. 장중에는 그 시점의 값이라 호출부가 `tradedAt`으로 종가인지 확인한다. */
function parseNaverIndexClose(
    market: NaverIndexMarket,
    body: unknown
): NaverIndexClose {
    return { market, ...parseNaverIndexBasic(body, 'index close') };
}

/** 선물 기본 시세 본문 → 현재가·등락률·체결 시각·장 상태. 못 읽으면 던진다. */
export function parseNaverKospi200Futures(body: unknown): NaverKospi200Futures {
    const basic = parseNaverIndexBasic(body, 'futures');
    return {
        ...basic,
        marketStatus:
            isPlainRecord(body) && typeof body.marketStatus === 'string'
                ? body.marketStatus
                : null,
    };
}

async function fetchJson(path: string, signal?: AbortSignal): Promise<unknown> {
    const timeout = AbortSignal.timeout(NAVER_INDEX_TIMEOUT_MS);
    const response = await fetch(`${NAVER_INDEX_ENDPOINT}/${path}`, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) throw new Error(`naver index: HTTP ${response.status}`);
    return response.json();
}

/**
 * 코스피·코스닥 한 곳의 투자자별 순매수. `bizdate`(`YYYY-MM-DD`)를 주면 그 거래일 값을 달라고 요청한다(과거 날짜도 된다) —
 * 호출부가 기대하는 세션을 직접 지정하면 "마감 직후라 아직 전 거래일 값이 남아 있다"거나 "장 시작 전인데 오늘 장중 값이 온다"
 * 같은 날짜 어긋남이 줄어든다. 응답의 `bizdate`는 그래도 호출부가 대조한다. 안 주면 최신 거래일 값이다. 실패는 던진다.
 */
export async function fetchNaverIndexInvestorFlow(
    market: NaverIndexMarket,
    bizdate?: string,
    signal?: AbortSignal
): Promise<NaverIndexInvestorFlow> {
    if (bizdate !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(bizdate))
        throw new Error('naver index trend: invalid bizdate');
    const query =
        bizdate === undefined ? '' : `?bizdate=${bizdate.replaceAll('-', '')}`;
    return parseNaverIndexInvestorFlow(
        market,
        await fetchJson(`${market}/trend${query}`, signal)
    );
}

/** 코스피·코스닥 지수의 마지막 값. 실패는 던진다. */
export async function fetchNaverIndexClose(
    market: NaverIndexMarket,
    signal?: AbortSignal
): Promise<NaverIndexClose> {
    return parseNaverIndexClose(
        market,
        await fetchJson(`${market}/basic`, signal)
    );
}

/** 코스피 200 선물 최근월물의 마지막 시세. 실패는 던진다. */
export async function fetchNaverKospi200Futures(
    signal?: AbortSignal
): Promise<NaverKospi200Futures> {
    return parseNaverKospi200Futures(await fetchJson('FUT/basic', signal));
}
