/**
 * /economy 본문의 시장 기대 연결: 캘린더 행 옆의 확률 한 줄과 가장 최근 마감 시황 글 링크.
 *
 * 캘린더 그리드는 클라이언트 컴포넌트라 넘겨받은 `events`만 붙잡아 검사한다.
 */
const captured = vi.hoisted(() => ({
    events: [] as readonly Record<string, unknown>[],
}));

vi.mock('@/entities/economy/api/economySnapshotStaticCache', () => ({
    getEconomySnapshotStatic: vi.fn(),
}));
vi.mock('@/entities/economy/api/macroBriefingStaticCache', () => ({
    peekMacroBriefingStatic: vi.fn(async () => null),
}));
vi.mock('@/entities/economy/lib/economyCompleteness', () => ({
    isEmptyEconomySnapshot: vi.fn(() => false),
}));
vi.mock('@/entities/economy/api/getCalendarFromDb', () => ({
    getCalendarFromDb: vi.fn(),
}));
vi.mock('@/entities/economy/api/resolveIndicatorLabels', () => ({
    resolveIndicatorLabels: vi.fn(async () => ({})),
}));
// 24시간 페이지가 읽는 따로의 캐시다. 1시간짜리 화면 캐시(`loadMarketExpectations`)를 읽으면 페이지 주기가 내려가므로
// 이 파일은 그쪽을 모의하지 않고, 읽는다면 실패로 드러나게 둔다.
vi.mock('@/entities/market-expectations/api/calendarHintsStaticCache', () => ({
    loadCalendarHintsStatic: vi.fn(),
}));
vi.mock('@/entities/market-expectations/api/loadMarketExpectations', () => ({
    loadMarketExpectationsStatic: vi.fn(() => {
        throw new Error('economy must not read the 1h expectations cache');
    }),
}));
vi.mock('@/entities/market-article/api/marketArticleStaticCache', () => ({
    loadLatestArticleLinkStatic: vi.fn(),
}));
vi.mock('@/shared/cache/buildDegradedRevalidate', () => ({
    shortenRevalidateIfFmpFailedAtBuild: vi.fn(async () => undefined),
    shortenRevalidateIfDatabaseMissingAtBuild: vi.fn(async () => undefined),
}));
vi.mock('@/shared/ui/JsonLd', () => ({ JsonLd: () => null }));
vi.mock('@/widgets/economy/sections/MacroBriefing', () => ({
    MacroBriefing: () => null,
}));
vi.mock('@/widgets/economy/sections/EconomicIndicatorGrid', () => ({
    EconomicIndicatorGrid: () => null,
}));
vi.mock('@/widgets/economy/sections/EconomyMacroFacts', () => ({
    EconomyMacroFacts: () => null,
}));
vi.mock('@/widgets/economy/sections/EconomicCalendarGrid', () => ({
    EconomicCalendarGrid: ({
        events,
    }: {
        events: readonly Record<string, unknown>[];
    }) => {
        captured.events = events;
        return <div data-testid="calendar" />;
    },
}));

import { render, screen } from '@testing-library/react';
import type { EconomySnapshot } from '@y0ngha/siglens-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getEconomySnapshotStatic } from '@/entities/economy/api/economySnapshotStaticCache';
import { getCalendarFromDb } from '@/entities/economy/api/getCalendarFromDb';
import { loadLatestArticleLinkStatic } from '@/entities/market-article/api/marketArticleStaticCache';
import { fullInput } from '@/entities/market-expectations/__tests__/fixtures/displayFixtures';
import { loadCalendarHintsStatic } from '@/entities/market-expectations/api/calendarHintsStaticCache';
import { buildExpectationsDisplay } from '@/entities/market-expectations/lib/buildExpectationsDisplay';
import { buildCalendarHints } from '@/entities/market-expectations/lib/calendarHints';
import { resolveAsyncServerTree } from '@/shared/test-utils/resolveAsyncServerTree';
import { EconomyContent } from '../_components/EconomyContent';

const SNAPSHOT: EconomySnapshot = {
    indicators: [
        {
            name: 'federalFunds',
            latest: { date: '2026-05-01', value: 5.33 },
            previous: null,
            trend: [],
        },
    ],
    treasury: { date: '2026-06-15', year2: 4.07, year10: 4.47 },
    calendar: [],
};

function calendarEvent(date: string, event: string) {
    return {
        date,
        event,
        country: 'US',
        impact: 'High',
        actual: null,
        estimate: null,
        previous: null,
        unit: '%',
        analyzedAt: null,
    };
}

async function renderContent() {
    const { act } = await import('@testing-library/react');
    await act(async () => {
        render(await resolveAsyncServerTree(await EconomyContent()));
    });
}

beforeEach(() => {
    vi.clearAllMocks();
    captured.events = [];
    vi.mocked(getEconomySnapshotStatic).mockResolvedValue(SNAPSHOT);
    vi.mocked(getCalendarFromDb).mockResolvedValue([
        calendarEvent('2026-12-15 13:30:00', 'Inflation Rate MoM (Nov)'),
        calendarEvent('2027-01-27 19:00:00', 'Fed Interest Rate Decision'),
        calendarEvent('2026-12-16 13:30:00', 'Retail Sales MoM (Nov)'),
    ] as never);
    vi.mocked(loadCalendarHintsStatic).mockResolvedValue(
        buildCalendarHints(buildExpectationsDisplay(fullInput()))
    );
    vi.mocked(loadLatestArticleLinkStatic).mockResolvedValue(null);
});

describe('EconomyContent: 캘린더 행의 시장 기대', () => {
    it('물가 발표 행에는 예측시장 참가자 전망의 최상위 구간 확률을 붙인다', async () => {
        await renderContent();

        const cpi = captured.events.find(
            event => event.event === 'Inflation Rate MoM (Nov)'
        );
        expect(cpi?.expectationHint).toBe('예측시장 참가자 전망 0.2~0.3% 60%');
        expect(cpi?.expectationHint).not.toContain('반영');
    });

    it('금리 결정 행에는 금리 선물 기준 확률과 반영 정도를 함께 말한다', async () => {
        await renderContent();

        const fomc = captured.events.find(
            event => event.event === 'Fed Interest Rate Decision'
        );
        expect(fomc?.expectationHint).toMatch(
            /^금리 선물 25bp 인상 75%, .*가격에 반영됐어요$/
        );
    });

    it('맞는 시장 기대가 없는 발표 행은 그대로 둔다', async () => {
        await renderContent();

        const retail = captured.events.find(
            event => event.event === 'Retail Sales MoM (Nov)'
        );
        expect(retail).not.toHaveProperty('expectationHint');
    });

    it('시장 기대 줄을 읽지 못해도(빈 값) 캘린더는 힌트 없이 그대로 나간다', async () => {
        vi.mocked(loadCalendarHintsStatic).mockResolvedValue([]);

        await renderContent();

        expect(captured.events).toHaveLength(3);
        expect(captured.events.some(event => 'expectationHint' in event)).toBe(
            false
        );
    });
});

describe('EconomyContent: 가장 최근 마감 시황 글 링크', () => {
    it('글이 있으면 제목과 함께 시황 글로 가는 링크를 둔다', async () => {
        vi.mocked(loadLatestArticleLinkStatic).mockResolvedValue({
            slug: '2026-12-10',
            title: '12월 10일 미국 증시 마감',
            summary: null,
        });

        await renderContent();

        const link = screen.getByRole('link', {
            name: /12월 10일 미국 증시 마감/,
        });
        expect(link).toHaveAttribute('href', '/market/daily/us/2026-12-10');
    });

    it('글이 없으면 링크 자리도 없다', async () => {
        await renderContent();

        expect(
            screen.queryByRole('link', { name: /증시 마감/ })
        ).not.toBeInTheDocument();
    });
});
