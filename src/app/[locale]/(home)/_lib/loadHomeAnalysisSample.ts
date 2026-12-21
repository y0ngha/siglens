import 'server-only';
import {
    DEEPSEEK_V4_1_FLASH_MODEL,
    type ClusteredKeyLevels,
    type FilteredAnalysisResult,
} from '@y0ngha/siglens-core';
import { normalizeAnalysisResponse } from '@/entities/analysis/lib/normalizeAnalysisResponse';
import { peekAnalysisStatic } from '@/entities/analysis/server/peekAnalysisStaticCache';
import { firstSentence } from '@/entities/market-issue/lib/issueSummaries';
import { POPULAR_PREVIEW_GROUPS } from '@/features/ticker-search/lib/popularPreview';
import { isOfflineBuild } from '@/shared/api/offlineBuild';
import { DEFAULT_TIMEFRAME } from '@/shared/config/market';
import { benchmarkFor } from '@/shared/config/marketProfile/benchmark';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { Locale } from '@/shared/i18n/locales';
import { stripSnapshotMarkdown } from '@/shared/lib/stripSnapshotMarkdown';
import {
    buildConclusionModel,
    type ConclusionModel,
} from '@/widgets/analysis/utils/conclusionModel';
import { resolveLockedSections } from '@/widgets/analysis/utils/lockedSections';

/** 홈 "실제 분석 한 건" 블록이 그리는 값. 가격은 담지 않는다. */
export interface HomeAnalysisSample {
    readonly symbol: string;
    /**
     * 판정 한 줄(`TrendHeadline`)의 표시 모델. 추세가 있는 것만 온다. 저항·지지는 비워서 만든다 — 홈은 가격 행을
     * 그리지 않으므로 레벨 값이 화면이나 클라이언트 페이로드로 나가지 않게 한다.
     */
    readonly model: ConclusionModel & {
        readonly trend: NonNullable<ConclusionModel['trend']>;
    };
    /** 요약의 첫 문장(마크다운 기호를 걷어 낸 평문). 요약이 잠겼거나 비었으면 `null`. */
    readonly summary: string | null;
    /** 분석 시각(ISO). 없으면 `null`. */
    readonly analyzedAt: string | null;
}

const NO_KEY_LEVELS: ClusteredKeyLevels = { support: [], resistance: [] };

/** 미국 인기 종목 — 검색 빈 화면과 같은 목록의 순서다. */
const SAMPLE_SYMBOLS: readonly string[] =
    POPULAR_PREVIEW_GROUPS.find(group => group.labelKey === 'us')?.items ?? [];

async function peekSample(
    symbol: string,
    locale: Locale
): Promise<FilteredAnalysisResult | null> {
    try {
        // 인자는 차트 탭(`[symbol]/page.tsx`)과 같다 — 익명 방문자가 쓰는 키(기본 모델, 무료 등급, 같은 비교 지수)여야
        // 적중한다. `fmpSymbol`은 peek 캐시 키에 들어가지 않는다(`peekAnalysisStatic` JSDoc). 읽기 전용이라 새 분석을
        // 만들지 않는다.
        return await peekAnalysisStatic(
            symbol,
            DEFAULT_TIMEFRAME,
            undefined,
            DEEPSEEK_V4_1_FLASH_MODEL,
            locale,
            benchmarkFor('us-equity', symbol)?.symbol
        );
    } catch (error) {
        console.warn(
            `[home-analysis-sample] ${symbol} peek 실패 — 다음 종목으로 넘어간다`,
            redactDbErrorForLog(error)
        );
        return null;
    }
}

function toSample(
    symbol: string,
    cached: FilteredAnalysisResult
): HomeAnalysisSample | null {
    const analysis = normalizeAnalysisResponse(cached.result);
    const model = buildConclusionModel({
        analysis,
        keyLevels: NO_KEY_LEVELS,
        locked: resolveLockedSections(cached.lockedInfoDepth),
    });
    const { trend } = model;
    if (trend === null) return null;
    const summary = firstSentence(stripSnapshotMarkdown(analysis.summary));
    return {
        symbol,
        // 무효화 기준도 비운다. 무료 등급은 이미 잠가 보내지만, 등급 정책이 바뀌어도 홈이 가격을 싣지 않게 한다.
        model: { ...model, trend, invalidation: null, isPlanVoid: false },
        summary: summary === '' ? null : summary,
        analyzedAt: analysis.analyzedAt ?? null,
    };
}

/**
 * 홈 히어로 아래 "실제 분석 한 건". 미국 인기 종목을 순서대로 보고 캐시에 분석이 있는 첫 종목을 돌려준다.
 * 하나도 없으면 `null`이고 블록을 그리지 않는다.
 *
 * 캐시만 읽는다(`peekAnalysisStatic`, 6h `unstable_cache`). 홈 revalidate(1h)보다 길어 홈 재생성 주기를 낮추지
 * 않는다. 선택 보강이라 실패는 `null`로 흡수하고 revalidate도 그대로 둔다(`src/app/CLAUDE.md#AP-1`). 세 종목을
 * 함께 읽고 순서대로 고른다 — 차례로 기다리면 앞 종목이 비었을 때 ISR 렌더가 그만큼 길어진다.
 */
export async function loadHomeAnalysisSample(
    locale: Locale
): Promise<HomeAnalysisSample | null> {
    if (isOfflineBuild()) return null;
    const results = await Promise.all(
        SAMPLE_SYMBOLS.map(symbol => peekSample(symbol, locale))
    );
    const samples = SAMPLE_SYMBOLS.flatMap((symbol, index) => {
        const cached = results[index];
        const sample = cached ? toSample(symbol, cached) : null;
        return sample === null ? [] : [sample];
    });
    return samples[0] ?? null;
}
