'use client';

import type { NewsAnalysisResponse } from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/cn';
import {
    SENTIMENT_CLASS,
    SENTIMENT_LABEL_KEY,
} from '@/shared/lib/sentimentDisplay';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { MoreDetails } from '@/shared/ui/MoreDetails';
import { SummaryTitle } from './SummaryTitle';

interface NewsAiLeadProps {
    sentiment: NewsAnalysisResponse['overallSentiment'];
    /** 펼쳐 두는 결론 문장. 비면 문장 줄이 없다. */
    lead: string;
    /** 접어 두는 전체 분석. */
    children: ReactNode;
}

/**
 * 뉴스 탭의 AI 결론 한 문장과 분위기 배지. 이 탭에 온 사람은 뉴스 목록을 보러 왔으므로 전체 분석은 "자세히 보기"로 접어
 * 목록이 첫 화면 가까이 오게 한다.
 */
export function NewsAiLead({ sentiment, lead, children }: NewsAiLeadProps) {
    const tLabel = useTranslations('shared.enumLabel');
    return (
        <section
            aria-labelledby="news-ai-lead-heading"
            className={cn(
                SURFACE_CARD,
                'flex w-full max-w-full min-w-0 flex-col gap-3 overflow-hidden p-6 motion-safe:animate-[fade-in_200ms_ease-out]'
            )}
        >
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
                <SummaryTitle headingId="news-ai-lead-heading" />
                <span
                    className={cn(
                        'rounded px-2 py-0.5 text-xs font-medium',
                        SENTIMENT_CLASS[sentiment]
                    )}
                >
                    {tLabel(SENTIMENT_LABEL_KEY[sentiment])}
                </span>
            </div>
            {lead !== '' && (
                <p className="text-base leading-relaxed wrap-break-word text-secondary-200">
                    {lead}
                </p>
            )}
            <MoreDetails>{children}</MoreDetails>
        </section>
    );
}
