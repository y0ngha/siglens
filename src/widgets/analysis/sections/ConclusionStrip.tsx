'use client';

import type {
    AnalysisResponse,
    ClusteredKeyLevels,
    KrxTickTable,
    TierInfoDepth,
} from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
import { cn } from '@/shared/lib/cn';
import type { SeedRefreshNotice } from '../model/types';
import {
    buildConclusionModel,
    type ConclusionModel,
} from '../utils/conclusionModel';
import { resolveLockedSections } from '../utils/lockedSections';
import { resolveTrendDisplay } from '../utils/trendUtils';
import {
    ConclusionPriceRows,
    ConclusionRefreshNotice,
} from './AnalysisConclusionCard';
import { TrendHeadline } from './TrendHeadline';

/**
 * - `pending`: 결과가 곧 온다(자리표시).
 * - `empty`: 보여 줄 분석이 없다(입력 대기·오류). 추세 자리에 "아직 이 종목의 AI 분석이 없어요" 한 줄, 가격 세 줄은
 *   깜빡이지 않는 자리표시다. "없음"으로 적으면 이 종목에 가격대가 없다는 판정으로 읽힌다(서버 HTML에도 나간다).
 * - `ready`: 결과가 있다.
 */
export type ConclusionStripStatus = 'pending' | 'empty' | 'ready';

interface ConclusionStripProps {
    status: ConclusionStripStatus;
    analysis: AnalysisResponse;
    keyLevels: ClusteredKeyLevels;
    lockedInfoDepth?: readonly TierInfoDepth[];
    symbol: string;
    krxTickTable?: KrxTickTable;
    /** 캐시 seed를 뒤에서 갱신하는 중이면 잠긴 줄을 자리표시로 둔다(`AnalysisConclusionCard`의 같은 prop). */
    lockedPending?: boolean;
    /** 조용한 갱신의 한 줄 알림. 추세 줄 오른쪽에 붙는다(높이가 바뀌지 않는다). */
    refreshNotice?: SeedRefreshNotice | null;
    className?: string;
}

/** 상태별 그릴 값. 결과가 없으면(`pending`·`empty`) `null`이라 세 줄 모두 자리표시다. */
function stripModelOf(
    status: ConclusionStripStatus,
    analysis: AnalysisResponse,
    keyLevels: ClusteredKeyLevels,
    lockedInfoDepth: readonly TierInfoDepth[]
): ConclusionModel | null {
    if (status !== 'ready') return null;
    return buildConclusionModel({
        analysis,
        keyLevels,
        locked: resolveLockedSections(lockedInfoDepth),
    });
}

/**
 * 모바일 차트 탭 첫 화면의 판정 한 줄과 가격 세 줄 — 차트 위 본문에 놓인다(`ChartContent`, `md:hidden`).
 *
 * 차트 탭에 온 사람이 기대하는 것은 지금 이 종목이 어떤지다. 예전에는 같은 내용이 시트의 접힌 띠(`AnalysisPeekBar`)에
 * 한 줄로 끼어 있었다. 새 그림이 아니라 "한눈에 보기" 카드의 조각(`TrendHeadline`·`ConclusionPriceRows`)을 그대로 쓴다.
 *
 * 높이는 어떤 상태에서도 같다(`h-(--symbol-glance-h)`, 페이지가 첫 화면 높이에 그만큼 더한다): 추세 줄 `h-7`과 가격
 * 세 줄 `h-6`.
 *
 * 약세 결과로 세 번째 값이 없으면 줄을 빼지 않고 "없음"이다. 결과가 있을 때의 "없음"은 판정이다.
 *
 * 잠금 안내는 싣지 않는다. 안내는 시트의 카드가 맡고, 여기 붙이면 상태마다 높이가 달라진다.
 * 갱신 알림 줄은 보이기만 하고 읽어 주지 않는다(`live={false}`). 읽어 주는 쪽은 시트의 카드다.
 */
export function ConclusionStrip({
    status,
    analysis,
    keyLevels,
    lockedInfoDepth = [],
    symbol,
    krxTickTable = 'share',
    lockedPending = false,
    refreshNotice = null,
    className,
}: ConclusionStripProps) {
    const t = useTranslations('widgets.analysis.conclusion');
    const tLabel = useTranslations('shared.enumLabel');
    const tProgress = useTranslations('widgets.analysis.AnalysisProgress');
    const model = stripModelOf(status, analysis, keyLevels, lockedInfoDepth);
    const trendLabel =
        model === null
            ? null
            : (resolveTrendDisplay(model.trend, tLabel)?.label ?? null);

    return (
        // 이름 붙은 영역이 아니다 — 같은 내용의 "한눈에 보기" 카드(시트)가 영역 이름을 갖는다. 두 곳이 같은 이름의
        // 영역이면 랜드마크 목록에 같은 이름이 둘 뜬다.
        <div
            aria-busy={status === 'pending'}
            data-conclusion-strip={status}
            className={cn(
                'flex h-(--symbol-glance-h) shrink-0 flex-col justify-center overflow-hidden border-b border-secondary-700 px-4',
                className
            )}
        >
            <p className="flex h-7 items-center gap-2 text-lg font-semibold">
                {status === 'pending' && (
                    <span className="min-w-0 truncate text-secondary-300">
                        {tProgress('784c44')}
                    </span>
                )}
                {status === 'empty' && (
                    <span className="min-w-0 truncate text-base font-normal text-secondary-300">
                        {t('stripEmpty')}
                    </span>
                )}
                {status === 'ready' && (
                    <TrendHeadline model={model} trendLabel={trendLabel} />
                )}
                <ConclusionRefreshNotice
                    notice={refreshNotice}
                    className="ml-auto font-normal"
                    live={false}
                    compact
                />
            </p>
            <ConclusionPriceRows
                model={model}
                placeholderAnimated={status === 'pending'}
                showsInvalidation
                lockedPending={lockedPending}
                symbol={symbol}
                krxTickTable={krxTickTable}
                className="mt-1 gap-1"
            />
        </div>
    );
}
