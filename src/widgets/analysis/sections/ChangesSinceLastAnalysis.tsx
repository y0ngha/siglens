'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useChangeItemText } from '@/features/analysis-changes/hooks/useChangeItemText';
import { useChangesSinceLastAnalysis } from '../hooks/useChangesSinceLastAnalysis';

/** 카드에 싣는 줄 수 상한. 카드 맨 아래에 붙으므로 위 내용은 밀리지 않고, 길이는 이 상한이 막는다. */
const MAX_LINES = 2;

interface ChangesSinceLastAnalysisProps {
    symbol: string;
    /** 지금 화면에 있는 분석의 생성 시각(ISO). */
    analyzedAt: string;
    /** 결과가 있는 `ready` 상태일 때만 읽는다. */
    ready: boolean;
}

/**
 * "지난 분석 이후 달라진 점" 한두 줄. 호출부(`AnalysisConclusionCard`)가 일봉·결과 있음일 때만 놓는다(그래야 다른 봉에서는 질의 자체가 없다). 서버가 변화 항목이 있다고 답했을 때만 그린다 — `too_old`·같은 세션·
 * 항목 없음·실패는 서버가 `null`로 접어 아무것도 그리지 않는다. 카드 맨 아래(가격 줄·면책 문장 뒤)에 붙어 도착해도
 * 위 내용은 움직이지 않는다. 문장은 AI 대화의 "분석 이후 달라진 점" 카드와 같다(`useChangeItemText`).
 */
export function ChangesSinceLastAnalysis({
    symbol,
    analyzedAt,
    ready,
}: ChangesSinceLastAnalysisProps) {
    const changes = useChangesSinceLastAnalysis(symbol, analyzedAt, ready);
    if (changes === null || changes.items.length === 0) return null;
    return <Lines changes={changes} />;
}

function Lines({
    changes,
}: {
    readonly changes: NonNullable<
        ReturnType<typeof useChangesSinceLastAnalysis>
    >;
}) {
    const t = useTranslations('widgets.analysis.conclusion');
    const [now] = useState(() => new Date());
    const { date, lineFor } = useChangeItemText(changes, now);
    return (
        <div
            data-conclusion-changes
            className="mt-3 flex flex-col gap-1 border-t border-secondary-700 pt-3 text-xs leading-4 text-secondary-300"
        >
            <p className="font-medium text-secondary-200">
                {t('sinceLastTitle', { date: date(changes.analyzedDate) })}
            </p>
            {changes.items
                .slice(0, MAX_LINES)
                .map(lineFor)
                .map(line => (
                    <p key={line}>{line}</p>
                ))}
        </div>
    );
}
