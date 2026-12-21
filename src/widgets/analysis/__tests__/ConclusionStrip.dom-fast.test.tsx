import { render, screen, within } from '@testing-library/react';
import type {
    AnalysisResponse,
    ClusteredKeyLevel,
    ClusteredKeyLevels,
} from '@y0ngha/siglens-core';
import { defined } from '@/shared/test-utils/defined';
import { koMessage } from '@/shared/test-utils/koMessage';
import {
    ConclusionStrip,
    type ConclusionStripStatus,
} from '@/widgets/analysis/sections/ConclusionStrip';

function level(price: number): ClusteredKeyLevel {
    return { price, reason: 'r', count: 1, sources: [] };
}

const LEVELS: ClusteredKeyLevels = {
    support: [level(95)],
    resistance: [level(105)],
};

const BULLISH = {
    trend: 'bullish',
    actionRecommendation: { stopLoss: 88 },
} as unknown as AnalysisResponse;
const BEARISH = {
    trend: 'bearish',
    actionRecommendation: { stopLoss: 88 },
} as unknown as AnalysisResponse;

function renderStrip(
    status: ConclusionStripStatus,
    over: Partial<Parameters<typeof ConclusionStrip>[0]> = {}
) {
    return render(
        <ConclusionStrip
            status={status}
            analysis={BULLISH}
            keyLevels={LEVELS}
            symbol="AAPL"
            {...over}
        />
    );
}

function stripOf(container: HTMLElement): HTMLElement {
    return defined(
        container.querySelector<HTMLElement>('[data-conclusion-strip]')
    );
}

function row(label: string): HTMLElement {
    return defined(screen.getByText(label).closest('dt')?.parentElement);
}

describe('ConclusionStrip', () => {
    // 높이가 상태마다 같아야 결과가 와도 아래 차트가 움직이지 않는다 — 세 가격 줄 자리를 늘 잡는다.
    it.each<ConclusionStripStatus>(['pending', 'empty', 'ready'])(
        '%s 상태에서도 고정 높이 띠에 가격 세 줄을 그린다',
        status => {
            const { container } = renderStrip(status);
            const strip = stripOf(container);

            expect(strip.className).toContain('h-(--symbol-glance-h)');
            expect(strip.querySelectorAll('dl > div')).toHaveLength(3);
        }
    );

    it('결과가 있으면 추세와 저항선, 지지선, 흐름이 깨지는 가격을 보인다', () => {
        renderStrip('ready');

        expect(screen.getByText('강세')).toBeInTheDocument();
        expect(within(row('저항선')).getByText('105.00')).toBeInTheDocument();
        expect(within(row('지지선')).getByText('95.00')).toBeInTheDocument();
        expect(
            within(row('흐름이 깨지는 가격')).getByText('88.00')
        ).toBeInTheDocument();
    });

    // 상태마다 추세 줄에는 그 상태의 글 하나만 있다 — 진행 문구·빈 상태 문구·추세가 섞여 보이지 않는다.
    const PROGRESS = 'widgets.analysis.AnalysisProgress.784c44';
    const EMPTY = 'widgets.analysis.conclusion.stripEmpty';
    it.each<[ConclusionStripStatus, string[], string[], 'true' | 'false']>([
        ['pending', [PROGRESS], [EMPTY], 'true'],
        ['empty', [EMPTY], [PROGRESS], 'false'],
        ['ready', [], [PROGRESS, EMPTY], 'false'],
    ])(
        '%s 상태의 추세 줄에는 그 상태의 글만 있다',
        (status, shown, hidden, busy) => {
            const { container } = renderStrip(status);

            shown.forEach(key =>
                expect(screen.getByText(koMessage(key))).toBeInTheDocument()
            );
            hidden.forEach(key =>
                expect(screen.queryByText(koMessage(key))).toBeNull()
            );
            expect(stripOf(container)).toHaveAttribute('aria-busy', busy);
        }
    );

    it('약세 결과면 세 번째 줄을 빼지 않고 없음으로 둔다', () => {
        renderStrip('ready', { analysis: BEARISH });

        expect(
            within(row('흐름이 깨지는 가격')).getByText(
                koMessage('widgets.analysis.conclusion.none')
            )
        ).toBeInTheDocument();
        expect(screen.queryByText('88.00')).toBeNull();
    });

    it('분석 중(pending)이면 진행 문구와 자리표시이고 가격을 그리지 않는다', () => {
        const { container } = renderStrip('pending');

        expect(
            screen.getByText(
                koMessage('widgets.analysis.AnalysisProgress.784c44')
            )
        ).toBeInTheDocument();
        expect(screen.queryByText('105.00')).toBeNull();
        expect(stripOf(container)).toHaveAttribute('aria-busy', 'true');
    });

    // "없음"으로 적으면 이 종목에 가격대가 없다는 판정으로 읽힌다 — 분석이 없다는 한 줄과 깜빡이지 않는 자리표시다.
    it('보여 줄 분석이 없으면(empty) 분석이 없다는 한 줄과 멈춘 자리표시이고 없음을 적지 않는다', () => {
        const { container } = renderStrip('empty');

        expect(
            screen.getByText(
                koMessage('widgets.analysis.conclusion.stripEmpty')
            )
        ).toBeInTheDocument();
        expect(
            screen.queryByText(koMessage('widgets.analysis.conclusion.none'))
        ).toBeNull();
        expect(
            screen.queryByText(
                koMessage('widgets.analysis.conclusion.trendUnknown')
            )
        ).toBeNull();
        const placeholders = stripOf(container).querySelectorAll(
            'dd > span[aria-hidden]'
        );
        expect(placeholders).toHaveLength(3);
        placeholders.forEach(el =>
            expect(el.className).not.toContain('animate-pulse')
        );
    });

    it('분석 중(pending)의 자리표시는 깜빡인다', () => {
        const { container } = renderStrip('pending');

        const placeholders = stripOf(container).querySelectorAll(
            'dd > span[aria-hidden]'
        );
        expect(placeholders).toHaveLength(3);
        placeholders.forEach(el =>
            expect(el.className).toContain('animate-pulse')
        );
    });

    it('잠긴 줄은 갱신 중이면 자리표시, 끝나면 회원 전용이다', () => {
        const locked = {
            lockedInfoDepth: ['partial_detail', 'stoploss'] as const,
        };
        const { rerender } = renderStrip('ready', {
            ...locked,
            lockedPending: true,
        });
        expect(
            screen.queryByText(koMessage('widgets.analysis.conclusion.locked'))
        ).toBeNull();

        rerender(
            <ConclusionStrip
                status="ready"
                analysis={BULLISH}
                keyLevels={LEVELS}
                symbol="AAPL"
                {...locked}
            />
        );
        expect(
            screen.getAllByText(koMessage('widgets.analysis.conclusion.locked'))
        ).toHaveLength(3);
    });

    it('잠금 안내와 가입 링크는 싣지 않는다', () => {
        renderStrip('ready', {
            lockedInfoDepth: ['partial_detail', 'stoploss'],
        });

        expect(screen.queryByRole('link')).toBeNull();
        expect(
            screen.queryByText(
                koMessage('widgets.analysis.conclusion.lockedCta')
            )
        ).toBeNull();
    });

    it('띠의 알림 문구는 추세 머리말 옆 폭에 들도록 짧게 유지한다', () => {
        expect(
            koMessage('widgets.analysis.conclusion.stripRefreshing').length
        ).toBeLessThanOrEqual(14);
    });

    it('조용한 갱신 알림을 추세 줄에 보이되, 읽어 주는 일은 시트의 카드에 맡긴다', () => {
        renderStrip('ready', { refreshNotice: 'receiving' });

        const line = screen.getByText(
            koMessage('widgets.analysis.conclusion.stripRefreshing')
        );
        expect(line).toHaveAttribute('aria-live', 'off');
        expect(line.parentElement).toContainElement(screen.getByText('강세'));
    });
});
