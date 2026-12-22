'use client';

import { useTranslations } from 'next-intl';
import type { ChatDrawableBlock } from '@/entities/chat-conversation/types';
import type { ToolActivityItem } from '@/features/agent-chat/model/types';
import { chartSymbolLabel } from '../utils/chartCaption';
import { waitingQuote } from '../utils/waitingQuote';

interface MakingAnalysisProps {
    readonly analysis: ToolActivityItem;
    /** 이 답에 이미 도착한 차트(`messageCharts`의 결과). */
    readonly charts: readonly { readonly block: ChatDrawableBlock }[];
    readonly symbolLabels: Readonly<Record<string, string>>;
}

/**
 * 새 분석을 만드는 동안 답 자리에 두는 글. 분석은 1분 넘게 걸려 점만 두면 멈춘 것처럼 보인다. 먼저 확인한 시세를 한 문장으로 답하고,
 * 무엇을 기다리는지와 얼마나 걸리는지를 적는다. 진짜 답이 오기 시작하면 사라진다.
 */
export function MakingAnalysis({
    analysis,
    charts,
    symbolLabels,
}: MakingAnalysisProps) {
    const t = useTranslations('widgets.agent-chat.MessageList');
    const quote = waitingQuote(analysis, charts);
    return (
        <>
            {quote !== null && (
                <p>
                    {t('makingAnalysisQuote', {
                        name: chartSymbolLabel(quote.symbol, symbolLabels),
                        price: quote.price,
                        change: quote.change,
                    })}
                </p>
            )}
            <p>
                {charts.length > 0
                    ? t('makingAnalysisWithChart')
                    : t('makingAnalysis')}
            </p>
        </>
    );
}
