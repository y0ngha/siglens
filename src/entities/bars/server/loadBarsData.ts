import 'server-only';
import type { Timeframe } from '@y0ngha/siglens-core';
import { getTranslations } from 'next-intl/server';
import { resolveMarketProfile } from '@/entities/ticker/lib/resolveMarketProfile';
import {
    logFmpPaymentRequiredError,
    translateFmpError,
} from '@/shared/api/fmp/fmpUserMessage';
import { getCachedMarketDataProvider } from '@/shared/api/market/getCachedMarketDataProvider';
import { sessionSpecFor } from '@/shared/api/market/sessionSpecFor';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';
import { roundIndicators } from '../lib/roundIndicators';
import type { ChartBarsData } from '../model';
import { getCachedBarsWithIndicators } from './barsDataCache';
import { readEarlySessionEnd } from './earlySessionEnd';

/**
 * 서버에서 쓰는 봉+지표. **공포·탐욕용 5년 일봉(`fearGreedBars`)을 그대로 둔다.**
 *
 * `getBarsAction`은 브라우저로 나가는 경계라 5년 봉을 떼어야 하는데, 서버 계산(정적 캐시·공포·탐욕)이
 * 같은 결과를 쓰면 서버 쪽 공포·탐욕이 2년 봉으로 떨어진다. 그래서 5년 봉을 보존한 공통 로더를 여기 두고,
 * 액션은 이 결과에서 5년 봉만 떼어 보낸다.
 *
 * 'use server' 파일에서 export하면 그 함수가 곧 클라이언트가 호출할 수 있는 서버
 * 액션이 되므로, 이 로더는 일반 서버 모듈에 둔다.
 *
 * `resolveProfile`: 시장 프로필 해석기. 기본값은 캐시 없는 `resolveMarketProfile`
 * (`asset_translations` 조회) — 정적 경로(`getBarsStatic`)는 바깥 `unstable_cache`가 결과를
 * 통째로 캐시하므로 이 조회도 재생성 때만 돈다. 매 차트 조회마다 도는 서버 액션
 * (`getBarsAction`)은 캐시된 `resolveMarketProfileStatic`을 넘긴다.
 *
 * 종목 화면의 라이브 차트가 그리는 정규장 봉은 여기를 지나므로 "분봉이 마감 전에 끝난다"는 판정(`earlySessionEnd`)도
 * 여기서 붙인다. 프리·애프터마켓 봉(`getExtendedBarsAction`)과 공유 화면의 저장된 봉은 지나지 않는다.
 * 이미 읽은 봉만 보므로 공급자 호출도 캐시 키도 늘지 않는다.
 */
export async function loadBarsData(
    symbol: string,
    timeframe: Timeframe,
    fmpSymbol?: string,
    resolveProfile: (
        symbol: string
    ) => Promise<MarketProfileId> = resolveMarketProfile
): Promise<ChartBarsData> {
    try {
        // 프로필을 한 번만 해석하고(DB 우선 → FMP) 세션 스펙을 거기서 바로 만든다 —
        // assetClass→profileId 왕복이 없다.
        const marketProfile = await resolveProfile(symbol);
        const session = sessionSpecFor(marketProfile);
        const data = await getCachedBarsWithIndicators(
            getCachedMarketDataProvider(session),
            symbol,
            timeframe,
            fmpSymbol,
            session
        );
        // 직렬화 경계(클라이언트 응답·정적 캐시)에서 지표 정밀도를 줄인다. 캐시에 들어간
        // 값은 원본 그대로이고, 나가는 페이로드만 약 34% 작아진다(roundIndicators JSDoc).
        return {
            ...data,
            indicators: roundIndicators(data.indicators),
            earlySessionEnd: readEarlySessionEnd(
                data,
                timeframe,
                session,
                new Date()
            ),
        };
    } catch (error) {
        logFmpPaymentRequiredError(error);
        // 훅이 없는 서버 코드라 루트 번역자를 직접 만든다.
        //
        // 번역자를 못 만들면 원래 에러를 그대로 던진다. 이 로더는 `unstable_cache` 콜백 안에서도
        // 돈다(`getSessionBarsStatic` 등). 로케일이 그 스코프에 보이지 않으면 next-intl이
        // `headers()`로 물러나는데, 캐시 스코프 안의 `headers()`는 Next가 거부한다(E838). 그때
        // 번역 실패가 원래 FMP 에러를 덮어 로그·degrade 판정이 엉뚱한 에러를 보게 된다.
        const t = await getTranslations().catch(() => null);
        const message = t === null ? null : translateFmpError(error, t);
        if (message !== null) {
            throw new Error(message, { cause: error });
        }
        throw error;
    }
}
