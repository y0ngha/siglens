import { MS_PER_SECOND } from '@/shared/config/time';

/** ISO 문자열을 `Date`로. 문자열이 아니거나 해석할 수 없으면 `null`. */
export function parseInstant(value: unknown): Date | null {
    if (typeof value !== 'string') return null;
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * 분석 payload가 스스로 밝힌 마지막 봉 시각(core `dataAsOf.barTime`, 초). 없거나 모양이 다르면 `undefined`.
 * 옛 캐시 항목에는 필드가 없다 — 선택 필드로 읽는다.
 */
export function readBarTime(analysis: unknown): unknown {
    if (typeof analysis !== 'object' || analysis === null) return undefined;
    const dataAsOf = (analysis as { dataAsOf?: unknown }).dataAsOf;
    if (typeof dataAsOf !== 'object' || dataAsOf === null) return undefined;
    return (dataAsOf as { barTime?: unknown }).barTime;
}

/** 분석을 만든 시각(core `analyzedAt`, ISO 문자열). 없으면 `undefined`. */
export function readAnalyzedAt(analysis: unknown): unknown {
    if (typeof analysis !== 'object' || analysis === null) return undefined;
    return (analysis as { analyzedAt?: unknown }).analyzedAt;
}

/**
 * 가격 기준 시점 문구(`resolvePriceAsOf`)가 **분석 결과만으로 정해지는가**.
 *
 * 마지막 봉 시각과 분석 시각이 둘 다 있어야 참이다. 봉 시각이 없으면(뉴스·종합 등) 문구 전체가 지금의 장 상태에서
 * 나오고, 봉 시각만 있으면 일봉의 `장중`/`종가`를 지금 시각으로 가른다(`buildDataAsOfLabel`). 두 경우 모두 같은 분석이
 * 다시 볼 때마다 다른 문구를 얻으므로, 저장 키에는 이 함수가 참일 때만 문구를 넣는다(`plainInputDigest`).
 */
export function isAsOfFixedByAnalysis(analysis: unknown): boolean {
    const barTime = readBarTime(analysis);
    return (
        typeof barTime === 'number' &&
        !Number.isNaN(new Date(barTime * MS_PER_SECOND).getTime()) &&
        parseInstant(readAnalyzedAt(analysis)) !== null
    );
}
