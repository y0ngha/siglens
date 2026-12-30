import { CRYPTO_SESSION } from '@y0ngha/siglens-core';
import { createE2EGatedSingleton } from '@/shared/api/createE2EGatedSingleton';
import { isE2E } from '@/shared/api/e2eEnv';
import { FmpMarketProvider } from '@/shared/api/fmp/FmpMarketProvider';
import { YahooMarketProvider } from '@/shared/api/yahoo/YahooMarketProvider';
import type { DashboardScopeId } from '@/shared/config/dashboardScope';
import type { SiglensMarketProvider } from './marketProvider.types';

/**
 * Returns the app's US-equity market data provider (FMP in prod, fake under E2E_TEST).
 * Crypto daily bars need the 24/7 calendar — use `marketDataProviderFor('crypto')`.
 */
export const getMarketDataProvider: () => SiglensMarketProvider =
    createE2EGatedSingleton(
        () => new FmpMarketProvider(),
        () => {
            // Sync factory — no dynamic import possible here, so the fake + fixture load
            // via a gated require. Server-only and dead when E2E_TEST is unset
            // (Turbopack still bundles them into the server output).
            // Safe cast: require() returns the exact module object at runtime, but TS
            // cannot infer its shape from synchronous require(), so we assert it
            // matches the static import type of the same module.
            const { FakeMarketProvider } =
                require('./FakeMarketProvider') as typeof import('./FakeMarketProvider');
            return new FakeMarketProvider();
        }
    );

/**
 * 대시보드 scope에 맞는 raw provider.
 *
 * 미국·크립토는 FMP지만 **KRX는 FMP 플랜에 없어** yahoo를 쓴다. 그 분기를 대시보드
 * 캐시마다 되풀이하면 한 곳만 빠져도 한국 페이지가 조용히 빈 시세를 그린다.
 *
 * 크립토는 같은 FMP라도 인스턴스가 따로다 — 오늘 봉의 날짜와 휴장일 판정이 24시간 달력(`CRYPTO_SESSION`)을
 * 따라야 한다. 미국 인스턴스를 같이 쓰면 주말·미국 휴장일마다 코인의 오늘 봉이 버려진다.
 *
 * E2E에서는 scope와 무관하게 `getMarketDataProvider()`(=FakeMarketProvider)를 쓴다 —
 * 픽스처가 소스별로 갈리면 E2E가 배선을 검증하는 것처럼 보이지만 실제로는 픽스처만
 * 검증한다. 여기 캐시 데코레이터를 씌우지 않는 것도 미국 경로와 같은 이유다:
 * 상위 `getOrSetCache`(summary/signals)가 이미 Redis 계층을 담당한다.
 */
export function marketDataProviderFor(
    scope: DashboardScopeId
): SiglensMarketProvider {
    if (isE2E()) return getMarketDataProvider();
    // `default`를 두지 않는다 — 새 scope가 생기면 반환값이 빠져 컴파일 에러가 난다.
    switch (scope) {
        case 'us':
            return getMarketDataProvider();
        case 'crypto':
            cryptoProvider ??= new FmpMarketProvider(CRYPTO_SESSION);
            return cryptoProvider;
        case 'kr':
            krProvider ??= new YahooMarketProvider();
            return krProvider;
    }
}

let cryptoProvider: SiglensMarketProvider | null = null;
let krProvider: SiglensMarketProvider | null = null;

/**
 * 이 scope의 시세가 FMP에서 오는가 — {@link marketDataProviderFor}의 분기와 같은 판정.
 * 빌드 중 FMP 실패 가드(`assertFmpAvailableAtBuild`)와 60초 degrade revalidate를
 * FMP 기반 scope에만 걸기 위해 쓴다 — yahoo인 KRX는 FMP 상태와 무관하게 정상 빌드돼야 한다.
 */
export function scopeUsesFmp(scope: DashboardScopeId): boolean {
    return SCOPE_USES_FMP[scope];
}

// 전수 Record — 새 scope가 생기면 여기서 컴파일 에러가 나 FMP 여부를 정하게 한다
// (`scope !== 'kr'`였다면 새 scope가 조용히 FMP로 분류된다).
const SCOPE_USES_FMP: Readonly<Record<DashboardScopeId, boolean>> = {
    us: true,
    kr: false,
    crypto: true,
};
