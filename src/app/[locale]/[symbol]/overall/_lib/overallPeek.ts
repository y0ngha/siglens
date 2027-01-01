import {
    DEEPSEEK_V4_1_FLASH_MODEL,
    peekOverallAnalysisCache,
    type OverallAnalysisResponse,
} from '@y0ngha/siglens-core';
import { readStoredPlainText } from '@/entities/analysis-plain/server/readStoredPlainText';
import { overallFundamentalAxisOption } from '@/entities/analysis/lib/overallFundamentalAxis';
import { overallPeekTag } from '@/entities/analysis/lib/overallPeekTag';
import { getPeekMarketContextStatic } from '@/entities/market-expectations/api/getPeekMarketContextStatic';
import type { InstrumentKind } from '@/entities/ticker/lib/fundKind';
import { staticSymbolCache } from '@/shared/cache/staticSymbolCache';
import { DEFAULT_TIMEFRAME } from '@/shared/config/market';
import { SECONDS_PER_HALF_DAY } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { Locale } from '@/shared/i18n/locales';
import type { WithPlain } from '@/shared/lib/plainEnvelope';

/**
 * 종합 분석 peek 정적 캐시의 revalidate. `[symbol]` 탭 revalidate clamp 가드가 이 값을 직접 읽는다.
 */
export const OVERALL_PEEK_REVALIDATE_SECONDS = SECONDS_PER_HALF_DAY;

/** 저장된 종합 분석과 그 쉬운 글 — MISS·손상·읽기 실패는 모두 `null`이다. */
export type OverallPeekResult = WithPlain<OverallAnalysisResponse> | null;

/**
 * 종합 탭 SSR이 쓰는 종합 분석 캐시 엿보기(읽기 전용 — enqueue·생성 없음). 쉬운 글은 저장된 것만 함께 읽는다 — 이
 * 글이 없으면 쉽게보기가 기본인데도 원본으로 시작한다.
 *
 * 쉬운 글은 분석보다 몇 초 늦게 저장되고 DB 읽기는 실패할 수 있어, `plain: null`인 항목이 이 캐시의 수명(12시간)
 * 동안 남을 수 있다. 알고 받아들인다: 사람은 클라가 마운트하면서 한 번 더 물어 쉬운 글을 받고(`useOverallAnalysis`),
 * 엿보지 않는 크롤러는 다음 재생성까지 원본 본문을 읽는다 — 원본도 온전한 본문이다. 보강 하나 때문에 재생성을 앞당기지
 * 않는다(src/app/CLAUDE.md#AP-1의 "선택적 보강").
 *
 * 키를 익명·SSR 기본 방문자가 캐시를 쓰는 키와 맞춘다. 그래야 HIT한다:
 * - 모델은 `SymbolModelContext` 기본값과 같은 DeepSeek flash다(클라가 그 값을 그대로 보낸다).
 * - reasoning은 `false` 고정이다. 이 엿보기는 익명·봇 셸이라 writer(익명·free)의 reasoning-OFF 키와
 *   맞아야 하고, 회원이 토글을 켠 결과가 셸에 섞이지 않는다(회원은 클라 재요청으로 자기 값을 받는다).
 * - 타임프레임은 기본값이다. `?tf=`는 클라가 URL에서 읽으므로 서버 HTML은 하나다.
 * - 펀드면 펀더멘털 축을 뺀 키를 읽는다(`overallFundamentalAxisOption`, 쓰는 쪽과 같은 함수). 상품 종류는 페이지가 읽은
 *   값이고, 그 판정을 이 캐시의 키에도 넣어 종류를 알게 되면 회사로 보고 읽은 항목을 내주지 않는다.
 * - 회사명은 심볼과 1:1이라 캐시 키에서 뺀다 — 이름이 바뀌어도 심볼 태그 무효화로 갱신된다.
 *
 * 실패는 로그 후 `null`로 흡수한다 — 종합 위젯은 idle CTA로 폴백하고 페이지는 깨지지 않는다.
 */
export async function loadOverallPeek(
    symbol: string,
    companyName: string,
    locale: Locale,
    instrumentKind: InstrumentKind | undefined
): Promise<OverallPeekResult> {
    // 맥락은 데이터 캐시 안에서 읽고(ISR 렌더 본문에서 Redis를 읽으면 동적이 된다) 지문을 키에 넣는다 — 바뀌면 writer 키가 바뀌므로 옛 null·옛 항목을 내주지 않는다.
    // 읽기는 실패해도 던지지 않는다(`resolvePeekMarketOptions`).
    const { marketOptions, digest: marketDigest } =
        await getPeekMarketContextStatic({
            symbol,
            kind: 'overall',
            timeframe: DEFAULT_TIMEFRAME,
        });
    const fundamentalAxis = overallFundamentalAxisOption(
        instrumentKind,
        marketOptions.assetClass
    );
    return staticSymbolCache(
        [
            'peek:overall-v2',
            symbol,
            DEEPSEEK_V4_1_FLASH_MODEL,
            locale,
            marketDigest,
            ...(fundamentalAxis.skipFundamental === true
                ? ['skip-fundamental']
                : []),
        ],
        symbol,
        async () => {
            const data = await peekOverallAnalysisCache(
                symbol,
                companyName,
                DEFAULT_TIMEFRAME,
                DEEPSEEK_V4_1_FLASH_MODEL,
                false,
                undefined,
                undefined,
                locale,
                { ...marketOptions, ...fundamentalAxis }
            );
            if (data === null) return null;
            return {
                data,
                plain: await readStoredPlainText(data, symbol, locale),
            };
        },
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
