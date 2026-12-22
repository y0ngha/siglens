'use client';

import type {
    AnalysisResponse,
    ClusteredKeyLevels,
    KrxTickTable,
    Timeframe,
    TierInfoDepth,
} from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
/**
 * "한눈에 보기" 카드 — 분석 패널 맨 위에서 지금 가격의 자리와 추세, 저항선·지지선·흐름이 깨지는 가격(매수 계획의 손절)만 보여 준다.
 *
 * 진입가·목표가·진입 판단은 싣지 않는다. 잠긴 값은 행에 "회원 전용"으로 적고, 그 바로 아래에 이유 한 줄
 * ("비회원은 하루 한 종목까지 볼 수 있어요.")과 테두리 링크 "가입하고 가격대 보기"를 둔다. 잠긴 행을 본 사람이
 * 기대하는 것은 그 값을 여는 방법이라, 패널 맨 아래의 `LockedDetailCard`까지 내려가지 않아도 되게 한다.
 *
 * 높이는 어떤 상태에서도 같다: 제목 줄, 헤드라인 `h-7`, 세 행 `h-6`, 같은 면책 문장. 로딩·잠금·
 * 채워진 상태가 서로 바뀌어도(오늘의 무료 공개가 스트림으로 도착하는 순간 포함) 아래 내용이
 * 움직이지 않는다. 면책 문장은 모든 상태에서 같은 글이라 높이가 상태에 따라 달라지지 않으므로
 * 줄 수를 잘라 내지 않고 두 줄 높이만 최소로 잡는다.
 *
 * `pending`은 "지금 보여 줄 실제 결과가 없다"는 뜻이다. 분석이 도는 동안 `analysis`는 무료(비회원)
 * 시드로 되돌아가 레벨·손절이 비어 있으므로, 그 값으로 그리면 회원에게 "없음"이나 "회원 전용"이
 * 깜빡인다. 호출부(`ChartContent`)가 결과 없이 분석 중이면 `pending`을 넘긴다.
 *
 * 첫 분석이 오류로 끝나면 `pending` 카드가 사라져 아래 내용이 카드 높이만큼(약 249px) 올라온다.
 * 오류일 때만 생기는 움직임이라 받아들인다 — 값이 없는 행을 지어내 카드를 남기지 않는다.
 *
 * 상위 시간대·시장 배경 줄(`useAnalysisContextLines`)은 이 규칙의 예외다. 결과에 두 필드 중 하나라도 있을 때만 가격 행 아래에
 * 한 블록으로 붙고(옛 결과·크립토의 시장 줄은 없다), 줄 수만큼 카드가 길어진다. 이 줄들은 가격 행과 **같은
 * `analysis` prop에서 같은 렌더로** 나온다(별도 조회가 아니다). 그래서 결과가 도착해 `ready`가 되는 그 커밋에서
 * 가격 행과 함께 한 번만 높이가 바뀌고, 결과를 이미 보여 준 카드가 뒤늦게 다시 움직이지 않는다. 자리를 미리 잡지
 * 않는 것은 없는 결과(옛 항목·크립토)에 빈 줄을 남기지 않기 위해서다. 레이아웃 안정성 규칙: `DESIGN.md#DS-5`.
 *
 * 잠금 안내 블록도 같은 예외다. 결과에 잠긴 행이 있을 때만 붙고, 다시 `pending`이 되면 마지막으로 그린 결과의
 * 판단을 유지한다(`useLastShown`). 오늘의 무료 공개가 도착해 행이 채워지는 `ready` 커밋에서 한 번 줄어든다.
 *
 * 흐름이 깨지는 가격 행도 같은 예외다. 추세가 약세면 그 행을 그리지 않는다 — 값이 매수 계획의 손절이라 약세 판단의
 * 무효화가 아니기 때문이다(`conclusionModel`). 첫 로딩은 세 행 자리표시줄이고, 약세 결과가 오는 `ready` 커밋에서
 * 위 줄들과 함께 한 번만 줄어든다. 같은 카드가 다시 `pending`이 되면(재분석·tier 확정 재시작·모델/보유 변경)
 * 마지막으로 그린 결과의 행 수를 유지하므로, 약세 종목을 재분석해도 카드가 늘었다 줄지 않는다. 새 결과의 추세가
 * 바뀌면 그 `ready` 커밋에서 한 번 바뀐다.
 *
 * 서버가 그린 캐시 seed를 뒤에서 갱신하는 동안(`lockedPending`)에는 seed의 잠긴 행만 자리표시이고 추세와 열린 값은
 * seed 그대로다. 잠금 안내도 같은 높이의 자리표시라, 비회원 결과가 오면 높이 그대로 안내가 들어서고 회원 결과가 오면
 * 한 번 줄어든다(받아들이는 움직임). 갱신 중 한 줄 알림(`refreshNotice`)은 제목 아래 줄의 분석 시각 자리를 쓴다.
 *
 * "지난 분석 이후 달라진 점" 줄(`ChangesSinceLastAnalysis`)도 같은 예외다. 일봉에서 서버가 변화 항목이 있다고 답할 때만 카드 맨 아래(면책
 * 문장 뒤)에 붙는다. 맨 아래라 도착해도 그 위 내용은 움직이지 않고, 카드만 줄 수만큼 길어진다.
 *
 * 패널 카드(`AnalysisPanel`) 안이 아니라 형제로 놓인다 — 카드 면 위에 카드 면을 겹치지 않는다
 * (`DESIGN.md#DS-17`).
 */
import { type Ref, useId } from 'react';
import { useResolvedLocale } from '@/shared/i18n/useResolvedLocale';
import { formatAnalysisPrice } from '@/shared/lib/analysisPriceFormat';
import { cn } from '@/shared/lib/cn';
import { formatAnalyzedAt } from '@/shared/lib/formatAnalyzedAt';
import type { MeterState } from '@/shared/lib/funnel/funnelEvents';
import { PLACEHOLDER_ON_CARD } from '@/shared/lib/surfaceStyles';
import { LABEL_GROUP } from '@/shared/lib/typographyStyles';
import { InfoTooltip } from '@/shared/ui/InfoTooltip';
import { useAnalysisContextLines } from '../hooks/useAnalysisContextLines';
import { useFunnelAnalysisSeen } from '../hooks/useFunnelAnalysisSeen';
import { useLastShown } from '../hooks/useLastShown';
import type { SeedRefreshNotice } from '../model/types';
import { TrendBadge } from '../ui/TrendBadge';
import {
    buildConclusionModel,
    type ConclusionModel,
    type ConclusionValue,
    hasLockedRow,
    hasPriceRow,
} from '../utils/conclusionModel';
import { resolveLockedSections } from '../utils/lockedSections';
import {
    conclusionPosition,
    orderPriceRows,
    priceDistance,
    type PriceRowKey,
} from '../utils/priceRows';
import { resolveTrendDisplay } from '../utils/trendUtils';
import { ChangesSinceLastAnalysis } from './ChangesSinceLastAnalysis';
import { ConclusionHeadline } from './ConclusionHeadline';
import { LockedRowsNotice } from './LockedRowsNotice';

interface AnalysisConclusionCardProps {
    /** `pending`: 첫 분석이 도착하기 전(자리만 잡는다). `ready`: 분석 결과가 있다. */
    status: 'pending' | 'ready';
    /**
     * 서버가 그린 캐시 seed를 뒤에서 갱신하는 중인가(`useAnalysis`의 `isSeedRefreshing`). 참이면 잠긴 줄만
     * "회원 전용" 대신 자리표시로 두고, 잠금 안내도 같은 높이의 자리표시로 둔다 — seed는 늘 무료 등급이라 회원
     * 결과나 오늘의 무료 공개가 오면 값이 된다. 추세와 열린 값은 seed 그대로 보인다.
     */
    lockedPending?: boolean;
    /** 조용한 갱신의 한 줄 알림. 제목 줄의 분석 시각 자리에 대신 보인다(높이가 바뀌지 않는다). */
    refreshNotice?: SeedRefreshNotice | null;
    analysis: AnalysisResponse;
    keyLevels: ClusteredKeyLevels;
    lockedInfoDepth?: readonly TierInfoDepth[];
    symbol: string;
    /** KRX 호가표(주식/ETF). 한국 종목의 가격 표기에만 쓰인다. 생략하면 'share'. */
    krxTickTable?: KrxTickTable;
    /** 비회원 하루 무료 공개 미터. 소진(`exhausted`)이면 가입 링크 클릭을 소진 상태로 센다. */
    meter?: MeterState | null;
    /**
     * 보는 사람이 비회원으로 확정됐는가. 참이면 `pending` 동안에도 잠금 안내 자리를 잡아 둔다 — 비회원 결과는
     * 대개 잠긴 행이라, 자리 없이 기다리다 결과가 오면 카드가 안내 높이만큼 늘어 아래 내용이 밀린다.
     * 오늘의 무료 공개 종목이면 결과가 와서 행이 채워지는 커밋에서 한 번 줄어든다(받아들이는 움직임).
     */
    reserveLockedNotice?: boolean;
    /**
     * 보고 있는 봉 주기. `1Day`일 때만 맨 아래에 "지난 분석 이후 달라진 점" 줄을 읽어 붙인다(`ChangesSinceLastAnalysis`).
     * 생략하면 그 줄을 읽지 않는다.
     */
    timeframe?: Timeframe;
    /** 마지막 봉의 종가. 주면 "지금" 줄이 생기고 가격 줄이 높은 값부터 놓인다(`ConclusionPriceRows`). */
    currentPrice?: number;
    /**
     * 모바일에서는 차트 위 판정 띠(`ConclusionStrip`)가 추세·가격·잠금 안내를 이미 보인다. 참이면 그 조각들을
     * 좁은 화면에서 숨기고(`max-md:hidden`), 남는 제목과 분석 시각을 한 줄에 둔다. 띠가 갱신 알림도 보이므로 여기 알림은
     * 읽어 주기만 한다.
     */
    summaryShownAbove?: boolean;
}

/** 로딩 중에는 값이 쓰이지 않는다(자리표시줄이 대신 그려진다). */
const NONE: ConclusionValue = { kind: 'none' };

const SKELETON = cn(
    PLACEHOLDER_ON_CARD,
    'animate-pulse rounded motion-reduce:animate-none'
);

/** 곧 올 값이 없는 자리(보여 줄 분석이 없음) — 같은 크기지만 깜빡이지 않아 "불러오는 중"으로 읽히지 않는다. */
const IDLE_PLACEHOLDER = cn(PLACEHOLDER_ON_CARD, 'rounded');

/** 가격 행 값 색. 저항·지지는 `KeyLevelsSection`과 같다. */
const PRICE_COLOR = {
    resistance: 'text-ui-danger-text',
    support: 'text-ui-success-text',
    invalidation: 'text-secondary-100',
} as const;

type RowKind = keyof typeof PRICE_COLOR;

interface RowValueProps {
    kind: RowKind;
    value: ConclusionValue;
    isPending: boolean;
    /** 자리표시를 깜빡이게 할지. 값이 곧 오는 로딩이면 참, 보여 줄 분석이 없는 자리면 거짓이다. */
    animated: boolean;
    symbol: string;
    krxTickTable: KrxTickTable;
    /** 이미 내려간 상태의 배지. 흐름이 깨지는 가격 행에서만 쓴다. */
    voidLabel?: string;
    voidDescription?: string;
    lockedLabel: string;
    noneLabel: string;
    /** 현재가에서의 거리("3.1% 위"). 가격 값 뒤에 흐리게 붙는다. */
    distanceLabel?: string;
}

function RowValue({
    kind,
    value,
    isPending,
    animated,
    symbol,
    krxTickTable,
    voidLabel,
    voidDescription,
    lockedLabel,
    noneLabel,
    distanceLabel,
}: RowValueProps) {
    const locale = useResolvedLocale();

    if (isPending) {
        return (
            <span
                aria-hidden
                className={cn(
                    animated ? SKELETON : IDLE_PLACEHOLDER,
                    'h-4 w-16'
                )}
            />
        );
    }
    if (value.kind === 'locked' || value.kind === 'none') {
        return (
            <span className="font-normal text-secondary-400">
                {value.kind === 'locked' ? lockedLabel : noneLabel}
            </span>
        );
    }
    return (
        <>
            <span className={cn('font-medium tabular-nums', PRICE_COLOR[kind])}>
                {formatAnalysisPrice(value.price, symbol, locale, {
                    krxTickTable,
                })}
            </span>
            {distanceLabel !== undefined && (
                <span className="text-xs text-secondary-400 tabular-nums">
                    {distanceLabel}
                </span>
            )}
            {voidLabel !== undefined && voidDescription !== undefined && (
                <span className="shrink-0 rounded border border-ui-danger/30 bg-ui-danger/10 px-1 text-xs whitespace-nowrap text-ui-danger-text">
                    <span aria-hidden>{voidLabel}</span>
                    <span className="sr-only">{voidDescription}</span>
                </span>
            )}
        </>
    );
}

/**
 * 흐름이 깨지는 가격 행을 그릴지. 약세 판단이면 그리지 않는다 — 그 값은 매수 계획의 손절이라 약세 판단의 무효화가 아니다
 * (`conclusionModel`). 로딩 중(`model === null`)에는 결과를 모르므로 마지막으로 그린 결과의 판단을 그대로 둔다:
 * 약세 결과를 재분석할 때 카드가 세 행으로 늘었다가 두 행으로 줄지 않게 한다. 결과를 그린 적이 없으면 그린다.
 * 이전 값은 렌더 중 비교로 맞춘다(`REACT.md#EF-1`).
 */
function useShowsInvalidationRow(model: ConclusionModel | null): boolean {
    return useLastShown(
        model === null ? null : model.invalidation !== null,
        true
    );
}

const LOCKED_NOTICE_CLASS =
    'mt-3 flex flex-col gap-2 border-t border-secondary-700 pt-3';

/** 잠금 안내와 같은 높이의 자리표시(`pending` 동안). */
function LockedRowsNoticePlaceholder({ className }: { className?: string }) {
    return (
        <div
            aria-hidden
            data-conclusion-locked-pending
            className={cn(LOCKED_NOTICE_CLASS, className)}
        >
            <span className={cn(SKELETON, 'h-4 w-48')} />
            <span className={cn(SKELETON, 'h-11 w-full rounded-lg')} />
        </div>
    );
}

interface ConclusionRefreshNoticeProps {
    notice: SeedRefreshNotice | null;
    className?: string;
    /**
     * 바뀐 글을 화면 읽기 프로그램에 알릴지(기본 참). 모바일은 본문 띠와 분석 영역의 카드가 함께 마운트되므로 한쪽(띠)은
     * 거짓으로 두어 같은 알림이 두 번 읽히지 않게 한다.
     */
    live?: boolean;
    /**
     * 좁은 한 줄(모바일 판정 띠의 추세 머리말 옆)용 짧은 문구를 쓸지. 받는 중에만 다르고, 방금 바꿨다는 글은 같다.
     */
    compact?: boolean;
}

/**
 * 조용한 갱신의 한 줄("새로 분석 중이에요. 지금은 지난 분석이에요"·"방금 새로 분석했어요"). 받는 중 문구는 지금 보이는
 * 내용이 지난 분석이라는 말을 함께 한다. `truncate`는 문구가 이 폭에 들도록 짧게 쓴다는 전제 위의 마지막 보루일 뿐이다(문구 길이는
 * 테스트가 지킨다). 알림이 없어도 빈 영역으로 늘 렌더한다 —
 * `aria-live` 영역은 내용이 바뀌기 전에 DOM에 있어야 바뀐 글이 읽힌다.
 */
export function ConclusionRefreshNotice({
    notice,
    className,
    live = true,
    compact = false,
}: ConclusionRefreshNoticeProps) {
    const t = useTranslations('widgets.analysis.conclusion');
    const texts: Record<SeedRefreshNotice, string> = {
        receiving: compact ? t('stripRefreshing') : t('refreshing'),
        replaced: t('refreshed'),
    };
    const text = notice === null ? null : texts[notice];
    return (
        <span
            aria-live={live ? 'polite' : 'off'}
            className={cn(
                'min-w-0 truncate text-xs text-secondary-300',
                className
            )}
        >
            {text}
        </span>
    );
}

interface ConclusionPriceRowsProps {
    /** 그릴 값. `null`이면 세 줄 모두 자리표시다(결과가 아직 없거나, 보여 줄 분석이 없다). */
    model: ConclusionModel | null;
    /**
     * 자리표시를 깜빡이게 할지(기본 참). 보여 줄 분석이 없는 자리(입력 대기·오류)는 거짓이다 — "없음"으로 적으면
     * 이 종목에 가격대가 없다는 판정으로 읽히고, 깜빡이면 곧 값이 오는 것으로 읽힌다.
     */
    placeholderAnimated?: boolean;
    /** 세 번째 줄(흐름이 깨지는 가격)을 그릴지. 거짓이면 줄 자체가 없다. */
    showsInvalidation: boolean;
    /** 잠긴 줄을 "회원 전용" 대신 자리표시로 둔다(캐시 seed를 뒤에서 갱신하는 중). */
    lockedPending: boolean;
    symbol: string;
    krxTickTable: KrxTickTable;
    /** `<dl>`의 바깥 여백·구분선. 줄 높이(`h-6`)와 줄 사이 간격은 여기서 정한다. */
    className: string;
    /** 가격 줄 묶음이 보였는지 재는 ref(`useFunnelAnalysisSeen`). */
    listRef?: Ref<HTMLDListElement>;
    /** 마지막 봉의 종가. 주면 "지금" 줄이 생기고, 가격이 있는 줄은 높은 값부터 놓이며 현재가와의 거리를 적는다. */
    currentPrice?: number;
    /** 참이면 "회원 전용" 줄을 그리지 않는다(판정 띠가 그 자리에 잠금 안내를 둔다). */
    hideLocked?: boolean;
    /** 첫 줄이 지금 가격의 자리를 말할 때 참 — 추세는 "지금" 줄의 배지가 말한다(`ConclusionHeadline`). */
    showsTrendBadge?: boolean;
}

/**
 * 저항선, (현재가,) 지지선, 흐름이 깨지는 가격 줄. 카드와 모바일 첫 화면의 요약 띠(`ConclusionStrip`)가 같은 조각을 쓴다.
 * 줄마다 `h-6`이라 값·잠금·자리표시가 서로 바뀌어도 높이가 같다. 세 번째 줄의 값이 없으면(약세 결과) "없음"이다 —
 * 줄을 뺄지는 호출부가 `showsInvalidation`으로 정한다.
 */
export function ConclusionPriceRows({
    model,
    placeholderAnimated = true,
    showsInvalidation,
    lockedPending,
    symbol,
    krxTickTable,
    className,
    listRef,
    currentPrice,
    hideLocked = false,
    showsTrendBadge = false,
}: ConclusionPriceRowsProps) {
    const t = useTranslations('widgets.analysis.conclusion');
    const isPlanVoid = model?.isPlanVoid === true;
    const voidLabel = isPlanVoid ? t('planVoid') : undefined;
    const voidDescription = isPlanVoid ? t('planVoidDescription') : undefined;
    const lockedLabel = t('locked');
    const noneLabel = t('none');
    // 값이 정해지지 않은 줄 — 결과가 없거나, 잠긴 줄이 곧 회원 값·무료 공개 값으로 바뀔 수 있을 때.
    const isRowPending = (value: ConclusionValue): boolean =>
        model === null || (lockedPending && value.kind === 'locked');
    const resistance = model?.resistance ?? NONE;
    const support = model?.support ?? NONE;
    const invalidation = model?.invalidation ?? NONE;
    const rowProps = {
        symbol,
        krxTickTable,
        lockedLabel,
        noneLabel,
        animated: placeholderAnimated,
    };

    const locale = useResolvedLocale();
    const values: Record<Exclude<PriceRowKey, 'current'>, ConclusionValue> = {
        resistance,
        support,
        invalidation,
    };
    const visiblePriceOf = (key: PriceRowKey): number | null => {
        if (key === 'current') return currentPrice ?? null;
        const value = values[key];
        return value.kind === 'price' ? value.price : null;
    };
    const slots: readonly PriceRowKey[] = [
        'resistance',
        ...(currentPrice === undefined ? [] : (['current'] as const)),
        'support',
        ...(showsInvalidation ? (['invalidation'] as const) : []),
    ];
    const shown = slots.filter(
        key => !hideLocked || key === 'current' || values[key].kind !== 'locked'
    );
    const ordered =
        currentPrice === undefined
            ? shown
            : orderPriceRows(
                  shown.map(key => ({ key, price: visiblePriceOf(key) }))
              );
    const distanceLabelOf = (value: ConclusionValue): string | undefined => {
        if (currentPrice === undefined || value.kind !== 'price') {
            return undefined;
        }
        const distance = priceDistance(value.price, currentPrice);
        if (distance === null) return undefined;
        return distance.direction === 'above'
            ? t('above', { v0: distance.percent })
            : t('below', { v0: distance.percent });
    };

    const renderRow = (key: PriceRowKey) => {
        if (key === 'current') {
            if (currentPrice === undefined) return null;
            return (
                <div
                    key={key}
                    className="flex h-6 items-center justify-between gap-2 font-semibold text-secondary-50"
                >
                    <dt className="flex min-w-0 items-center gap-2">
                        {/* 뒤의 공백은 화면에 그려지지 않는다 — 읽어 줄 때 "지금"과 추세가 붙지 않게 한다. */}
                        <span className="shrink-0">{t('current')}</span>{' '}
                        {showsTrendBadge && (
                            // 분석 패널은 240px까지 좁아진다. 가격은 그대로 두고 배지가 줄어든다.
                            <TrendBadge
                                trend={model?.trend}
                                asCurrentTrend
                                className="min-w-0 truncate"
                            />
                        )}
                    </dt>
                    <dd className="shrink-0 whitespace-nowrap tabular-nums">
                        {formatAnalysisPrice(currentPrice, symbol, locale, {
                            krxTickTable,
                        })}
                    </dd>
                </div>
            );
        }
        const value = values[key];
        const showsVoid = key === 'invalidation' && voidLabel !== undefined;
        return (
            <div
                key={key}
                className="flex h-6 items-center justify-between gap-2"
            >
                {key === 'invalidation' ? (
                    <dt className="flex min-w-0 items-center text-secondary-400">
                        {/* 좁은 폭(패널 최소 240px)에서 줄어드는 것은 라벨뿐이다. ⓘ 버튼은
                            `shrink-0`이라 가격·배지 밑으로 들어가지 않고 항상 눌린다. 라벨은 줄임표로
                            잘리며, 최악(원화 가격 + 이탈 배지)에서도 두세 글자는 남는다. */}
                        <span className="min-w-0 truncate">
                            {t('invalidation')}
                        </span>
                        <InfoTooltip
                            label={t('invalidationHelpLabel')}
                            className="shrink-0"
                        >
                            <p className="text-secondary-300">
                                {t('invalidationHelp')}
                            </p>
                            {voidDescription !== undefined && (
                                <p className="mt-1 text-secondary-300">
                                    {voidDescription}
                                </p>
                            )}
                        </InfoTooltip>
                    </dt>
                ) : (
                    <dt className="min-w-0 truncate text-secondary-400">
                        {t(key)}
                    </dt>
                )}
                <dd className="flex shrink-0 items-center gap-2 whitespace-nowrap">
                    <RowValue
                        {...rowProps}
                        kind={key}
                        value={value}
                        isPending={isRowPending(value)}
                        voidLabel={showsVoid ? voidLabel : undefined}
                        voidDescription={
                            showsVoid ? voidDescription : undefined
                        }
                        distanceLabel={
                            showsVoid ? undefined : distanceLabelOf(value)
                        }
                    />
                </dd>
            </div>
        );
    };

    return (
        <dl ref={listRef} className={cn('flex flex-col text-sm', className)}>
            {ordered.map(renderRow)}
        </dl>
    );
}

export function AnalysisConclusionCard({
    status,
    analysis,
    keyLevels,
    lockedInfoDepth = [],
    symbol,
    krxTickTable = 'share',
    meter = null,
    reserveLockedNotice = false,
    lockedPending = false,
    refreshNotice = null,
    timeframe,
    currentPrice,
    summaryShownAbove = false,
}: AnalysisConclusionCardProps) {
    const hiddenOnMobile = summaryShownAbove ? 'max-md:hidden' : undefined;
    const t = useTranslations('widgets.analysis.conclusion');
    const tLabel = useTranslations('shared.enumLabel');
    const tProgress = useTranslations('widgets.analysis.AnalysisProgress');
    const headingId = useId();
    const isPending = status === 'pending';
    const contextLines = useAnalysisContextLines(analysis, symbol);

    const model = isPending
        ? null
        : buildConclusionModel({
              analysis,
              keyLevels,
              locked: resolveLockedSections(lockedInfoDepth),
          });
    const trendDisplay =
        model === null ? null : resolveTrendDisplay(model.trend, tLabel);
    const position = conclusionPosition(model, currentPrice);
    // 분석 시각은 결과가 있을 때만 — 없으면 자리만 비워 둔다(제목 줄 높이는 같다). 조용한 갱신의 한 줄이 있으면
    // 그 자리를 그 줄이 쓴다(제목 아래 줄).
    const analyzedAt =
        isPending || !analysis.analyzedAt || refreshNotice !== null
            ? undefined
            : analysis.analyzedAt;
    // 로딩 중 머리말은 막대 대신 글자다 — 카드만 보이는 자리에서도
    // "분석이 돌고 있다"는 사실이 읽힌다. 높이는 막대와 같은 `h-7` 줄이 잡는다.
    const headline = isPending ? (
        <span className="min-w-0 truncate text-secondary-300">
            {tProgress('784c44')}
        </span>
    ) : (
        <ConclusionHeadline
            model={model}
            trendLabel={trendDisplay?.label ?? null}
            position={position}
        />
    );
    const showsInvalidation = useShowsInvalidationRow(model);
    const showsLockedNotice = useLastShown(
        model === null ? null : hasLockedRow(model),
        false
    );
    // 아하의 조작적 정의: 결과가 있고(`ready`), 잠금 안내가 없고, 가격 값인 행이 있는 가격 줄 묶음이 사람에게 보였다.
    // 잠긴 카드는 세지 않는다. 화면에 보였는지와 사람인지는 훅이 본다.
    const seenRef = useFunnelAnalysisSeen(
        model !== null && !showsLockedNotice && hasPriceRow(model),
        symbol
    );

    return (
        <section
            aria-labelledby={headingId}
            aria-busy={isPending}
            data-analysis-conclusion={status}
            className="flex flex-col rounded-lg bg-secondary-800 p-4"
        >
            <div
                className={cn(
                    summaryShownAbove &&
                        'max-md:flex max-md:items-center max-md:justify-between max-md:gap-3'
                )}
            >
                <div className="flex h-5 min-w-0 items-center">
                    <h2
                        id={headingId}
                        className={cn(LABEL_GROUP, 'min-w-0 truncate')}
                    >
                        {t('title')}
                    </h2>
                </div>
                {/* 제목 아래 한 줄은 늘 자리를 잡는다. 평소엔 분석 시각, 갱신 중엔 알림이 쓴다 — 알림이 2초 뒤에
                    생기거나 사라져도 높이가 같고, 360px 폭에서도 제목과 나누지 않아 알림이 잘리지 않는다. 판정 띠가 위에
                    있는 모바일은 알림을 띠가 보이므로 제목과 한 줄이다. */}
                <div className="mt-0.5 flex h-4 shrink-0 items-center gap-2">
                    {analyzedAt !== undefined && (
                        <time
                            dateTime={analyzedAt}
                            className="shrink-0 text-xs whitespace-nowrap text-secondary-400"
                        >
                            <span className="sr-only">{t('analyzedAt')} </span>
                            {formatAnalyzedAt(analyzedAt)}
                        </time>
                    )}
                    <ConclusionRefreshNotice
                        notice={refreshNotice}
                        className={
                            summaryShownAbove ? 'max-md:sr-only' : undefined
                        }
                    />
                </div>
            </div>
            <p
                data-conclusion-headline
                className={cn(
                    'mt-1 flex h-7 items-center text-lg font-semibold',
                    hiddenOnMobile
                )}
            >
                {headline}
            </p>
            <ConclusionPriceRows
                listRef={seenRef}
                model={model}
                showsInvalidation={showsInvalidation}
                lockedPending={lockedPending}
                symbol={symbol}
                krxTickTable={krxTickTable}
                currentPrice={currentPrice}
                showsTrendBadge={position !== null}
                className={cn(
                    'mt-3 gap-1.5 border-t border-secondary-700 pt-3',
                    hiddenOnMobile
                )}
            />
            {/* 잠긴 줄이 자리표시인 동안에는 안내도 같은 높이의 자리표시다 — 회원 결과가 오면 사라지고, 비회원
                결과가 오면 같은 자리에 안내가 들어선다. */}
            {showsLockedNotice && !lockedPending && (
                <LockedRowsNotice
                    meter={meter}
                    className={cn(LOCKED_NOTICE_CLASS, hiddenOnMobile)}
                />
            )}
            {((showsLockedNotice && lockedPending) ||
                (!showsLockedNotice && isPending && reserveLockedNotice)) && (
                <LockedRowsNoticePlaceholder className={hiddenOnMobile} />
            )}
            {!isPending && contextLines.length > 0 && (
                <div
                    data-conclusion-context
                    className="mt-3 flex flex-col gap-1 border-t border-secondary-700 pt-3 text-xs leading-4 text-secondary-300"
                >
                    {contextLines.map(line => (
                        <p key={line.key}>{line.text}</p>
                    ))}
                </div>
            )}
            <p
                className={cn(
                    'mt-3 min-h-8 text-xs leading-4 text-secondary-400',
                    summaryShownAbove && 'max-md:mt-2 max-md:min-h-0'
                )}
            >
                {t('caveat')}
            </p>
            {/* 뒤늦게 도착하는 줄이라 맨 아래에 붙인다 — 위 내용은 밀리지 않는다. */}
            {timeframe === '1Day' && !isPending && !!analysis.analyzedAt && (
                <ChangesSinceLastAnalysis
                    symbol={symbol}
                    analyzedAt={analysis.analyzedAt}
                    ready={!lockedPending}
                />
            )}
        </section>
    );
}
