import type { MarketQuote } from '@y0ngha/siglens-core';
import type { QuoteRow } from '@/entities/market-article/model';
import {
    KST_OFFSET_HOURS,
    MS_PER_HOUR,
    MS_PER_SECOND,
} from '@/shared/config/time';
import { kstDateKey } from '@/shared/lib/etTimeUtils';

/*
 * 이 파일의 한국어(지수 이름)는 화면 문구가 아니라 저장 데이터(`QuoteRow.nameKo`)이자 core 글 생성 모델의 입력 라벨이다
 * (I18N.md: AI 프롬프트·모델 입력).
 */

/**
 * 한국 장 마감 글이 싣는 아시아 주요 지수. 순서가 표 순서다. `closeKst`는 그 시장 정규장이 끝나는 한국 시각(`HH:MM`)이다 — 닛케이는
 * 2024-11부터 15:30(JST=KST), 대만 13:30 CST, 상하이 15:00 CST, 항셍은 16:00 HKT 뒤 종가 경매까지(16:10 HKT). 글을 만드는 시각에
 * 아직 장중인 시장은 모델 입력에 "장중"이라 적는다(`toKrWrapInput`).
 */
export const KR_ARTICLE_ASIA_INDICES = [
    { symbol: '^N225', nameKo: '닛케이 225', closeKst: '15:30' },
    { symbol: '^TWII', nameKo: '대만 가권', closeKst: '14:30' },
    { symbol: '000001.SS', nameKo: '상하이 종합', closeKst: '16:00' },
    { symbol: '^HSI', nameKo: '항셍', closeKst: '17:10' },
] as const;

/** ISO 문자열에서 `HH:MM`을 자르는 위치. */
const ISO_TIME_START = 11;
const ISO_TIME_END = 16;

/** 아시아 지수를 읽을 때 부를 공급자 심볼(야후). */
export const ASIA_INDEX_PROVIDER_SYMBOLS: readonly string[] =
    KR_ARTICLE_ASIA_INDICES.map(index => index.symbol);

/**
 * 시세를 그 한국 세션 날짜(KST)에 체결된 것만 행으로 만든다. 시각이 없거나 다른 날(그 시장 휴장일)이면 뺀다 — 전 거래일 값을 그날
 * 값이라 싣는 것이 빈 칸보다 나쁘다. 가격이 0 이하인 시세도 뺀다. 순수 함수다.
 */
export function toAsiaIndexRows(
    quotes: ReadonlyMap<string, MarketQuote | null>,
    sessionDate: string
): QuoteRow[] {
    return KR_ARTICLE_ASIA_INDICES.flatMap(index => {
        const quote = quotes.get(index.symbol) ?? null;
        if (
            quote === null ||
            quote.price <= 0 ||
            quote.timestamp === undefined
        )
            return [];
        const quotedAt = new Date(quote.timestamp * MS_PER_SECOND);
        if (kstDateKey(quotedAt) !== sessionDate) return [];
        return [
            {
                symbol: index.symbol,
                nameKo: index.nameKo,
                price: quote.price,
                changePct: quote.changesPercentage,
                asOf: quotedAt.toISOString(),
            },
        ];
    });
}

/**
 * 체결 시각이 그 시장 정규장 마감 전이면 `true`(아직 장중 값). 목록 밖 심볼이거나 시각을 모르면 `false`다. `asOf`는 ISO, 비교는 한국
 * 시각 `HH:MM`이다.
 */
export function isBeforeAsiaClose(row: QuoteRow): boolean {
    const index = KR_ARTICLE_ASIA_INDICES.find(
        item => item.symbol === row.symbol
    );
    if (index === undefined || row.asOf === null) return false;
    const kst = new Date(Date.parse(row.asOf) + KST_OFFSET_HOURS * MS_PER_HOUR);
    const clock = kst.toISOString().slice(ISO_TIME_START, ISO_TIME_END);
    return clock < index.closeKst;
}
