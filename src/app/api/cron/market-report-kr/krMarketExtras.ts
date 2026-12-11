import type {
    KrInvestorFlowRow,
    QuoteRow,
} from '@/entities/market-article/model';
import type {
    NaverIndexInvestorFlow,
    NaverKospi200Futures,
} from '@/shared/api/naver/naverIndexMarket';
import {
    MS_PER_HOUR,
    MS_PER_MINUTE,
    MS_PER_SECOND,
} from '@/shared/config/time';
import { kstDateKey } from '@/shared/lib/etTimeUtils';
import { roundTo2Decimals } from '@/shared/lib/roundTo2Decimals';

/** 한국 글이 싣는 코스피 200 선물 행의 심볼과 이름. */
export const KR_FUTURES_SYMBOL = 'KS200FUT';
export const KR_FUTURES_NAME = '코스피 200 선물';

/** 정규장 마감(15:30 KST)·개장(09:00 KST)의 하루 안 시각(ms). */
const KRX_CLOSE_MS_OFFSET = 15 * MS_PER_HOUR + 30 * MS_PER_MINUTE;
const KRX_OPEN_MS_OFFSET = 9 * MS_PER_HOUR;

/**
 * 지수 매매동향 중 **기대한 거래일 값만** 행으로 만든다. 날짜가 다르면(장 마감 직후 전 거래일 값이 남아 있거나 아직 안 올라온
 * 날) 그 시장은 뺀다 — 옛 값을 그날 값이라 싣는 것이 빈 칸보다 나쁘다. 두 시장이 다 있어야 표가 서므로 하나라도 빠지면 빈 배열이다
 * (한쪽만 보여 주면 "코스피는 외국인 매도, 코스닥 자료 없음"이 시장 전체 이야기로 읽힌다).
 */
export function toInvestorFlowRows(
    flows: readonly NaverIndexInvestorFlow[],
    expectedDate: string
): KrInvestorFlowRow[] {
    const rows = flows
        .filter(flow => flow.bizdate === expectedDate)
        .map((flow): KrInvestorFlowRow => ({
            market: flow.market === 'KOSPI' ? 'kospi' : 'kosdaq',
            sessionDate: flow.bizdate,
            foreignNet: flow.foreignNet,
            institutionNet: flow.institutionNet,
            individualNet: flow.individualNet,
        }));
    const hasBoth =
        rows.some(row => row.market === 'kospi') &&
        rows.some(row => row.market === 'kosdaq');
    return hasBoth ? rows : [];
}

function toFuturesRow(futures: NaverKospi200Futures): QuoteRow {
    return {
        symbol: KR_FUTURES_SYMBOL,
        nameKo: KR_FUTURES_NAME,
        price: roundTo2Decimals(futures.price),
        changePct: roundTo2Decimals(futures.changePct),
        asOf: futures.tradedAt,
    };
}

/** 마지막 체결이 한국 날짜 `sessionDate`(KST)인 선물만 행으로 만든다(마감 글: 그 세션의 정규장 종가). */
export function toCloseFuturesRows(
    futures: NaverKospi200Futures,
    sessionDate: string
): QuoteRow[] {
    return kstDateKey(new Date(futures.tradedAt)) === sessionDate
        ? [toFuturesRow(futures)]
        : [];
}

/**
 * 장 시작 전 글의 선물 행. 마지막 체결이 전 거래일 정규장 마감(15:30 KST) 이후, 오늘 개장(09:00 KST) 이전이어야 한다 — 야간 체결이
 * 있으면 그것이고, 없으면 전 거래일 종가다. 그보다 오래됐거나 개장 뒤 체결이면(시계 오류·세션 착오) 싣지 않는다.
 */
export function toPreopenFuturesRows(
    futures: NaverKospi200Futures,
    sessionDate: string,
    previousDate: string
): QuoteRow[] {
    const tradedMs = Date.parse(futures.tradedAt);
    const fromMs =
        Date.parse(`${previousDate}T00:00:00+09:00`) + KRX_CLOSE_MS_OFFSET;
    const toMs =
        Date.parse(`${sessionDate}T00:00:00+09:00`) + KRX_OPEN_MS_OFFSET;
    return tradedMs >= fromMs && tradedMs < toMs ? [toFuturesRow(futures)] : [];
}

/** 시세 시각(unix 초)이 한국 날짜 `sessionDate`(KST)에 속하는가. 시각을 모르면 낡은 것으로 본다(닫힌 쪽). */
export function isQuotedOnKstDate(
    quotedAtSec: number | undefined,
    sessionDate: string
): boolean {
    if (quotedAtSec === undefined || !Number.isFinite(quotedAtSec))
        return false;
    return kstDateKey(new Date(quotedAtSec * MS_PER_SECOND)) === sessionDate;
}
