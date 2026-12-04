'use client';

import type { OverallAnalysisResponse } from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
import { cn } from '@/shared/lib/cn';
import { formatAnalyzedAt } from '@/shared/lib/formatAnalyzedAt';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { splitFirstSentence } from '../../utils/splitFirstSentence';

interface OverallSummaryCardProps {
    result: OverallAnalysisResponse;
}

/**
 * 종합 결과 맨 위의 요약 카드 — 결론 한 문장(굵게), 이어지는 현재 상태 설명, 분석 시각.
 *
 * 결론은 헤드라인(`headlineKo`, "한 줄 정의 + 현재 상태 1단락")의 첫 문장이다. 응답에 이미 있는 필드만
 * 쓴다. 헤드라인이 빈 옛 항목은 카드를 그리지 않는다 — 통합 결론(`integratedConclusionKo`)의 첫 문장은
 * 축 출처를 밝히는 문장("기술적 분석에 따르면…")이라 결론 자리에 대신 넣지 않는다. 종합 응답에는
 * 지지선·저항선 같은 가격 필드가 없어(시나리오의 가격대는 자유 문장이다) 카드에 싣지 않는다. 옛 캐시
 * 항목은 `analyzedAt`이 없어 시각 줄만 빠진다.
 *
 * 이 카드가 헤드라인 카드("종합 요약")를 대신하므로 호출부는 원본 보기에서 그 카드를 다시 그리지 않는다.
 */
export function OverallSummaryCard({ result }: OverallSummaryCardProps) {
    const t = useTranslations('widgets.overall');
    const summary = splitFirstSentence(result.headlineKo);
    if (summary === null) return null;
    const { analyzedAt } = result;
    return (
        <section
            aria-labelledby="overall-glance-heading"
            className={cn(SURFACE_CARD, 'p-6')}
        >
            <div className="flex items-baseline justify-between gap-3">
                <h2
                    id="overall-glance-heading"
                    className={cn(HEADING_SECTION, 'text-balance')}
                >
                    {t('summaryCard.title')}
                </h2>
                {analyzedAt !== undefined && (
                    <time
                        dateTime={analyzedAt}
                        className="shrink-0 text-xs whitespace-nowrap text-secondary-400 tabular-nums"
                    >
                        <span className="sr-only">
                            {t('summaryCard.analyzedAt')}{' '}
                        </span>
                        {formatAnalyzedAt(analyzedAt)}
                    </time>
                )}
            </div>
            <p className="mt-3 text-base leading-relaxed font-semibold text-secondary-100">
                {summary.first}
            </p>
            {summary.rest.length > 0 && (
                <p className="mt-2 text-sm leading-relaxed text-secondary-400">
                    {summary.rest}
                </p>
            )}
        </section>
    );
}
