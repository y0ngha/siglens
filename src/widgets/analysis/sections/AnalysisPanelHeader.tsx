'use client';

import type { RiskLevel, Trend } from '@y0ngha/siglens-core';
/**
 * 패널 머리 — 제목·진행 점·추세 배지(왼쪽)와 개인화 배지·분석 시각·리포트 복사·변동성
 * 등급(오른쪽), 복사 실패 안내.
 */
import { useTranslations } from 'next-intl';
import { cn } from '@/shared/lib/cn';
import { formatAnalyzedAt } from '@/shared/lib/formatAnalyzedAt';
import { PLACEHOLDER_ON_CARD } from '@/shared/lib/surfaceStyles';
import { LABEL_GROUP } from '@/shared/lib/typographyStyles';
import type { CopyReportState } from '../model/types';
import { CopyReportButton } from '../ui/CopyReportButton';
import { PersonalizedAnalysisBadge } from '../ui/PersonalizedAnalysisBadge';
import { TrendBadge } from '../ui/TrendBadge';

const RISK_LEVEL_COLOR: Record<RiskLevel, string> = {
    low: 'text-ui-success-text',
    medium: 'text-ui-warning-text',
    high: 'text-ui-danger-text',
};

/**
 * RiskLevel → `shared.enumLabel.riskLevel` 카탈로그 키. 값은 위험이 아니라 가격이 보통 얼마나
 * 움직이는지(변동성 등급)라서 화면 라벨은 "변동성"이다.
 */
const RISK_LEVEL_KEY: Record<RiskLevel, string> = {
    low: 'riskLevel.low',
    medium: 'riskLevel.medium',
    high: 'riskLevel.high',
};

interface AnalysisPanelHeaderProps {
    trend: Trend;
    riskLevel: RiskLevel;
    analyzedAt: string | undefined;
    isAnalyzing: boolean;
    /**
     * 추세 배지를 숨긴다. 폴백 placeholder의 trend는 정규화가 채운 fabricated
     * 'neutral'이라 가짜 신호를 노출하지 않는다. (free 사용자의 진짜 trend는
     * core가 허용하는 값이라 그대로 보인다.)
     */
    hideTrend: boolean;
    showPersonalizedBadge: boolean;
    /**
     * 리포트 복사 버튼의 상태와 동작. `null`이면 버튼과 복사 실패 안내를 그리지 않는다
     * (상세 잠금, 또는 복사를 두지 않는 화면). 복사 훅은 `CopyableAnalysisPanelHeader`가
     * 소유하므로, 복사가 없는 화면은 그 훅을 돌리지 않는다.
     */
    copy: AnalysisPanelHeaderCopy | null;
    /** false면 변동성 등급을 숨긴다(`partial_detail` 잠금). */
    showRiskLevel: boolean;
    /**
     * 새 분석이 도는 중(마무리 애니메이션 포함). 이때 `analyzedAt`·`riskLevel`은 곧 바뀔 이전 결과의
     * 값이라, 분석 시각과 변동성 자리에 자리표시줄을 대신 그린다. 이전 시각이 남아 있으면 "이 결과가
     * 방금 것"으로 읽힌다.
     */
    isBusy?: boolean;
}

export interface AnalysisPanelHeaderCopy {
    state: CopyReportState;
    /** 분석 진행 중(마무리 애니메이션 포함) — 복사 버튼 비활성. */
    isBusy: boolean;
    onCopy: () => void;
}

export type AnalysisPanelHeaderBaseProps = Omit<
    AnalysisPanelHeaderProps,
    'copy'
>;

export function AnalysisPanelHeader({
    trend,
    riskLevel,
    analyzedAt,
    isAnalyzing,
    hideTrend,
    showPersonalizedBadge,
    copy,
    showRiskLevel,
    isBusy = false,
}: AnalysisPanelHeaderProps) {
    const t = useTranslations('widgets.analysis');
    const tLabel = useTranslations('shared.enumLabel');
    return (
        <>
            {/* 모바일(<sm)에서는 좌/우 그룹을 세로로 쌓아 정렬을 맞추고, sm+에서만
                양끝 정렬한다. flex-wrap+ml-auto는 초협폭 wrap 시 좌/우가 엇갈리는
                지그재그가 생겨 responsive 스택으로 대체했다. */}
            <div className="flex flex-col gap-y-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                    <span className={LABEL_GROUP}>
                        {t('AnalysisPanel.f0cdeb')}
                    </span>
                    {isAnalyzing && (
                        <span
                            className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-primary-400"
                            aria-hidden
                        />
                    )}
                    {!hideTrend && <TrendBadge trend={trend} asCurrentTrend />}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:justify-end">
                    {showPersonalizedBadge && <PersonalizedAnalysisBadge />}
                    {isBusy && (
                        <span
                            aria-hidden
                            data-analysis-header-pending
                            className={cn(
                                PLACEHOLDER_ON_CARD,
                                'h-4 w-24 animate-pulse rounded motion-reduce:animate-none'
                            )}
                        />
                    )}
                    {!isBusy && analyzedAt && (
                        <time
                            dateTime={analyzedAt}
                            className="text-xs whitespace-nowrap text-secondary-400"
                        >
                            {formatAnalyzedAt(analyzedAt)}
                        </time>
                    )}
                    {copy !== null && (
                        <CopyReportButton
                            copyState={copy.state}
                            isBusy={copy.isBusy}
                            onCopy={copy.onCopy}
                        />
                    )}
                    {!isBusy && showRiskLevel && (
                        <div className="flex items-center gap-1.5 text-xs whitespace-nowrap text-secondary-400">
                            <span>{t('AnalysisPanel.volatilityLabel')}</span>
                            <span
                                className={cn(
                                    'font-semibold',
                                    RISK_LEVEL_COLOR[riskLevel]
                                )}
                            >
                                {tLabel(RISK_LEVEL_KEY[riskLevel])}
                            </span>
                        </div>
                    )}
                </div>
            </div>
            {copy?.state === 'failed' && (
                <p className="-mt-2 text-xs text-ui-danger-text">
                    {t('AnalysisPanel.c68843')}
                </p>
            )}
        </>
    );
}
