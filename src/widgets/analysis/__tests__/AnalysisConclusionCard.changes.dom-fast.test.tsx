/**
 * "지난 분석 이후 달라진 점" 줄의 놓임 조건 — 일봉일 때만, 서버가 항목을 줄 때만, 카드 맨 아래에.
 * 질의 자체는 `useChangesSinceLastAnalysis`가 하고(여기선 값만 바꿔 끼운다), 문장은 `useChangeItemText`가 만든다.
 */
const { useChangesSinceLastAnalysis } = vi.hoisted(() => ({
    useChangesSinceLastAnalysis: vi.fn(),
}));
vi.mock('@/widgets/analysis/hooks/useChangesSinceLastAnalysis', () => ({
    useChangesSinceLastAnalysis,
}));

import { screen } from '@testing-library/react';
import type {
    AnalysisResponse,
    ClusteredKeyLevels,
    Timeframe,
} from '@y0ngha/siglens-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChatSymbolChanges } from '@/entities/chat-conversation/types';
import { koMessage } from '@/shared/test-utils/koMessage';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { AnalysisConclusionCard } from '@/widgets/analysis/sections/AnalysisConclusionCard';

const LEVELS: ClusteredKeyLevels = { support: [], resistance: [] };
const ANALYSIS = {
    trend: 'bullish',
    analyzedAt: '2026-12-01T00:00:00.000Z',
} as unknown as AnalysisResponse;

const CHANGES: ChatSymbolChanges = {
    status: 'changes',
    symbol: 'AAPL',
    marketProfile: 'us-equity',
    analyzedAt: '2026-12-01T00:00:00.000Z',
    analyzedDate: '2026-11-30',
    latestDate: '2026-12-18',
    closeThen: 100,
    closeNow: 110,
    items: [{ kind: 'signal', type: 'golden_cross', date: '2026-12-10' }],
    hasLevels: true,
    trendMeasured: true,
    trendEmaPeriod: 20,
    unreadDays: 0,
};

function card(timeframe: Timeframe | undefined) {
    renderWithIntl(
        <AnalysisConclusionCard
            symbol="AAPL"
            status="ready"
            analysis={ANALYSIS}
            keyLevels={LEVELS}
            timeframe={timeframe}
        />
    );
}

describe('AnalysisConclusionCard 지난 분석 이후 줄', () => {
    beforeEach(() => {
        useChangesSinceLastAnalysis.mockReset();
        useChangesSinceLastAnalysis.mockReturnValue(CHANGES);
    });

    it('일봉에서 서버가 항목을 주면 카드 맨 아래(면책 문장 뒤)에 붙는다', () => {
        card('1Day');

        const block = document.querySelector('[data-conclusion-changes]');
        expect(block).not.toBeNull();
        const caveat = screen.getByText(
            koMessage('widgets.analysis.conclusion.caveat')
        );
        expect(
            caveat.compareDocumentPosition(block as Node) &
                Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
        expect((block as Element).parentElement?.lastElementChild).toBe(block);
    });

    it('일봉이 아니면 줄도 질의도 없다', () => {
        card('1Hour');

        expect(document.querySelector('[data-conclusion-changes]')).toBeNull();
        expect(useChangesSinceLastAnalysis).not.toHaveBeenCalled();
    });

    it('봉 주기를 모르면(생략) 줄도 질의도 없다', () => {
        card(undefined);

        expect(document.querySelector('[data-conclusion-changes]')).toBeNull();
        expect(useChangesSinceLastAnalysis).not.toHaveBeenCalled();
    });

    it('서버가 답을 안 주면(null) 줄이 없다', () => {
        useChangesSinceLastAnalysis.mockReturnValue(null);
        card('1Day');

        expect(document.querySelector('[data-conclusion-changes]')).toBeNull();
    });

    it('항목이 비어 있으면 줄이 없다', () => {
        useChangesSinceLastAnalysis.mockReturnValue({ ...CHANGES, items: [] });
        card('1Day');

        expect(document.querySelector('[data-conclusion-changes]')).toBeNull();
    });

    it('항목이 많아도 두 줄까지만 싣는다', () => {
        useChangesSinceLastAnalysis.mockReturnValue({
            ...CHANGES,
            items: [
                { kind: 'signal', type: 'golden_cross', date: '2026-12-10' },
                { kind: 'signal', type: 'death_cross', date: '2026-12-11' },
                { kind: 'signal', type: 'golden_cross', date: '2026-12-12' },
            ],
        });
        card('1Day');

        const block = document.querySelector('[data-conclusion-changes]');
        // 제목 한 줄 + 항목 두 줄
        expect(block?.querySelectorAll('p')).toHaveLength(3);
    });

    it('분석을 읽는 중에는 질의하지 않는다', () => {
        renderWithIntl(
            <AnalysisConclusionCard
                symbol="AAPL"
                status="pending"
                analysis={ANALYSIS}
                keyLevels={LEVELS}
                timeframe="1Day"
            />
        );

        expect(useChangesSinceLastAnalysis).not.toHaveBeenCalled();
    });
});
