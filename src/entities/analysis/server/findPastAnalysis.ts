import 'server-only';
import type {
    FilteredAnalysisResult,
    Tier,
    TierConfig,
} from '@y0ngha/siglens-core';
import { SNAPSHOT_MAX_AGE_MS } from '@/entities/seo-snapshot/model';
import { getDatabaseClient } from '@/shared/db/client';
import type { Locale } from '@/shared/i18n/locales';
import { DrizzleAnalysisHistoryRepository } from '../analysisHistoryRepository';
import { filterShareableResult } from '../lib/maskShareableResult';

/** {@link findPastAnalysis}의 입력. */
export interface FindPastAnalysisInput {
    symbol: string;
    /** 산문을 그대로 보여 주므로 이 로케일로 만든 행만 쓴다. */
    locale: Locale;
    tier: Tier;
    /** 비회원 하루 무료 공개처럼 등급의 깊이를 바꿔 거를 때. */
    tierConfig?: TierConfig;
}

/**
 * 새 분석이 오기 전에 먼저 보여 줄 지난 일봉 분석(맞춤 아닌 최신 행, 7일 이내)을 보는 사람의 등급으로 걸러 돌려준다.
 * 없으면 `null`, 읽지 못하면 던진다(호출자가 실패를 "없음"으로 캐시하지 않게). 생성은 하지 않는다. 분석 시각은 결과의 `analyzedAt`이 말한다.
 */
export async function findPastAnalysis({
    symbol,
    locale,
    tier,
    tierConfig,
}: FindPastAnalysisInput): Promise<FilteredAnalysisResult | null> {
    const upper = symbol.toUpperCase();
    const { db } = getDatabaseClient();
    const rows = await new DrizzleAnalysisHistoryRepository(
        db
    ).findLatestShareable({
        symbols: [upper],
        timeframe: '1Day',
        tab: 'technical',
        notBefore: new Date(Date.now() - SNAPSHOT_MAX_AGE_MS),
        locale,
        throwOnError: true,
    });
    const row = rows.get(upper);
    return row === undefined
        ? null
        : filterShareableResult(row.result, tier, tierConfig);
}
