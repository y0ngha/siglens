import { isPlainRecord } from '@/shared/lib/isPlainRecord';
import { type FmpGetOptions, fmpGet } from './httpClient';

/** FMP `profile`에서 증권 식별자 수집에 필요한 필드만. */
export interface FmpProfileIdentifiers {
    cusip: string | null;
    isin: string | null;
    isEtf: boolean;
    isFund: boolean;
}

interface RawProfileIdentifiers {
    cusip?: string | null;
    isin?: string | null;
    isEtf?: boolean | null;
    isFund?: boolean | null;
}

/**
 * 심볼의 CUSIP·ISIN과 ETF/펀드 여부. 프로필이 없으면(빈 배열) `null`. FMP 장애와, 200이지만 배열이 아닌 본문
 * (`{"Error Message": …}`)은 던진다 —
 * 호출부가 "프로필 없음"(영구 miss 후보)과 "장애"(다음 실행에 재시도)를 구분해야 하기 때문이다. `options`는 `fmpGet`에
 * 그대로 넘긴다(cusip-map은 `retryTransient: false`로 HTTP 시도를 한 번으로 묶는다).
 */
export async function fetchFmpProfileIdentifiers(
    symbol: string,
    options: FmpGetOptions = {}
): Promise<FmpProfileIdentifiers | null> {
    const raw = await fmpGet<unknown>('profile', { symbol }, options);
    if (!Array.isArray(raw))
        throw new Error('FMP profile: response is not an array');
    if (raw.length === 0) return null;
    const row: RawProfileIdentifiers | null = isPlainRecord(raw[0])
        ? raw[0]
        : null;
    if (row === null) throw new Error('FMP profile: row is malformed');
    return {
        cusip: row.cusip ?? null,
        isin: row.isin ?? null,
        isEtf: row.isEtf === true,
        isFund: row.isFund === true,
    };
}
