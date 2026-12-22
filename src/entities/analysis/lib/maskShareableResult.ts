import {
    filterAnalysisResult,
    type AnalysisResponse,
    type FilteredAnalysisResult,
    type Tier,
    type TierConfig,
} from '@y0ngha/siglens-core';
import { isPlainRecord } from '@/shared/lib/isPlainRecord';

/**
 * `analysis_history.result`(회원 등급이 만든 행일 수 있는 원본 결과)를 보는 사람의 등급이 볼 수 있는 깊이로 거른다.
 *
 * 이력 행은 `unfilteredResult`를 그대로 저장해 진입가·손절가·목표가 같은 상위 등급 필드를 담고 있다. 프리웜
 * 스냅샷은 무료 등급으로 제출돼 core가 이미 거른 값을 저장하지만(`narrowTechnicalContent` JSDoc), 이력 행을
 * 화면·메일에 싣는 호출자는 그 보장이 없어 **같은 core 필터를 직접 거쳐야 한다**.
 *
 * 객체가 아니거나 필터가 던지면 `null` — 호출자는 그 행을 쓰지 않는다(걸러지지 않은 원본을 돌려주지 않는다).
 */
export function filterShareableResult(
    result: unknown,
    tier: Tier,
    config?: TierConfig
): FilteredAnalysisResult | null {
    if (!isPlainRecord(result)) return null;
    try {
        // safe: 이력 행은 `AnalysisResponse` 그대로 저장된다. 모양이 어긋나 필터가 던지면 아래에서 null로 떨어진다.
        return filterAnalysisResult(
            result as unknown as AnalysisResponse,
            tier,
            config
        );
    } catch {
        return null;
    }
}

/** 무료 등급 깊이로 거른 결과만. 공개 화면과 메일이 쓴다({@link filterShareableResult}). */
export function maskShareableResultToFree(result: unknown): unknown | null {
    return filterShareableResult(result, 'free')?.result ?? null;
}
