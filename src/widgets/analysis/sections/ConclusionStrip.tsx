'use client';

import type {
    AnalysisResponse,
    ClusteredKeyLevels,
    KrxTickTable,
    TierInfoDepth,
} from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
import { cn } from '@/shared/lib/cn';
import type { MeterState } from '@/shared/lib/funnel/funnelEvents';
import { useFunnelAnalysisSeen } from '../hooks/useFunnelAnalysisSeen';
import type { SeedRefreshNotice } from '../model/types';
import {
    buildConclusionModel,
    type ConclusionModel,
    hasLockedRow,
    hasPriceRow,
} from '../utils/conclusionModel';
import { resolveLockedSections } from '../utils/lockedSections';
import { conclusionPosition } from '../utils/priceRows';
import { resolveTrendDisplay } from '../utils/trendUtils';
import {
    ConclusionPriceRows,
    ConclusionRefreshNotice,
} from './AnalysisConclusionCard';
import { ConclusionHeadline } from './ConclusionHeadline';
import { LockedRowsNotice } from './LockedRowsNotice';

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
    /** 조용한 갱신의 한 줄 알림. 첫 줄 오른쪽에 붙는다(높이가 바뀌지 않는다). */
    refreshNotice?: SeedRefreshNotice | null;
    className?: string;
    /** 마지막 봉의 종가 — "지금" 줄(`ConclusionPriceRows`). */
    currentPrice?: number;
    /** 잠금 안내의 가입 링크 퍼널 이벤트에 싣는다. */
    meter?: MeterState | null;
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
 * 모바일 차트 탭 첫 화면의 판정 한 줄과 가격 줄 — 차트 위 본문에 놓인다(`ChartContent`, `md:hidden`).
 *
 * 차트 탭에 온 사람이 기대하는 것은 지금 이 종목이 어떤지다. 새 그림이 아니라 "한눈에 보기" 카드의 조각
 * (`ConclusionHeadline`·`ConclusionPriceRows`·`LockedRowsNotice`)을 그대로 쓴다.
 *
 * 높이는 어떤 상태에서도 같다(`h-(--symbol-glance-h)`): 첫 줄 `h-7`과 가격 네 줄 `h-6`.
 *
 * 약세 결과로 무효화 값이 없으면 줄을 빼지 않고 "없음"이다. 결과가 있을 때의 "없음"은 판정이다.
 *
 * 저항선과 지지선이 모두 잠긴 결과면 잠긴 줄 대신 이유 한 줄과 가입 링크를 둔다(같은 높이 안).
 * 갱신 알림 줄은 보이기만 하고 읽어 주지 않는다(`live={false}`). 읽어 주는 쪽은 분석 영역의 카드다.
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
    currentPrice,
    meter = null,
}: ConclusionStripProps) {
    const t = useTranslations('widgets.analysis.conclusion');
    const tLabel = useTranslations('shared.enumLabel');
    const tProgress = useTranslations('widgets.analysis.AnalysisProgress');
    const model = stripModelOf(status, analysis, keyLevels, lockedInfoDepth);
    const trendLabel =
        model === null
            ? null
            : (resolveTrendDisplay(model.trend, tLabel)?.label ?? null);
    const position = conclusionPosition(model, currentPrice);
    const showsLockedNotice =
        !lockedPending &&
        model?.resistance.kind === 'locked' &&
        model.support.kind === 'locked';
    // 카드와 같은 조건(`AnalysisConclusionCard`). 훅이 종목·날짜당 한 번만 보낸다.
    const seenRef = useFunnelAnalysisSeen(
        model !== null && !hasLockedRow(model) && hasPriceRow(model),
        symbol
    );

    return (
        // 이름 붙은 영역이 아니다 — 같은 내용의 "한눈에 보기" 카드(분석 영역)가 영역 이름을 갖는다. 두 곳이 같은 이름의
        // 영역이면 랜드마크 목록에 같은 이름이 둘 뜬다.
        <div
            aria-busy={status === 'pending'}
            data-conclusion-strip={status}
            className={cn(
                'flex h-(--symbol-glance-h) shrink-0 flex-col justify-center overflow-hidden border-b border-secondary-700 px-4',
                className
            )}
        >
            {/* 가장 긴 문장(일본어 "사이")이 360px 폰에서 잘리지 않게 아주 좁은 화면만 한 단계 줄인다. */}
            <p className="flex h-7 items-center gap-2 text-lg font-semibold max-[374px]:text-base">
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
                    <ConclusionHeadline
                        model={model}
                        trendLabel={trendLabel}
                        position={position}
                    />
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
                // 잠금 안내가 있으면 "없음" 줄은 뺀다. 안내가 두 줄로 감겨도 고정 높이를 넘지 않는다.
                showsInvalidation={
                    !showsLockedNotice || model.invalidation?.kind === 'price'
                }
                lockedPending={lockedPending}
                symbol={symbol}
                krxTickTable={krxTickTable}
                currentPrice={currentPrice}
                hideLocked={showsLockedNotice}
                showsTrendBadge={position !== null}
                listRef={seenRef}
                className="mt-1 gap-1"
            />
            {showsLockedNotice && (
                <LockedRowsNotice
                    meter={meter}
                    className="mt-1 flex flex-col gap-1"
                />
            )}
        </div>
    );
}
