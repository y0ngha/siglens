'use client';

import { useTranslations } from 'next-intl';
import { type CSSProperties } from 'react';
import { cn } from '@/shared/lib/cn';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { Spinner } from '@/shared/ui/Spinner';
import { OVERALL_TYPICAL_WAIT_SECONDS } from '../../utils/waitTime';

const SKELETON_WIDTH_START_PCT = 85;
const SKELETON_WIDTH_STEP_PCT = 12;
const SKELETON_LINE_COUNT = 3;

const SKELETON_WIDTHS_PCT = Array.from(
    { length: SKELETON_LINE_COUNT },
    (_, i) => SKELETON_WIDTH_START_PCT - i * SKELETON_WIDTH_STEP_PCT
);

interface OverallLoadingCardProps {
    /**
     * - `checking`: 저장된 분석이 있는지 캐시만 보는 중(짧다). 시간 안내를 하지 않는다.
     * - `generating`: 사용자가 요청한 분석을 만드는 중. 걸리는 시간을 알린다.
     */
    variant: 'checking' | 'generating';
}

/** 캐시 확인·분석 생성이 진행 중일 때의 스피너와 스켈레톤 줄. */
export function OverallLoadingCard({ variant }: OverallLoadingCardProps) {
    const t = useTranslations('widgets.overall');
    return (
        <section
            aria-labelledby="overall-loading-heading"
            aria-busy="true"
            className={cn(SURFACE_CARD, 'p-6')}
        >
            <h2
                id="overall-loading-heading"
                className={cn(HEADING_SECTION, 'mb-4 text-balance')}
            >
                {t('OverallContent.8b7ae7')}
            </h2>
            <div className="flex items-center gap-3">
                <Spinner />
                <p
                    className="text-sm text-secondary-400"
                    aria-live="polite"
                    aria-atomic="true"
                >
                    {variant === 'checking'
                        ? t('loading.checking')
                        : t('loading.generating', {
                              v0: OVERALL_TYPICAL_WAIT_SECONDS,
                          })}
                </p>
            </div>
            <div className="mt-4 space-y-2">
                {SKELETON_WIDTHS_PCT.map(widthPct => (
                    <div
                        key={widthPct}
                        className={cn(
                            'bg-secondary-700 h-4 animate-pulse rounded motion-reduce:animate-none',
                            'w-(--skeleton-w)'
                        )}
                        style={
                            {
                                '--skeleton-w': `${widthPct}%`,
                            } as CSSProperties
                        }
                        aria-hidden="true"
                    />
                ))}
            </div>
        </section>
    );
}
