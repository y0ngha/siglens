import 'server-only';
import { changeReferenceOf, type Tier } from '@y0ngha/siglens-core';
import { DrizzleAnalysisHistoryRepository } from '@/entities/analysis/analysisHistoryRepository';
import { buildSymbolChanges } from '@/entities/chat-conversation/lib/buildSymbolChanges';
import { loadClosedDailyBars } from '@/entities/chat-conversation/server/closedDailyBars';
import type { ChatSymbolChanges } from '@/entities/chat-conversation/types';
import { marketProfileForAssetInfo } from '@/entities/ticker/lib/resolveMarketProfile';
import { getAssetInfoStatic } from '@/entities/ticker/server/getAssetInfoStatic';
import { sessionSpecFor } from '@/shared/api/market/sessionSpecFor';
import { getDatabaseClient } from '@/shared/db/client';
import {
    lastClosedSessionDate,
    sessionCloseUtcOnDate,
} from '@/shared/lib/marketSessionDate';

/** 계산 전체의 시간 상한(ms). 넘기면 줄을 그리지 않는다 — 분석 카드를 늦추지 않는다. */
export const CHANGES_SINCE_LAST_ANALYSIS_TIMEOUT_MS = 3_000;

export interface LoadChangesSinceLastAnalysisInput {
    /** 대문자로 정규화된 심볼. */
    symbol: string;
    /** 지금 화면에 있는 분석의 생성 시각(ISO). */
    analyzedAt: string;
    /** 호출자 등급 — 보이지 않는 가격대·계획은 비교에 쓰지 않는다. */
    tier: Tier;
}

/**
 * 분석 화면의 "지난 분석 이후 달라진 점". 지금 분석이 기대는 마지막 마감 세션(EOD 버퍼 없이, 분석 시각 기준) **앞선**
 * 세션에서 만들어진 같은 종목의 가장 최근 일봉 기술 분석을 기준으로 삼아, AI 대화의 "분석 이후 달라진 점"과 같은
 * 경로(`changeReferenceOf` → `buildSymbolChanges`)로 마감 일봉 사이의 변화를 읽는다. 판정은 전부 core다.
 *
 * 기준이 없거나 읽을 수 없거나, 변화 항목이 없거나(`same_session`·`too_old` 포함) 하면 `null`이다. 저장·갱신은 하지
 * 않는다. 던질 수 있다 — 호출 액션이 시간 상한과 로그를 맡는다.
 */
export async function loadChangesSinceLastAnalysis({
    symbol,
    analyzedAt,
    tier,
}: LoadChangesSinceLastAnalysisInput): Promise<ChatSymbolChanges | null> {
    const asset = await getAssetInfoStatic(symbol);
    const marketProfile = marketProfileForAssetInfo(asset);
    const session = sessionSpecFor(marketProfile);
    // 버퍼 0: 분석이 기대는 일봉(`closedAnchorIndexOf`)과 같은 세션 정의라, 같은 세션의 분석이 기준으로 뽑히지 않는다.
    // `lastClosedSessionCloseUtc`는 24시간 시장에서 마감이 아니라 그 날 00:00Z(봉 시가)를 줘 어제 분석이 빠진다.
    // 그래서 세션 날짜를 고른 뒤 `sessionCloseUtcOnDate`로 마감(24시간 시장은 다음 UTC 자정)을 구한다.
    const before = sessionCloseUtcOnDate(
        session,
        lastClosedSessionDate(session, new Date(analyzedAt), 0)
    );
    const earlier = await new DrizzleAnalysisHistoryRepository(
        getDatabaseClient().db
    ).findLatestBefore({ symbol, before });
    if (earlier === null) return null;
    const earlierAt = earlier.generatedAt.toISOString();
    // 저장된 결과는 등급 필터 전 값이다 — 호출자 등급 깊이를 core가 적용해 보이지 않는 가격대를 비교에서 뺀다.
    const reference = changeReferenceOf(
        earlier.result,
        { tier },
        { analyzedAt: earlierAt }
    );
    if (reference === null) return null;
    const { bars } = await loadClosedDailyBars(
        symbol,
        marketProfile,
        asset?.fmpSymbol
    );
    const result = buildSymbolChanges({
        symbol,
        marketProfile,
        analyzedAt: earlierAt,
        reference,
        session,
        bars,
    });
    return result !== null &&
        result.status === 'changes' &&
        result.items.length > 0
        ? result
        : null;
}
