import type {
    MarketArticleNarrative,
    MarketArticleVerification,
} from '@/entities/market-article/model';

/**
 * core `MarketWrapInput`(siglens-core `src/domain/marketWrap/types.ts`)와 **같은 모양을 siglens 쪽에서 따로 적은
 * 것**이다. core는 프로그램 끝에 한 번 릴리스하므로(plan 결정 #1) S1~S4는 그 타입 없이 컴파일돼야 한다.
 *
 * TODO(S5): core를 올리면 이 파일의 입력 타입을 core import로 바꾼다. `expectations`는 stage 1에서 쓰지
 * 않아 옮기지 않았다(선택 필드라 대입이 깨지지 않는다).
 */
export interface MarketWrapRow {
    readonly label: string;
    readonly value: string;
    readonly changePct: string | null;
    readonly note: string | null;
}

export interface MarketWrapReleasedEvent {
    readonly name: string;
    readonly actual: string;
    readonly estimate: string | null;
    readonly previous: string | null;
    readonly interpretation: string | null;
}

export interface MarketWrapScheduleItem {
    readonly label: string;
    readonly detail: string | null;
}

export interface MarketWrapNextSession {
    readonly dateLabel: string;
    readonly economic: readonly MarketWrapScheduleItem[];
    readonly earnings: readonly MarketWrapScheduleItem[];
    readonly exDividends: readonly MarketWrapScheduleItem[];
}

export interface MarketWrapArticle {
    readonly id: string;
    readonly publisher: string;
    readonly title: string;
    readonly summary: string;
}

export interface MarketWrapNewsDigest {
    readonly currentDriver: string;
    readonly keyEvents: readonly string[];
}

export interface MarketWrapInput {
    readonly dateLabel: string;
    readonly earlyClose: boolean;
    readonly indices: readonly MarketWrapRow[];
    readonly sectors: readonly MarketWrapRow[];
    readonly assets: readonly MarketWrapRow[];
    readonly treasury: readonly MarketWrapRow[];
    readonly releasedEvents: readonly MarketWrapReleasedEvent[];
    readonly nextSession: MarketWrapNextSession;
    readonly briefingSummary: string | null;
    readonly newsDigest: MarketWrapNewsDigest | null;
    readonly articles: readonly MarketWrapArticle[];
}

/** 작성기가 돌려주는 결과. S5의 `runMarketWrap` 결과를 이 모양으로 옮긴다. */
export interface ComposerResult {
    status: 'published' | 'data_only';
    /** `published`일 때만 값이 있다. */
    narrative: MarketArticleNarrative | null;
    /** 시도마다의 검사·검토 결과. 서술을 쓰지 않은 작성기는 빈 배열이다. */
    verification: Pick<MarketArticleVerification, 'attempts'>;
    /** 서술을 쓴 모델. 서술을 시도하지 않았으면 `null` — "서술을 시도하고도 못 썼다"와 구분하는 표식이다. */
    model: string | null;
    promptVersion: string | null;
}

/**
 * 서술 작성 솔기(seam). 공급자 오류는 던진다(호출부가 `failed`로 기록하고 다음 tick이 다시 시도한다).
 * 던지지 않고 돌려주는 `data_only`는 "검증을 통과하지 못해 표만 낸다"는 뜻이다.
 */
export type MarketWrapComposer = (
    input: MarketWrapInput
) => Promise<ComposerResult>;

/**
 * S4가 싣는 작성기: 서술 없이 표만 발행한다(`data_only`, noindex). core 릴리스 전에 크론을 먼저 배포해도 안전하게
 * 하려는 것이다 — LLM을 부르지 않는다. `model`이 `null`이라 "연속 data_only" 알림에서 빠진다.
 * S5가 core `runMarketWrap`을 감싼 작성기로 바꾼다.
 */
export const dataOnlyComposer: MarketWrapComposer = async () => ({
    status: 'data_only',
    narrative: null,
    verification: { attempts: [] },
    model: null,
    promptVersion: null,
});
