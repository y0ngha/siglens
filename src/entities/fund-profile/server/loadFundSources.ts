import 'server-only';
import { cache } from 'react';
import {
    type FmpEtfProfile,
    getFmpEtfProfile,
} from '@/shared/api/fmp/etfProfileClient';
import { getYahooTopHoldingsOrThrow } from '@/shared/api/yahoo/yahooTopHoldingsSource';
import { staticSymbolCache } from '@/shared/cache/staticSymbolCache';
import { profileIdForSymbol } from '@/shared/config/marketProfile/registry';
import { SECONDS_PER_DAY } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { isDynamicServerError } from '@/shared/lib/isDynamicServerError';
import { listingHasFundData } from '../lib/listingHasFundData';
import type { FundSources } from '../model';

/** 펀드 프로필과 보유 종목 정적 캐시의 revalidate. `[symbol]` 탭 revalidate clamp 가드가 이 값을 직접 읽는다. */
export const FUND_SOURCES_REVALIDATE_SECONDS = SECONDS_PER_DAY;

const NO_SOURCES: FundSources = {
    profile: null,
    funds: null,
    profileFailed: false,
    holdingsFailed: false,
    weightsFailed: false,
};

/** 비중이 일시적으로 빠진 프로필. 캐시 스코프 안에서 던져 데이터 캐시에 하루 동안 굳지 않게 하고, 값은 그대로 그린다. */
class PartialProfileError extends Error {
    constructor(readonly profile: FmpEtfProfile) {
        super('etf profile without sector or country weights');
        this.name = 'PartialProfileError';
    }
}

async function fetchWholeProfile(
    fmpSymbol: string
): Promise<FmpEtfProfile | null> {
    const profile = await getFmpEtfProfile(fmpSymbol);
    if (
        profile !== null &&
        (profile.sectorWeights === null || profile.countryWeights === null)
    )
        throw new PartialProfileError(profile);
    return profile;
}

function logFailure(label: string, symbol: string, error: unknown): void {
    // Next의 제어 흐름 오류는 장애가 아니라 올려 보낸다.
    if (isDynamicServerError(error)) throw error;
    console.error(
        `[loadFundSources] ${label} failed for ${symbol}:`,
        redactDbErrorForLog(error)
    );
}

type ProfileRead = Pick<
    FundSources,
    'profile' | 'profileFailed' | 'weightsFailed'
>;

async function readProfile(
    symbol: string,
    fmpSymbol: string
): Promise<ProfileRead> {
    try {
        const profile = await staticSymbolCache(
            ['fund-profile:etf-info', symbol],
            symbol,
            () => fetchWholeProfile(fmpSymbol),
            [],
            FUND_SOURCES_REVALIDATE_SECONDS
        );
        return { profile, profileFailed: false, weightsFailed: false };
    } catch (error) {
        if (error instanceof PartialProfileError)
            return {
                profile: error.profile,
                profileFailed: false,
                weightsFailed: true,
            };
        logFailure('etf profile', symbol, error);
        return { profile: null, profileFailed: true, weightsFailed: false };
    }
}

async function readHoldings(
    symbol: string
): Promise<Pick<FundSources, 'funds' | 'holdingsFailed'>> {
    try {
        const funds = await staticSymbolCache(
            ['fund-profile:top-holdings', symbol],
            symbol,
            () => getYahooTopHoldingsOrThrow(symbol),
            [],
            FUND_SOURCES_REVALIDATE_SECONDS
        );
        return { funds, holdingsFailed: false };
    } catch (error) {
        logFailure('top holdings', symbol, error);
        return { funds: null, holdingsFailed: true };
    }
}

/**
 * 펀드 화면의 공급자 데이터: 보수, 규모, 비중(FMP)과 상위 보유 종목(Yahoo). 에이전트 도구와 같은 Redis 항목을 읽고, 렌더에서
 * no-store fetch가 라우트를 동적으로 바꾸지 않게 Next 데이터 캐시로 감싼다(`src/app/CLAUDE.md` 축 1).
 *
 * 던지지 않는다. 읽지 못한 쪽은 `*Failed`로 알리고 캐시에 남기지 않는다. 렌더의 revalidate를 낮추는 일은 호출하는 화면이
 * 한다(프리웜 크론도 이 함수를 부른다). 본문과 메타데이터가 함께 부르므로 요청 안에서 한 번으로 접는다(`cache`).
 *
 * 한국 상장 펀드는 두 공급자가 모두 다루지 않아 묻지 않는다(`listingHasFundData`).
 *
 * @param fmpSymbol - FMP 표기가 종목 코드와 다를 때의 심볼(`AssetInfo.fmpSymbol`).
 */
export const loadFundSources = cache(async function loadFundSources(
    symbol: string,
    fmpSymbol: string | undefined
): Promise<FundSources> {
    if (!listingHasFundData(profileIdForSymbol(symbol))) return NO_SOURCES;
    const [profileRead, holdingsRead] = await Promise.all([
        readProfile(symbol, fmpSymbol ?? symbol),
        readHoldings(symbol),
    ]);
    return { ...profileRead, ...holdingsRead };
});
