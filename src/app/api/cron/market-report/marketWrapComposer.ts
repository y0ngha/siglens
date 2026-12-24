import type { MarketWrapSessionInput } from '@y0ngha/siglens-core';
import type {
    MarketArticleNarrative,
    MarketArticleVerification,
} from '@/entities/market-article/model';

/** 작성기가 돌려주는 결과. core `runMarketWrap` 결과(장 마감·장 시작 전 모두)를 이 모양으로 옮긴다(`coreMarketWrapComposer.ts`). */
export interface ComposerResult {
    status: 'published' | 'data_only';
    /** `published`일 때만 값이 있다. */
    narrative: MarketArticleNarrative | null;
    /** 시도마다의 검사·검토 결과. 서술을 쓰지 않은 작성기는 빈 배열이다. */
    verification: Pick<
        MarketArticleVerification,
        'attempts' | 'trimmed' | 'promptVersions'
    >;
    /** 서술을 쓴 모델. 서술을 시도하지 않았으면 `null` — "서술을 시도하고도 못 썼다"와 구분하는 표식이다. */
    model: string | null;
    promptVersion: string | null;
}

/**
 * 서술 작성 솔기(seam). 공급자 오류는 던진다(호출부가 `failed`로 기록하고 다음 tick이 다시 시도한다).
 * 던지지 않고 돌려주는 `data_only`는 "검증을 통과하지 못해 표만 낸다"는 뜻이다.
 */
export type MarketWrapComposer = (
    input: MarketWrapSessionInput,
    options?: ComposerOptions
) => Promise<ComposerResult>;

export interface ComposerOptions {
    /** 크론 데드라인이 지나면 진행 중인 모델 호출을 끊는다. 끊기면 공급자 오류와 같이 던진다. */
    signal?: AbortSignal;
}

/**
 * S4가 싣는 작성기: 서술 없이 표만 발행한다(`data_only`, noindex). core 릴리스 전에 크론을 먼저 배포해도 안전하게
 * 하려는 것이다 — LLM을 부르지 않는다. `model`이 `null`이라 "연속 data_only" 알림에서 빠진다.
 * 킬 스위치(`MARKET_REPORT_NARRATIVE_ENABLED`)가 꺼졌을 때의
 * 작성기이기도 하다.
 */
export const dataOnlyComposer: MarketWrapComposer = async () => ({
    status: 'data_only',
    narrative: null,
    verification: { attempts: [] },
    model: null,
    promptVersion: null,
});
