import {
    DEEPSEEK_V4_1_FLASH_MODEL,
    peekOverallAnalysisCache,
} from '@y0ngha/siglens-core';
import { overallPeekTag } from '@/entities/analysis/lib/overallPeekTag';
import { getPeekMarketContextStatic } from '@/entities/market-expectations/api/getPeekMarketContextStatic';
import { staticSymbolCache } from '@/shared/cache/staticSymbolCache';
import { DEFAULT_TIMEFRAME } from '@/shared/config/market';
import { SECONDS_PER_HALF_DAY } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { Locale } from '@/shared/i18n/locales';

/**
 * 종합 분석 peek 정적 캐시의 revalidate. `[symbol]` 탭 revalidate clamp 가드가 이 값을 직접 읽는다.
 */
export const OVERALL_PEEK_REVALIDATE_SECONDS = SECONDS_PER_HALF_DAY;

/** 종합 분석 캐시 엿보기 결과 — MISS·손상·읽기 실패는 모두 `null`이다. */
export type OverallPeekResult = Awaited<
    ReturnType<typeof peekOverallAnalysisCache>
> | null;

/**
 * 종합 탭 SSR이 쓰는 종합 분석 캐시 엿보기(읽기 전용 — enqueue·생성 없음).
 *
 * 키를 익명·SSR 기본 방문자가 캐시를 쓰는 키와 맞춘다. 그래야 HIT한다:
 * - 모델은 `SymbolModelContext` 기본값과 같은 DeepSeek flash다(클라가 그 값을 그대로 보낸다).
 * - reasoning은 `false` 고정이다. 이 엿보기는 익명·봇 셸이라 writer(익명·free)의 reasoning-OFF 키와
 *   맞아야 하고, 회원이 토글을 켠 결과가 셸에 섞이지 않는다(회원은 클라 재요청으로 자기 값을 받는다).
 * - 타임프레임은 기본값이다. `?tf=`는 클라가 URL에서 읽으므로 서버 HTML은 하나다.
 * - 회사명은 심볼과 1:1이라 캐시 키에서 뺀다 — 이름이 바뀌어도 심볼 태그 무효화로 갱신된다.
 *
 * 실패는 로그 후 `null`로 흡수한다 — 종합 위젯은 idle CTA로 폴백하고 페이지는 깨지지 않는다.
 */
export async function loadOverallPeek(
    symbol: string,
    companyName: string,
    locale: Locale
): Promise<OverallPeekResult> {
    // 맥락은 데이터 캐시 안에서 읽고(ISR 렌더 본문에서 Redis를 읽으면 동적이 된다) 지문을 키에 넣는다 — 바뀌면 writer 키가 바뀌므로 옛 null·옛 항목을 내주지 않는다.
    // 읽기는 실패해도 던지지 않는다(`resolvePeekMarketOptions`).
    const { marketOptions, digest: marketDigest } =
        await getPeekMarketContextStatic({
            symbol,
            kind: 'overall',
            timeframe: DEFAULT_TIMEFRAME,
        });
    return staticSymbolCache(
        [
            'peek:overall',
            symbol,
            DEEPSEEK_V4_1_FLASH_MODEL,
            locale,
            marketDigest,
        ],
        symbol,
        () =>
            peekOverallAnalysisCache(
                symbol,
                companyName,
                DEFAULT_TIMEFRAME,
                DEEPSEEK_V4_1_FLASH_MODEL,
                false,
                undefined,
                undefined,
                locale,
                marketOptions
            ),
        // 프리웜이 종합 분석을 데운 뒤 이 항목만 털 수 있게 한다(`overallPeekTag`).
        [overallPeekTag(symbol)],
        OVERALL_PEEK_REVALIDATE_SECONDS
    ).catch((error: unknown) => {
        console.error(
            '[OverallPage] peekOverallAnalysisCache failed:',
            redactDbErrorForLog(error)
        );
        return null;
    });
}
