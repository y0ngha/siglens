import 'server-only';
import { resolveCallerTier } from '@/entities/auth/server/resolveCallerTier';
import { isE2E } from '@/shared/api/e2eEnv';
import { isAdmissibleSymbolShape } from '@/shared/config/ticker';
import { logActionError } from '@/shared/lib/logActionError';
import { withTimeout } from '@/shared/lib/withTimeout';
import type { ChatSymbolChanges } from '../types';
import {
    CHANGES_SINCE_LAST_ANALYSIS_TIMEOUT_MS,
    loadChangesSinceLastAnalysis,
} from './loadChangesSinceLastAnalysis';

/** 심볼 길이 상한 — 형식 검사 전에 길이부터 본다(SERVER.md#SA-7). */
const SYMBOL_MAX_LENGTH = 16;
/** ISO 시각 문자열 길이 상한 — 파싱 전에 본다. */
const ANALYZED_AT_MAX_LENGTH = 40;

/** {@link peekChangesSinceForCaller}의 입력. 클라이언트가 보낸 값이라 하나씩 검증한다. */
export interface PeekChangesSinceInput {
    symbol: unknown;
    analyzedAt: unknown;
}

/**
 * 분석 카드의 "지난 분석 이후 달라진 점"(`GET /api/analysis/changes-since`). 종목과 지금 화면에 있는 분석의 생성 시각만
 * 받는다 — 비교 기준(앞선 세션의 분석)과 가격은 서버가 DB와 일봉에서 읽고, 호출자 등급은 세션으로 푼다(클라이언트가 보낸
 * 등급·가격은 없다). 아무것도 저장하지 않고 LLM도 부르지 않는다.
 *
 * 던지지 않는다: 형식이 틀렸거나 기준이 없거나 항목이 없거나 3초를 넘기거나 실패하면 `null`("줄을 그리지 않는다")이고,
 * 실패는 로그만 남긴다. 검증 순서는 타입, 길이, 형식이다.
 */
export async function peekChangesSinceForCaller({
    symbol,
    analyzedAt,
}: PeekChangesSinceInput): Promise<ChatSymbolChanges | null> {
    if (typeof symbol !== 'string' || symbol.length > SYMBOL_MAX_LENGTH)
        return null;
    if (
        typeof analyzedAt !== 'string' ||
        analyzedAt.length > ANALYZED_AT_MAX_LENGTH
    )
        return null;
    const upper = symbol.toUpperCase();
    if (!isAdmissibleSymbolShape(upper)) return null;
    const analyzedAtMs = Date.parse(analyzedAt);
    if (Number.isNaN(analyzedAtMs)) return null;
    // E2E는 DB·시세가 없다.
    if (isE2E()) return null;
    try {
        const tier = await resolveCallerTier('peekChangesSinceForCaller');
        return await withTimeout(
            loadChangesSinceLastAnalysis({
                symbol: upper,
                analyzedAt: new Date(analyzedAtMs).toISOString(),
                tier,
            }),
            CHANGES_SINCE_LAST_ANALYSIS_TIMEOUT_MS,
            null
        );
    } catch (error) {
        logActionError('[peekChangesSinceForCaller] failed', error);
        return null;
    }
}
