vi.mock('@/entities/economy/actions/ensureEconomicCalendarAction', () => ({
    ensureEconomicCalendarAction: vi.fn().mockResolvedValue(undefined),
}));
vi.mock(
    '@/entities/economy/actions/ensureEconomicEventsAnalyzedAction',
    () => ({
        ensureEconomicEventsAnalyzedAction: vi
            .fn()
            .mockResolvedValue(undefined),
    })
);

import { render, screen } from '@testing-library/react';
import type { EconomicCalendarEvent } from '@y0ngha/siglens-core';
import { vi, describe, it, expect } from 'vitest';
import type { EconomicCalendarEventWithAnalysis } from '@/entities/economy/model';
import { EconomicCalendarGrid } from '@/widgets/economy/sections/EconomicCalendarGrid';
import ko from '../../../../../messages/ko.json';

const copy = ko.widgets.economy.EconomicCalendarGrid;

function ev(
    over: Partial<EconomicCalendarEventWithAnalysis> = {}
): EconomicCalendarEventWithAnalysis {
    return {
        date: '2026-06-20 08:30:00',
        event: 'Core CPI MoM (May)',
        impact: 'High',
        actual: 0.4,
        estimate: 0.3,
        previous: 0.2,
        unit: '%',
        sentiment: null,
        summaryKo: null,
        interpretationKo: null,
        analyzedAt: null,
        ...over,
    };
}

describe('EconomicCalendarGrid analysis display', () => {
    it('renders sentiment badge + summary + interpretation for an analyzed event', () => {
        render(
            <EconomicCalendarGrid
                country="US"
                events={[
                    ev({
                        sentiment: 'bullish',
                        summaryKo: 'CPI가 예상을 상회했어요.',
                        interpretationKo:
                            '인플레 우려로 금리 인하 기대가 후퇴할 수 있어요.',
                        analyzedAt: new Date('2026-06-20T13:00:00Z'),
                    }),
                ]}
                today="2026-06-20"
            />
        );
        expect(screen.getByText(copy.sentimentBullish)).toBeInTheDocument();
        expect(
            screen.getByText('CPI가 예상을 상회했어요.')
        ).toBeInTheDocument();
        expect(
            screen.getByText('인플레 우려로 금리 인하 기대가 후퇴할 수 있어요.')
        ).toBeInTheDocument();
    });

    /**
     * 회귀 가드: 요약·해석은 `summaryKo`를 직접 렌더하고 있었다. 사이드카가
     * 번역을 만들어도 `/ja` 캘린더는 한국어 그대로였다.
     */
    it('사이드카 번역이 있으면 요약·해석을 그 언어로 렌더한다', () => {
        render(
            <EconomicCalendarGrid
                country="US"
                events={[
                    ev({
                        sentiment: 'bullish',
                        summaryKo: 'CPI가 예상을 상회했어요.',
                        interpretationKo: '금리 인하 기대가 후퇴할 수 있어요.',
                        summaryLocalized: 'CPI came in above expectations.',
                        interpretationLocalized: 'Rate-cut hopes may recede.',
                        analyzedAt: new Date('2026-06-20T13:00:00Z'),
                    }),
                ]}
                today="2026-06-20"
            />
        );
        expect(
            screen.getByText('CPI came in above expectations.')
        ).toBeInTheDocument();
        expect(
            screen.getByText('Rate-cut hopes may recede.')
        ).toBeInTheDocument();
        expect(
            screen.queryByText('CPI가 예상을 상회했어요.')
        ).not.toBeInTheDocument();
    });

    it('renders no sentiment badge for a not-yet-analyzed announced event', () => {
        render(
            <EconomicCalendarGrid
                country="US"
                events={[ev({ sentiment: null, summaryKo: null })]}
                today="2026-06-20"
            />
        );
        expect(
            screen.queryByText(copy.sentimentBullish)
        ).not.toBeInTheDocument();
        expect(
            screen.queryByText(copy.sentimentNeutral)
        ).not.toBeInTheDocument();
        expect(
            screen.queryByText(copy.sentimentBearish)
        ).not.toBeInTheDocument();
    });

    it('renders badge and summary but not interpretation when interpretationKo is null', () => {
        render(
            <EconomicCalendarGrid
                country="US"
                events={[
                    ev({
                        sentiment: 'bearish',
                        summaryKo: '요약입니다.',
                        interpretationKo: null,
                        analyzedAt: new Date('2026-06-20T13:00:00Z'),
                    }),
                ]}
                today="2026-06-20"
            />
        );
        expect(screen.getByText(copy.sentimentBearish)).toBeInTheDocument();
        expect(screen.getByText('요약입니다.')).toBeInTheDocument();
        // interpretation paragraph must be absent — this text only appears in the positive-test fixture
        expect(
            screen.queryByText(
                '인플레 우려로 금리 인하 기대가 후퇴할 수 있어요.'
            )
        ).not.toBeInTheDocument();
    });

    it('renders no analysis block for an unannounced event (actual null)', () => {
        render(
            <EconomicCalendarGrid
                country="US"
                events={[
                    ev({ actual: null, sentiment: null, summaryKo: null }),
                ]}
                today="2026-06-20"
            />
        );
        expect(
            screen.queryByText(copy.sentimentBearish)
        ).not.toBeInTheDocument();
    });

    // C1 guard: empty summaryKo (pre-fix DB row) must NOT render a badge over blank content.
    it('renders no sentiment badge when summaryKo is an empty string (C1 guard)', () => {
        render(
            <EconomicCalendarGrid
                country="US"
                events={[
                    ev({
                        sentiment: 'neutral',
                        summaryKo: '',
                        interpretationKo: null,
                        analyzedAt: new Date('2026-06-20T13:00:00Z'),
                    }),
                ]}
                today="2026-06-20"
            />
        );
        expect(
            screen.queryByText(copy.sentimentNeutral)
        ).not.toBeInTheDocument();
    });

    // C1 guard: whitespace-only summaryKo must also not render.
    it('renders no sentiment badge when summaryKo is whitespace-only (C1 guard)', () => {
        render(
            <EconomicCalendarGrid
                country="US"
                events={[
                    ev({
                        sentiment: 'bullish',
                        summaryKo: '   ',
                        interpretationKo: null,
                        analyzedAt: new Date('2026-06-20T13:00:00Z'),
                    }),
                ]}
                today="2026-06-20"
            />
        );
        expect(
            screen.queryByText(copy.sentimentBullish)
        ).not.toBeInTheDocument();
    });

    it('발표된 지표는 값 줄 옆에 예상 대비 방향을 보인다', () => {
        render(
            <EconomicCalendarGrid
                country="US"
                events={[
                    ev({ actual: 0.4, estimate: 0.3 }),
                    ev({
                        event: 'Retail Sales MoM',
                        actual: 0.1,
                        estimate: 0.3,
                    }),
                    ev({ event: 'PPI MoM', actual: 0.3, estimate: 0.3 }),
                ]}
                today="2026-06-20"
            />
        );
        expect(screen.getByText(copy.surpriseAbove)).toBeInTheDocument();
        expect(screen.getByText(copy.surpriseBelow)).toBeInTheDocument();
        expect(screen.getByText(copy.surpriseInline)).toBeInTheDocument();
    });

    it('발표 전이거나 예상치가 없으면 방향을 보이지 않는다', () => {
        render(
            <EconomicCalendarGrid
                country="US"
                events={[
                    ev({ actual: null }),
                    ev({ event: 'Fed Speech', estimate: null }),
                ]}
                today="2026-06-20"
            />
        );
        expect(
            screen.queryByText(
                new RegExp(
                    `^(${copy.surpriseAbove}|${copy.surpriseBelow}|${copy.surpriseInline})$`
                )
            )
        ).toBeNull();
    });
});

function baseEvent(eventName: string): EconomicCalendarEvent {
    return {
        date: '2026-06-20 08:30:00',
        event: eventName,
        impact: 'High',
        actual: null,
        estimate: 1,
        previous: 1,
        unit: '%',
    };
}

describe('EconomicCalendarGrid — displayEventLabel prototype-pollution guard (I5)', () => {
    it('renders the literal "toString" event name when labels map does not contain it', () => {
        // "toString" exists on Object.prototype — `labels["toString"]` would return a
        // function without the Object.hasOwn guard, potentially crashing the renderer.
        render(
            <EconomicCalendarGrid
                country="US"
                events={[baseEvent('toString')]}
                today="2026-06-20"
                labels={{}}
            />
        );
        expect(screen.getByText('toString')).toBeInTheDocument();
    });

    it('renders the literal "constructor" event name when labels map does not contain it', () => {
        render(
            <EconomicCalendarGrid
                country="US"
                events={[baseEvent('constructor')]}
                today="2026-06-20"
                labels={{}}
            />
        );
        expect(screen.getByText('constructor')).toBeInTheDocument();
    });
});
