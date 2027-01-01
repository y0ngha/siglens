import 'server-only';
import { cache } from 'react';
import { isE2E } from '@/shared/api/e2eEnv';
import { fetchFmpProfileIdentifiers } from '@/shared/api/fmp/profileIdentifiersClient';
import { getOrSetCache, peekCacheValue } from '@/shared/cache/getOrSetCache';
import { staticSymbolCache } from '@/shared/cache/staticSymbolCache';
import { isKrEquitySymbol } from '@/shared/config/marketProfile/registry';
import { SECONDS_PER_DAY } from '@/shared/config/time';
import {
    buildUsEtfFlagCacheKey,
    US_ETF_FLAG_CACHE_TTL,
    US_ETF_FLAG_MISSING_TTL,
} from '../lib/cacheKeys';

/**
 * {@link resolveUsEtfFlagStatic} 엔트리의 수명. 프로필이 아직 없다는 답도 담기므로 Redis의 30일이 아니라 하루다.
 * `[symbol]` 탭 revalidate clamp 가드가 이 값을 직접 읽는다.
 */
export const US_ETF_FLAG_STATIC_REVALIDATE_SECONDS = SECONDS_PER_DAY;

/**
 * 미국 상장 종목을 FMP가 ETF(ETN 포함)로 아는가. 프로필이 없으면 `undefined`, 읽지 못하면 던진다(캐시하지 않는다).
 *
 * 이름이 펀드라고 말하지 않는 종목에만 묻는다(`needsProviderEtfFlag`). Redis에 30일, 프로필이 없다는 답은 하루 둔다. E2E는
 * 외부 네트워크를 타지 않으므로 항상 모르는 값이다.
 *
 * @param fmpSymbol - FMP 표기가 종목 코드와 다를 때의 심볼(`AssetInfo.fmpSymbol`). 캐시 키는 종목 코드로 만든다.
 */
export async function resolveUsEtfFlag(
    symbol: string,
    fmpSymbol: string | undefined
): Promise<boolean | undefined> {
    if (isE2E()) return undefined;
    const flag = await getOrSetCache<boolean | null>(
        buildUsEtfFlagCacheKey(symbol),
        value =>
            value === null ? US_ETF_FLAG_MISSING_TTL : US_ETF_FLAG_CACHE_TTL,
        async () =>
            (await fetchFmpProfileIdentifiers(fmpSymbol ?? symbol))?.isEtf ??
            null
    );
    return flag ?? undefined;
}

/**
 * 렌더(ISR) 경로용. {@link resolveUsEtfFlag}을 Next 데이터 캐시로 감싼다(`src/app/CLAUDE.md` 축 1). 레이아웃과 페이지가 함께
 * 부르므로 요청 안에서 한 번으로 접는다(`cache`).
 */
export const resolveUsEtfFlagStatic = cache(
    async function resolveUsEtfFlagStatic(
        symbol: string,
        fmpSymbol: string | undefined
    ): Promise<boolean | undefined> {
        if (isE2E()) return undefined;
        const upper = symbol.toUpperCase();
        const flag = await staticSymbolCache(
            ['us-etf-flag', upper],
            upper,
            // 데이터 캐시는 JSON이라 `undefined`를 담지 못한다.
            async () => (await resolveUsEtfFlag(upper, fmpSymbol)) ?? null,
            [],
            US_ETF_FLAG_STATIC_REVALIDATE_SECONDS
        );
        return flag ?? undefined;
    }
);

/** 이미 Redis에 있는 값만 읽는다. 분석 캐시를 읽기만 하는 경로용이라 공급자를 부르지 않는다. 없거나 국내 상장이면 `undefined`다. */
export async function peekUsEtfFlag(
    symbol: string
): Promise<boolean | undefined> {
    if (isKrEquitySymbol(symbol) || isE2E()) return undefined;
    return (
        (await peekCacheValue<boolean | null>(
            buildUsEtfFlagCacheKey(symbol)
        )) ?? undefined
    );
}
