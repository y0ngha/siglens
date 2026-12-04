'use client';

import type {
    AnalysisResponse,
    ClusteredKeyLevels,
    KrxTickTable,
    TierInfoDepth,
} from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
import {
    useId,
    useRef,
    type MouseEvent,
    type PointerEvent,
    type ReactNode,
} from 'react';
import { useResolvedLocale } from '@/shared/i18n/useResolvedLocale';
import { formatAnalysisPrice } from '@/shared/lib/analysisPriceFormat';
import { BUTTON_PRIMARY } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { PLACEHOLDER_ON_CARD } from '@/shared/lib/surfaceStyles';
import {
    buildConclusionModel,
    type ConclusionValue,
} from '../utils/conclusionModel';
import { resolveLockedSections } from '../utils/lockedSections';
import { resolveTrendDisplay } from '../utils/trendUtils';
import { TrendHeadline } from './AnalysisConclusionCard';

/**
 * 손가락이 이만큼 넘게 움직였으면 탭이 아니라 시트 드래그로 본다(px). 시트 본문을 끄는 손길도 이 바 위에서
 * 시작하는데, 마우스 포인터는 끌고 놓아도 같은 요소에서 `click`이 나므로 그 클릭을 "열기"로 읽지 않는다.
 */
const TAP_SLOP_PX = 8;

interface AnalysisPeekBarProps {
    /** `pending`: 결과가 아직 없다(분석 중). `ready`: 결과가 있다. */
    status: 'pending' | 'ready';
    analysis: AnalysisResponse;
    keyLevels: ClusteredKeyLevels;
    lockedInfoDepth?: readonly TierInfoDepth[];
    symbol: string;
    krxTickTable?: KrxTickTable;
    /** 시트를 끝까지 연다. */
    onOpen: () => void;
}

const LEVEL_COLOR = {
    resistance: 'text-ui-danger-text',
    support: 'text-ui-success-text',
} as const;

interface LevelProps {
    kind: keyof typeof LEVEL_COLOR;
    label: string;
    value: ConclusionValue | null;
    symbol: string;
    krxTickTable: KrxTickTable;
}

function Level({ kind, label, value, symbol, krxTickTable }: LevelProps) {
    const t = useTranslations('widgets.analysis.conclusion');
    const locale = useResolvedLocale();
    let text: ReactNode;
    if (value === null) {
        text = (
            <span
                aria-hidden
                className={cn(
                    PLACEHOLDER_ON_CARD,
                    'inline-block h-3 w-12 animate-pulse rounded align-middle motion-reduce:animate-none'
                )}
            />
        );
    } else if (value.kind === 'price') {
        text = (
            <span className={cn('font-medium', LEVEL_COLOR[kind])}>
                {formatAnalysisPrice(value.price, symbol, locale, {
                    krxTickTable,
                })}
            </span>
        );
    } else {
        text = (
            <span className="text-secondary-400">
                {value.kind === 'locked' ? t('locked') : t('none')}
            </span>
        );
    }
    return (
        <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <span className="text-secondary-400">{label}</span>
            {text}
        </span>
    );
}

/**
 * 모바일 차트 탭 시트의 PEEK 띠에 보이는 요약 바 — 추세, 저항, 지지 한 줄과 채움 "분석 전체 보기".
 *
 * 차트 탭에 온 사람이 기대하는 것은 분석 결과(추세와 가격대)다. 예전 PEEK 띠에는 "한눈에 보기" 카드의
 * 윗부분만 잘려 보여 무엇을 눌러야 분석을 다 볼 수 있는지 드러나지 않았다. 바 전체가 하나의 버튼이라 어디를
 * 눌러도 시트가 열리고, 안의 채움 모양이 그 행동의 이름을 보인다(버튼 안에 버튼을 두지 않는다).
 *
 * 시트가 HALF·FULL로 펼쳐지면 숨는다(`in-data-[sheet-expanded]:hidden`, `MobileAnalysisSheet`의
 * `data-sheet-expanded`). 펼친 시트에는 같은 내용의 "한눈에 보기" 카드가 바로 아래에 있다.
 *
 * 탭과 드래그를 가른다: 바 위에서 시작한 손길도 vaul 시트 드래그가 되므로, 누른 자리에서
 * `TAP_SLOP_PX`보다 멀리 움직인 뒤의 클릭은 버린다. 판정은 `pointerup`에서 끝내고 누른 자리는 그때 지운다.
 * 터치 드래그는 `click` 없이 `pointercancel`로 끝나므로 `pointercancel`·`lostpointercapture`에서도 지운다 —
 * 남겨 두면 다음 키보드 클릭이 드래그로 읽혀 삼켜진다. 키보드·스위치 클릭(`event.detail === 0`)은 좌표를 보지 않고 연다.
 *
 * 접근성 이름은 행동("분석 전체 보기")이고 요약(추세·저항·지지)은 설명(`aria-describedby`)이다 — 음성 제어가
 * 보이는 라벨로 찾을 수 있고, 스크린 리더는 행동을 먼저 읽는다.
 */
export function AnalysisPeekBar({
    status,
    analysis,
    keyLevels,
    lockedInfoDepth = [],
    symbol,
    krxTickTable = 'share',
    onOpen,
}: AnalysisPeekBarProps) {
    const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
    const draggedRef = useRef(false);
    const labelId = useId();
    const summaryId = useId();
    const t = useTranslations('widgets.analysis.peekBar');
    const tLabel = useTranslations('shared.enumLabel');
    const tProgress = useTranslations('widgets.analysis.AnalysisProgress');
    const isPending = status === 'pending';
    const model = isPending
        ? null
        : buildConclusionModel({
              analysis,
              keyLevels,
              locked: resolveLockedSections(lockedInfoDepth),
          });
    const trendLabel =
        model === null
            ? null
            : (resolveTrendDisplay(model.trend, tLabel)?.label ?? null);

    const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
        pointerStartRef.current = { x: event.clientX, y: event.clientY };
        draggedRef.current = false;
    };
    // 손을 뗀 자리에서 판정을 끝내고 누른 자리는 지운다 — 뒤따르는 `click`은 판정 결과(`draggedRef`)만 읽는다.
    const handlePointerUp = (event: PointerEvent<HTMLButtonElement>) => {
        const start = pointerStartRef.current;
        pointerStartRef.current = null;
        draggedRef.current =
            start !== null &&
            Math.hypot(event.clientX - start.x, event.clientY - start.y) >
                TAP_SLOP_PX;
    };
    // 터치 드래그는 `click` 없이 여기서 끝난다. 아무것도 남기지 않아야 다음 키보드 클릭이 삼켜지지 않는다.
    const resetPointer = () => {
        pointerStartRef.current = null;
        draggedRef.current = false;
    };
    const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
        const dragged = draggedRef.current;
        draggedRef.current = false;
        // `detail === 0`: 키보드·스위치 클릭. 포인터 판정과 무관하게 연다.
        if (event.detail !== 0 && dragged) return;
        onOpen();
    };

    return (
        <button
            type="button"
            data-analysis-peek={status}
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            onPointerCancel={resetPointer}
            onLostPointerCapture={resetPointer}
            onClick={handleClick}
            aria-labelledby={labelId}
            aria-describedby={summaryId}
            className="mb-3 flex w-full touch-manipulation items-center gap-3 rounded-lg text-left focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none in-data-[sheet-expanded]:hidden"
        >
            <span
                id={summaryId}
                className="flex min-w-0 flex-1 flex-col gap-0.5"
            >
                <span className="flex h-6 min-w-0 items-center text-base font-semibold">
                    {isPending ? (
                        <span className="min-w-0 truncate text-secondary-300">
                            {tProgress('784c44')}
                        </span>
                    ) : (
                        <TrendHeadline model={model} trendLabel={trendLabel} />
                    )}
                </span>
                <span className="flex min-w-0 flex-wrap items-center gap-x-3 text-xs tabular-nums">
                    <Level
                        kind="resistance"
                        label={t('resistance')}
                        value={model?.resistance ?? null}
                        symbol={symbol}
                        krxTickTable={krxTickTable}
                    />
                    <Level
                        kind="support"
                        label={t('support')}
                        value={model?.support ?? null}
                        symbol={symbol}
                        krxTickTable={krxTickTable}
                    />
                </span>
            </span>
            <span
                id={labelId}
                className={cn(
                    BUTTON_PRIMARY,
                    'h-10 shrink-0 px-3 text-sm whitespace-nowrap'
                )}
            >
                {t('open')}
            </span>
        </button>
    );
}
