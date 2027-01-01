import 'server-only';
import { peekOverallAnalysisCache } from '@y0ngha/siglens-core';
import { readStoredPlainText } from '@/entities/analysis-plain/server/readStoredPlainText';
import { resolveCallerTier } from '@/entities/auth/server/resolveCallerTier';
import { resolvePeekMarketOptions } from '@/entities/market-expectations/api/resolvePeekMarketOptions';
import { loadStoredInstrumentProfile } from '@/entities/ticker/server/loadInstrumentProfile';
import { resolvePublicMarketProfile } from '@/entities/ticker/server/resolvePublicMarketProfile';
import { isE2E } from '@/shared/api/e2eEnv';
import { isValidTimeframe } from '@/shared/config/market';
import { getDescriptor } from '@/shared/config/marketProfile/registry';
import { isAdmissibleSymbolShape } from '@/shared/config/ticker';
import { isLocale } from '@/shared/i18n/locales';
import { resolveReasoning } from '@/shared/lib/byokGate';
import { logActionError } from '@/shared/lib/logActionError';
import { isRosterModelId } from '@/shared/lib/modelAvailability';
import { overallFundamentalAxisOption } from '../lib/overallFundamentalAxis';
import type { OverallPeekResponse } from '../lib/overallPeek';

/** 페이지가 허용하는 심볼의 최대 길이 — 형식 검사 전에 길이부터 본다(SERVER.md#SA-7). */
const SYMBOL_MAX_LENGTH = 16;

/** 저장된 분석이 없을 때의 응답. */
const MISS: OverallPeekResponse = { result: null, plain: null };

/** {@link peekOverallForCaller}의 입력. 클라이언트가 보낸 값이라 하나씩 검증한다. */
export interface PeekOverallInput {
    symbol: unknown;
    timeframe: unknown;
    modelId: unknown;
    reasoning: unknown;
    locale: unknown;
}

/**
 * 종합 탭이 마운트할 때 "저장된 종합 분석이 있는가"를 묻는 엿보기(`GET /api/analysis/overall-peek`가 부른다).
 * core `peekOverallAnalysisCache`로 저장된 분석을 찾고(Redis GET 한 번), 있으면 함께 저장된 쉬운 글을 읽는다
 * (`readStoredPlainText`, DB 읽기 한 번). 입력 조회(뉴스·옵션·재무·실적)도 생성도 없다. 캐시만 보는 SSE 요청(`cacheOnly`)은 core가 입력
 * 해시를 만들려고 그 입력을 전부 읽으므로 마운트마다 부르기엔 무겁다. 그 경로는 사용자가 누른 뒤에만 쓴다.
 *
 * Server Action이 아니라 GET 라우트로 노출하는 이유: Next는 한 클라이언트의 액션을 한 줄로 처리하는데,
 * 종합 탭은 마운트하자마자 뉴스 카드 보강 액션(로컬 실측 12~19초)을 보낸다. 액션으로 두면 엿보기가 그
 * 뒤에 줄을 서서 "찾는 중"이 그만큼 길어졌다(같은 이유의 선례: `api/analysis/model-availability`).
 *
 * 키는 쓰는 쪽(`runOverallAnalysisAction` → core `runOverallAnalysis`)과 같게 서버에서 정한다.
 * - tier는 세션으로 푼다. core가 tier로 봉 주기를 거르므로, 회원의 분봉 결과가 비회원 기본값 때문에
 *   `null`이 되지 않게 실제 tier를 넘긴다.
 * - 깊은 생각은 `resolveReasoning`으로 거른다(비회원·무료는 늘 끔). 쓰는 쪽과 같은 규칙이다.
 * - 펀드면 펀더멘털 축을 뺀 키를 읽는다(`overallFundamentalAxisOption`).
 * - 로케일·모델·봉 주기는 허용 목록으로 검증한다.
 *
 * **인증 없는 공개 경로라 아무 심볼이나 들어온다.** 그래서 심볼마다 Next 데이터 캐시 항목을 만들거나 공급자 조회와 이름
 * 번역(유료 모델 호출)을 시작하는 읽기(`getAssetInfoStatic`, `resolveMarketProfileStatic`)를 거치지 않는다. 시장은 형상과
 * 크립토 전체 목록으로(`resolvePublicMarketProfile`), 상품 종류는 저장된 이름(DB 읽기 한 번)과 이미 캐시된 상장 유형이나 ETF
 * 여부(Redis GET 한 번 이하)로 정한다(`loadStoredInstrumentProfile`).
 *
 * 한계: 미국 상장 펀드는 이름이 아직 저장되지 않았거나 이름이 펀드라고 말하지 않는데 ETF 여부가 캐시되지 않았으면, 한국 상장
 * 펀드는 상장 유형이 캐시되지 않았으면 펀드인 줄 모른다. 그때는 옵션 없는 키를 읽어 미스이거나, 종류를 모르고 만든 결과가
 * 나온다. 상장 유형과 ETF 여부는 분석을 만드는 경로가 먼저 캐시하지만, 이름은 뒤에서 번역에 성공해야 저장된다. 그래서 이름으로만
 * 펀드인 줄 아는 미국 상장은 이름이 저장될 때까지 방금 만든 결과도 여기서는 미스다. 화면은 받기 버튼을 보이고, 누르면 원래 캐시를
 * 읽는다.
 *
 * 엿보기 키는 "가장 최근 결과" 포인터라 지금 입력과 정확히 같은 결과라는 보장은 없다(SSR seed와 같다).
 *
 * 형식이 어긋나거나 미스·오류면 둘 다 `null`이다. 호출부는 분석이 `null`이면 "저장된 분석 없음"으로 보고 받기 버튼을
 * 보인다 — 엿보기가 실패했다고 오류 카드를 띄우지 않는다.
 */
export async function peekOverallForCaller({
    symbol,
    timeframe,
    modelId,
    reasoning,
    locale,
}: PeekOverallInput): Promise<OverallPeekResponse> {
    if (typeof symbol !== 'string' || symbol.length > SYMBOL_MAX_LENGTH)
        return MISS;
    const upper = symbol.toUpperCase();
    if (!isAdmissibleSymbolShape(upper)) return MISS;
    if (typeof timeframe !== 'string' || !isValidTimeframe(timeframe))
        return MISS;
    if (!isRosterModelId(modelId)) return MISS;
    if (typeof locale !== 'string' || !isLocale(locale)) return MISS;
    // E2E는 캐시 저장소가 없고, 받기 버튼에서 시작하는 기존 시나리오를 그대로 둔다.
    if (isE2E()) return MISS;
    try {
        const marketProfile = await resolvePublicMarketProfile(upper);
        const [tier, instrument, marketOptions] = await Promise.all([
            resolveCallerTier('peekOverallForCaller'),
            loadStoredInstrumentProfile(upper, marketProfile),
            // 시장을 넘기면 프로필 캐시(`getAssetInfoStatic`)를 읽지 않는다.
            resolvePeekMarketOptions(upper, marketProfile),
        ]);
        const result = await peekOverallAnalysisCache(
            upper,
            upper,
            timeframe,
            modelId,
            resolveReasoning(tier, reasoning === true),
            tier,
            undefined,
            locale,
            {
                ...marketOptions,
                ...overallFundamentalAxisOption(
                    instrument?.kind,
                    getDescriptor(marketProfile).assetClass
                ),
            }
        );
        if (result === null) return MISS;
        return {
            result,
            plain: await readStoredPlainText(result, upper, locale),
        };
    } catch (error) {
        logActionError('[peekOverallForCaller] degraded to null', error);
        return MISS;
    }
}
