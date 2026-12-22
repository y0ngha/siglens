// @vitest-environment jsdom
// 👍/👎 버튼이 서버 액션 모듈을 import한다. 이 파일은 `@/shared/config/time` 등을 부분 목으로 두므로
// 액션의 서버 쪽 의존이 그 목과 부딪히지 않게 액션 자체를 비운다(이 파일은 버튼을 누르지 않는다).
vi.mock('@/entities/feedback/actions/submitAiFeedbackAction', () => ({
    submitAiFeedbackAction: vi.fn(),
}));
vi.mock('@/entities/feedback/actions/updateAiFeedbackAction', () => ({
    updateAiFeedbackAction: vi.fn(),
}));
vi.mock('@/shared/ui/MarkdownText', () => ({
    MarkdownText: ({ children }: { children: React.ReactNode }) => (
        <span>{children}</span>
    ),
}));
vi.mock('@/shared/ui/EyeIcon', () => ({
    EyeIcon: () => <span data-testid="eye-icon" />,
}));
vi.mock('@/shared/ui/InfoTooltip', () => ({
    InfoTooltip: ({ children }: { children: React.ReactNode }) => (
        <span data-testid="info-tooltip">{children}</span>
    ),
}));
vi.mock('@/shared/lib/cn', () => ({
    cn: (...args: unknown[]) =>
        args
            .flat()
            .filter(a => typeof a === 'string' && a.length > 0)
            .join(' '),
}));
vi.mock('@/shared/lib/trendline', () => ({
    TRENDLINE_DIRECTION_LABEL_KEY: {
        ascending: 'ascending',
        descending: 'descending',
    },
}));
// 미터 노출 중복 억제는 KST 날짜 계산(etTimeUtils)을 끌어와 아래 time 목에 없는 상수를
// 읽는다. 이 파일의 관심사가 아니므로 모듈째 막는다.
vi.mock('@/shared/lib/funnel/shownDedupe', () => ({
    claimShownToday: () => false,
}));
vi.mock('@/shared/config/time', () => ({
    MS_PER_SECOND: 1000,
    SECONDS_PER_MINUTE: 60,
}));
vi.mock('@/shared/lib/formatAnalyzedAt', () => ({
    formatAnalyzedAt: () => '1시간 전',
}));
vi.mock('@/entities/analysis/lib/staleThreshold', () => ({
    isAnalysisStale: vi.fn(() => false),
}));
// indicatorCount는 이제 AnalysisPanel에 prop으로 전달한다.
// useSymbolPageContext / ANALYSIS_PHASES / ANALYSIS_TIPS mock이 더 이상 필요 없다.
vi.mock('../AnalysisProgress', () => ({
    AnalysisProgress: ({
        indicatorCount,
        skillCount,
    }: {
        indicatorCount: number;
        skillCount: number;
    }) => (
        <div
            data-testid="analysis-progress"
            data-indicator-count={indicatorCount}
            data-skill-count={skillCount}
        />
    ),
}));
vi.mock('../AnalysisToast', () => ({
    AnalysisToast: () => null,
}));
vi.mock('../StaleAnalysisBanner', () => ({
    StaleAnalysisBanner: () => <div data-testid="stale-banner" />,
}));
vi.mock('@/widgets/analysis/utils/parseStructuredSummary', () => ({
    parseStructuredSummary: () => null,
}));
vi.mock('@/widgets/analysis/utils/buildExpertAnalysisReport', () => ({
    buildExpertAnalysisReport: () => 'report text',
}));
vi.mock('@/widgets/analysis/utils/trendUtils', () => ({
    resolveTrendDisplay: (t: string | null | undefined) =>
        t === 'bullish' ? { label: '강세', color: '', bgColor: '' } : null,
}));
vi.mock('@/widgets/analysis/utils/signalUtils', () => ({
    resolveStrengthDisplay: () => null,
}));

import { render, screen, fireEvent, act } from '@testing-library/react';
import type {
    ActionRecommendation,
    AnalysisResponse,
    ClusteredKeyLevels,
    MeasuredBaseRate,
    PatternResult,
    StrategyResult,
    Timeframe,
} from '@y0ngha/siglens-core';
import {
    CRYPTO_SESSION,
    US_EQUITY_SESSION,
    measuredBaseRateFor,
} from '@y0ngha/siglens-core';
import { NextIntlClientProvider } from 'next-intl';
import React from 'react';
import { buildFallbackAnalysis } from '@/entities/analysis/lib/fallbackAnalysis';
import { isAnalysisStale } from '@/entities/analysis/lib/staleThreshold';
import { KR_EQUITY_SESSION } from '@/shared/api/market/sessionSpecFor';
import { LocaleProvider } from '@/shared/i18n/LocaleContext';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { catalogTranslator } from '@/shared/test-utils/catalogTranslator';
import { catalogMessage, koMessage } from '@/shared/test-utils/koMessage';
import { MESSAGE_CATALOGS } from '@/shared/test-utils/messageCatalogs';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { renderWithoutAct } from '@/shared/test-utils/renderWithoutAct';
import { AnalysisPanel } from '../AnalysisPanel';

// 폴백은 이제 로케일별 빌더다 — 예전 `FALLBACK_ANALYSIS` 상수는 한국어 요약을
// 들고 있어 `/en/AAPL`이 영어 화면에 한국어 폴백을 렌더했다.
const FALLBACK_ANALYSIS = buildFallbackAnalysis(
    catalogTranslator('entities.analysis.fallback', 'ko')('unavailable')
);

function makeAnalysis(
    overrides: Partial<AnalysisResponse> = {}
): AnalysisResponse {
    return {
        summary: '요약 텍스트',
        trend: 'bullish',
        riskLevel: 'medium',
        indicatorResults: [],
        patternSummaries: [],
        strategyResults: [],
        trendlines: [],
        priceTargets: { bullish: null, bearish: null },
        actionRecommendation: undefined,
        analyzedAt: '2025-01-01T00:00:00Z',
        ...overrides,
    } as AnalysisResponse;
}

const EMPTY_KEY_LEVELS: ClusteredKeyLevels = {
    support: [],
    resistance: [],
};

const makeActionRecommendation = (
    overrides: Partial<ActionRecommendation> = {}
): ActionRecommendation => ({
    positionAnalysis: '현재 위치 분석',
    entry: '진입 전략',
    exit: '청산 전략',
    riskReward: '손익비',
    entryRecommendation: 'wait',
    planState: {
        position: 'above_zone',
        distanceAtr: 1.2,
        atr: 2,
        stopDistanceAtr: 1.1,
        stopBasis: 'model',
    },
    ...overrides,
});

const makePattern = (
    overrides: Partial<PatternResult> = {}
): PatternResult => ({
    id: 'pattern-1',
    patternName: 'ascending-triangle',
    skillName: '상승 삼각형',
    detected: true,
    trend: 'bullish',
    summary: '패턴 설명',
    confidenceWeight: 0.92,
    ...overrides,
});

const makeStrategy = (
    overrides: Partial<StrategyResult> = {}
): StrategyResult => ({
    id: 'strategy-1',
    strategyName: 'Breakout',
    trend: 'bullish',
    summary: '전략 설명',
    confidenceWeight: 0.85,
    ...overrides,
});

describe('AnalysisPanel', () => {
    it('renders the summary text when not in progress', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(screen.getByText('요약 텍스트')).toBeInTheDocument();
    });

    it('비회원 글에서 가린 가격 문장을 빼고 한 줄로 알린다', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    summary: '흐름은 약해요. 지지선은 •••달러예요.',
                    strategyResults: [
                        makeStrategy({ summary: '저항은 •••달러예요.' }),
                    ],
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                lockedInfoDepth={['partial_detail']}
            />
        );

        expect(screen.getByText('흐름은 약해요.')).toBeInTheDocument();
        expect(screen.queryByText(/•••/)).toBeNull();
        const notice = koMessage('widgets.analysis.panel.lockedSentences');
        expect(screen.getAllByText(notice)).toHaveLength(1);

        // 설명이 통째로 빠진 카드는 빈칸 대신 같은 알림을 보인다.
        fireEvent.click(screen.getByRole('button', { name: /Breakout/ }));
        expect(screen.getAllByText(notice)).toHaveLength(2);
    });

    it('설명이 원래 빈 카드에는 회원 전용 알림을 두지 않는다', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    patternSummaries: [makePattern({ summary: '' })],
                    strategyResults: [makeStrategy({ summary: '' })],
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );
        for (const name of [/상승 삼각형/, /Breakout/]) {
            fireEvent.click(screen.getByRole('button', { name }));
        }

        expect(
            screen.queryByText(
                koMessage('widgets.analysis.panel.lockedSentences')
            )
        ).toBeNull();
    });

    it('가린 가격이 없으면 알림을 두지 않는다', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(
            screen.queryByText(
                koMessage('widgets.analysis.panel.lockedSentences')
            )
        ).toBeNull();
    });

    /**
     * 스킬명은 `skills/**.md` front-matter라 36개가 한국어다. 아코디언 제목이라
     * 영어 페이지에서 눈에 바로 띈다. 문자열 자체는 dedupe 키로도 쓰여 못 바꾸므로
     * **표시 시점**에만 치환하는지, 카탈로그에 없는 이름은 원문으로 남는지 본다.
     */
    it('en: 한국어 스킬명은 카탈로그로, 영문 스킬명은 원문 그대로', () => {
        renderWithIntl(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    patternSummaries: [
                        makePattern({ skillName: '상승삼각형' }),
                        makePattern({
                            id: 'pattern-2',
                            skillName: 'RSI Signal Guide',
                        }),
                    ],
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />,
            { locale: 'en' }
        );

        expect(
            screen.getByText(
                catalogMessage('en', 'shared.skillName.상승삼각형')
            )
        ).toBeInTheDocument();
        expect(screen.getByText('RSI Signal Guide')).toBeInTheDocument();
        expect(screen.queryByText('상승삼각형')).not.toBeInTheDocument();
    });

    it('shows a single consolidated upsell card with exactly one signup CTA for free', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                skillCount={42}
                lockedInfoDepth={['partial_detail']}
            />
        );

        // Friendly curiosity-hook title for the free upsell card.
        expect(
            screen.getByText(/더 깊은 분석이 궁금하신가요\?/)
        ).toBeInTheDocument();
        // Member skill total is threaded from countSkillFiles.
        expect(
            screen.getByText(
                /회원가입하면 42개 분석 기법을 모두 적용한 상세 분석을 받아볼 수 있어요/
            )
        ).toBeInTheDocument();
        // The member-only detail items are folded into the same card.
        expect(screen.getByText(/보조지표 상세 분석/)).toBeInTheDocument();
        // The two former cards were consolidated into one, so a free user now
        // sees exactly ONE signup CTA (no duplicate call to action).
        const signupLinks = screen.getAllByRole('link', {
            name: koMessage('widgets.analysis.AnalysisPanel.ecb4cc'),
        });
        expect(signupLinks).toHaveLength(1);
        expect(signupLinks[0]).toHaveAttribute('href', '/signup');
    });

    it('falls back to a countless message when the member skill total is unavailable (0)', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                skillCount={0}
                lockedInfoDepth={['partial_detail']}
            />
        );

        // Degraded skill catalogue: never promise "0개 분석 기법".
        expect(screen.queryByText(/0개 분석 기법/)).not.toBeInTheDocument();
        expect(
            screen.getByText(
                /회원가입하면 모든 분석 기법을 적용한 상세 분석을 받아볼 수 있어요/
            )
        ).toBeInTheDocument();
    });

    it('does not show the upsell card for members (nothing locked)', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                skillCount={42}
                lockedInfoDepth={[]}
            />
        );

        expect(
            screen.queryByText(/더 깊은 분석이 궁금하신가요\?/)
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole('link', {
                name: koMessage('widgets.analysis.AnalysisPanel.ecb4cc'),
            })
        ).not.toBeInTheDocument();
    });

    it('hides the skill-detected count for free tier but keeps the indicator count', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                indicatorCount={39}
                lockedInfoDepth={['partial_detail']}
            />
        );

        expect(
            screen.queryByText(/신호가 나온 분석 기법/)
        ).not.toBeInTheDocument();
        expect(screen.getByText(/보조지표 39종 적용/)).toBeInTheDocument();
    });

    it('shows the skill-detected count for members', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                indicatorCount={39}
                lockedInfoDepth={[]}
            />
        );

        expect(screen.getByText(/신호가 나온 분석 기법/)).toBeInTheDocument();
        expect(screen.getByText(/보조지표 39종 적용/)).toBeInTheDocument();
    });

    it('does not show a signup lock when lockedInfoDepth is empty (e.g. shared snapshot)', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                lockedInfoDepth={[]}
            />
        );

        expect(
            screen.queryByText(/더 깊은 분석이 궁금하신가요\?/)
        ).not.toBeInTheDocument();
    });

    // BLOCKER 1 regression guard: hasLockedDetails must derive from
    // lockedInfoDepth alone, with no separate "showLockedSignup"/tier-hydration
    // signal that could leave gated fields rendered on an SSR/pre-hydration
    // pass. AnalysisPanel accepts no such signal any more, so passing only
    // lockedInfoDepth (as ChartContent does immediately from
    // initialLockedInfoDepth, before tier hydration resolves) already
    // reproduces that pass; this test locks the gate to that single source.
    it('masks the volatility badge and action recommendation section when locked, not just showing the teaser', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    riskLevel: 'medium',
                    actionRecommendation: makeActionRecommendation(),
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                lockedInfoDepth={['partial_detail', 'full_detail']}
            />
        );

        // The single consolidated upsell card is present with one CTA.
        expect(
            screen.getByText(/더 깊은 분석이 궁금하신가요\?/)
        ).toBeInTheDocument();
        const signupLinks = screen.getAllByRole('link', {
            name: koMessage('widgets.analysis.AnalysisPanel.ecb4cc'),
        });
        expect(signupLinks).toHaveLength(1);
        expect(signupLinks[0]).toHaveAttribute('href', '/signup');

        // The gated values themselves must be removed, not merely covered by
        // the upsell card: volatility badge (hasLockedPartialDetail) and the
        // action recommendation section (hasLockedActionDetail).
        expect(screen.queryByText('보통')).not.toBeInTheDocument();
        expect(
            screen.queryByText(
                koMessage('widgets.analysis.AnalysisPanel.034be7')
            )
        ).not.toBeInTheDocument();
    });

    it('renders "AI 분석" heading', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(
            screen.getByText(koMessage('widgets.analysis.AnalysisPanel.f0cdeb'))
        ).toBeInTheDocument();
    });

    it('renders the volatility grade', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({ riskLevel: 'high' })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(screen.getByText('높음')).toBeInTheDocument();
    });

    it('renders AnalysisProgress when showProgress is true', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                showProgress={true}
            />
        );

        expect(screen.getByTestId('analysis-progress')).toBeInTheDocument();
        expect(screen.queryByText('요약 텍스트')).not.toBeInTheDocument();
    });

    it('진행 화면에 보조지표·스킬 수를 그대로 넘긴다(업셀과 같은 값)', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                showProgress={true}
                indicatorCount={37}
                skillCount={89}
            />
        );

        const progress = screen.getByTestId('analysis-progress');
        expect(progress).toHaveAttribute('data-indicator-count', '37');
        expect(progress).toHaveAttribute('data-skill-count', '89');
    });

    describe('stale 판정에 시장 세션을 넘긴다(marketProfile 배선)', () => {
        beforeEach(() => {
            vi.mocked(isAnalysisStale).mockClear();
        });

        const renderWithProfile = (
            marketProfile?: 'us-equity' | 'kr-equity' | 'crypto'
        ): void => {
            render(
                <AnalysisPanel
                    showCopyReport
                    symbol="AAPL"
                    analysis={makeAnalysis()}
                    keyLevels={EMPTY_KEY_LEVELS}
                    timeframe="1Day"
                    marketProfile={marketProfile}
                    onReanalyze={vi.fn()}
                />
            );
        };

        it.each([
            ['us-equity', US_EQUITY_SESSION],
            ['kr-equity', KR_EQUITY_SESSION],
            ['crypto', CRYPTO_SESSION],
        ] as const)(
            '%s 프로필이면 그 시장의 세션으로 판정한다',
            async (profile, session) => {
                renderWithProfile(profile);

                await vi.waitFor(() =>
                    expect(
                        vi
                            .mocked(isAnalysisStale)
                            .mock.calls.find(([, , , s]) => s === session)
                    ).toBeDefined()
                );
            }
        );

        it('프로필이 없으면 세션 없이(시계 판정만) 호출한다', async () => {
            renderWithProfile(undefined);

            await vi.waitFor(() =>
                expect(
                    vi.mocked(isAnalysisStale).mock.calls.length
                ).toBeGreaterThan(0)
            );
            expect(
                vi
                    .mocked(isAnalysisStale)
                    .mock.calls.filter(([, , , s]) => s !== undefined)
            ).toEqual([]);
        });
    });

    describe('stale 배너 첫 렌더', () => {
        afterEach(() => {
            vi.mocked(isAnalysisStale).mockReturnValue(false);
        });

        it('stale 분석이면 첫 동기 커밋에 배너가 이미 있다 — 패널이 그려진 뒤에 끼어들지 않는다(CLS)', () => {
            vi.mocked(isAnalysisStale).mockReturnValue(true);
            renderWithoutAct(
                <LocaleProvider locale={DEFAULT_LOCALE}>
                    <NextIntlClientProvider
                        locale={DEFAULT_LOCALE}
                        messages={MESSAGE_CATALOGS[DEFAULT_LOCALE]}
                        timeZone="Asia/Seoul"
                    >
                        <AnalysisPanel
                            showCopyReport
                            symbol="AAPL"
                            analysis={makeAnalysis()}
                            keyLevels={EMPTY_KEY_LEVELS}
                            timeframe="1Day"
                            onReanalyze={vi.fn()}
                        />
                    </NextIntlClientProvider>
                </LocaleProvider>,
                container => {
                    expect(
                        container.querySelector('[data-testid="stale-banner"]')
                    ).not.toBeNull();
                }
            );
        });
    });

    it('뒤에서 새 분석을 받는 중이면 다시 분석하기를 막는다', () => {
        const onReanalyze = vi.fn();
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                onReanalyze={onReanalyze}
                isReceiving
            />
        );
        const button = screen.getByRole('button', {
            name: koMessage('widgets.analysis.panel.analyzing'),
        });
        expect(button).toHaveAttribute('aria-disabled', 'true');
        fireEvent.click(button);
        expect(onReanalyze).not.toHaveBeenCalled();
    });

    it('renders the reanalyze button when onReanalyze is provided', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                onReanalyze={vi.fn()}
            />
        );

        expect(
            screen.getByRole('button', { name: /다시 분석하기/ })
        ).toBeInTheDocument();
    });

    it('재분석 버튼에 포인터가 올라가거나 포커스가 가면 onReanalyzeIntent를 부른다', () => {
        const onReanalyzeIntent = vi.fn();
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                onReanalyze={vi.fn()}
                onReanalyzeIntent={onReanalyzeIntent}
            />
        );
        const button = screen.getByRole('button', { name: /다시 분석하기/ });

        fireEvent.pointerEnter(button);
        fireEvent.focus(button);

        expect(onReanalyzeIntent).toHaveBeenCalledTimes(2);
    });

    it('endActions는 평가 버튼 뒤, "다시 분석하기" 앞에 놓인다', () => {
        render(
            <AnalysisPanel
                showCopyReport={false}
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                onReanalyze={vi.fn()}
                endActions={<span data-testid="next-actions">next</span>}
            />
        );

        const next = screen.getByTestId('next-actions');
        const reanalyze = screen.getByRole('button', { name: /다시 분석하기/ });
        expect(
            next.compareDocumentPosition(reanalyze) &
                Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
    });

    it('분석 중에는 이전 결과의 분석 시각과 변동성 대신 자리표시줄을 그린다', () => {
        const { container } = render(
            <AnalysisPanel
                showCopyReport={false}
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                isAnalyzing
                showProgress
            />
        );

        expect(container.querySelector('time')).toBeNull();
        expect(screen.queryByText('1시간 전')).toBeNull();
        expect(screen.queryByText('변동성')).toBeNull();
        expect(
            container.querySelector('[data-analysis-header-pending]')
        ).not.toBeNull();
    });

    it('does not render the reanalyze button when onReanalyze is not provided', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(
            screen.queryByRole('button', { name: /다시 분석하기/ })
        ).not.toBeInTheDocument();
    });

    it('shows "감지된 패턴 없음" when no patterns detected', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({ patternSummaries: [] })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(
            screen.getByText(koMessage('widgets.analysis.AnalysisPanel.8d481f'))
        ).toBeInTheDocument();
    });

    it('shows analyzed time', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(screen.getByText('1시간 전')).toBeInTheDocument();
    });

    it('renders detected patterns as accordion items', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    patternSummaries: [
                        makePattern(),
                        makePattern({
                            id: 'p2',
                            skillName: '이중 바닥',
                            detected: false,
                        }),
                    ],
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(screen.getByText('상승 삼각형')).toBeInTheDocument();
        expect(screen.queryByText('이중 바닥')).not.toBeInTheDocument();
    });

    it('never shows the literature confidence badge on pattern cards, locked or not', () => {
        const analysis = makeAnalysis({
            patternSummaries: [makePattern({ confidenceWeight: 0.9 })],
        });
        const { unmount } = render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={analysis}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                lockedInfoDepth={[]}
            />
        );

        expect(screen.getByText('상승 삼각형')).toBeInTheDocument();
        expect(
            screen.queryByText(
                koMessage('widgets.analysis.panel.confidenceHigh')
            )
        ).not.toBeInTheDocument();
        expect(
            screen.queryByText(
                koMessage('widgets.analysis.panel.confidenceMedium')
            )
        ).not.toBeInTheDocument();
        unmount();

        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    patternSummaries: [makePattern({ confidenceWeight: 0 })],
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                lockedInfoDepth={['partial_detail', 'confidence']}
            />
        );
        expect(screen.getByText('상승 삼각형')).toBeInTheDocument();
        expect(
            screen.queryByText(
                koMessage('widgets.analysis.panel.confidenceMedium')
            )
        ).not.toBeInTheDocument();
    });

    describe('pattern card base rate line', () => {
        const ROW: MeasuredBaseRate = {
            subject: 'chart_pattern',
            key: 'double_bottom',
            n: 612,
            eventShare: 0.2031,
            placeboShare: 0.2142,
            difference: { mean: -0.0111, low: -0.0561, high: 0.0351 },
            verdict: 'no_edge',
            scope: {
                timeframe: '1Day',
                symbols: 65,
                from: '2018-12-28',
                to: '2026-08-27',
            },
        };

        const openPattern = (
            pattern: PatternResult,
            timeframe: Timeframe = '1Day',
            overlaySourceRefs?: ReadonlySet<string>
        ) => {
            render(
                <AnalysisPanel
                    showCopyReport
                    symbol="AAPL"
                    analysis={makeAnalysis({ patternSummaries: [pattern] })}
                    keyLevels={EMPTY_KEY_LEVELS}
                    timeframe={timeframe}
                    overlaySourceRefs={overlaySourceRefs}
                />
            );
            fireEvent.click(screen.getByText('상승 삼각형'));
        };

        it('writes the measured shares and the case count next to the same-distance placebo', () => {
            openPattern(makePattern({ baseRate: ROW }));
            expect(
                screen.getByText(
                    '이 모양 뒤 목표 가격이 무효화 가격보다 먼저 닿은 비율 20.3% (다른 날에 같은 폭으로 잡은 목표는 21.4%, 612건)'
                )
            ).toBeInTheDocument();
            expect(screen.queryByText(/표본이 적어/)).not.toBeInTheDocument();
        });

        it('says so when the row is the pooled one for a small family', () => {
            openPattern(makePattern({ baseRate: { ...ROW, key: 'pooled' } }));
            expect(
                screen.getByText(
                    koMessage('widgets.analysis.baseRate.pooledNote')
                )
            ).toBeInTheDocument();
        });

        it('fills a card stored before the field existed from the shipped table', () => {
            const expected = measuredBaseRateFor(
                'chart_pattern',
                'ascending-triangle',
                '1Day'
            );
            openPattern(makePattern({ baseRate: undefined }));
            expect(expected).not.toBeNull();
            expect(
                screen.getByText(
                    /이 모양 뒤 목표 가격이 무효화 가격보다 먼저 닿은 비율/
                )
            ).toBeInTheDocument();
            expect(
                screen.getByText(
                    new RegExp(`${expected?.n.toLocaleString('en-US')}건`)
                )
            ).toBeInTheDocument();
        });

        it('keeps the pooled note off a pattern-own row even when its verdict is insufficient_sample', () => {
            // 숫자가 그 패턴 자기 측정이면 "패턴 전체 기준"은 거짓이다(에이전트 `pooled`와 같은 규칙).
            openPattern(
                makePattern({
                    baseRate: { ...ROW, verdict: 'insufficient_sample' },
                })
            );
            expect(screen.queryByText(/표본이 적어/)).not.toBeInTheDocument();
            expect(
                screen.getByText(
                    koMessage('widgets.analysis.baseRate.verdictNoEdge')
                )
            ).toBeInTheDocument();
        });

        it('says plainly there is no measured edge for a no_edge row', () => {
            openPattern(makePattern({ baseRate: ROW }));
            expect(
                screen.getByText(
                    koMessage('widgets.analysis.baseRate.verdictNoEdge')
                )
            ).toBeInTheDocument();
        });

        it('says the same and that the sample is small for an insufficient_sample row', () => {
            openPattern(
                makePattern({
                    baseRate: {
                        ...ROW,
                        key: 'pooled',
                        verdict: 'insufficient_sample',
                    },
                })
            );
            expect(
                screen.getByText(
                    koMessage('widgets.analysis.baseRate.pooledNote')
                )
            ).toBeInTheDocument();
            expect(
                screen.getByText(
                    koMessage('widgets.analysis.baseRate.verdictNoEdge')
                )
            ).toBeInTheDocument();
        });

        it('says it beat the comparison but promises nothing for a beats_placebo row', () => {
            openPattern(
                makePattern({ baseRate: { ...ROW, verdict: 'beats_placebo' } })
            );
            expect(
                screen.getByText(
                    koMessage('widgets.analysis.baseRate.verdictBeats')
                )
            ).toBeInTheDocument();
            expect(
                screen.queryByText(/더 잘 닿지는 않았어요/)
            ).not.toBeInTheDocument();
        });

        it('says it was not measured when core attached null (non-daily bars)', () => {
            openPattern(makePattern({ baseRate: null }), '1Hour');
            expect(
                screen.getByText(
                    koMessage('widgets.analysis.baseRate.levelNotMeasured')
                )
            ).toBeInTheDocument();
            expect(
                screen.queryByText(/이 모양 뒤 목표 가격이/)
            ).not.toBeInTheDocument();
        });

        it('explains the faded reference target line once, only when such a line is drawn', () => {
            openPattern(
                makePattern({ id: 'p1', baseRate: ROW }),
                '1Day',
                new Set(['p1'])
            );
            expect(screen.getAllByText(/참고 목표선은/)).toHaveLength(1);
        });

        it('does not explain a reference target line when none is drawn for the card', () => {
            openPattern(makePattern({ id: 'p1', baseRate: ROW }));
            expect(screen.queryByText(/참고 목표선은/)).not.toBeInTheDocument();
        });

        it('does not explain it when the card beats its placebo', () => {
            openPattern(
                makePattern({
                    id: 'p1',
                    baseRate: { ...ROW, verdict: 'beats_placebo' },
                }),
                '1Day',
                new Set(['p1'])
            );
            expect(screen.queryByText(/참고 목표선은/)).not.toBeInTheDocument();
        });
    });

    it('hides the confidence badge on strategy items when confidence is locked (free tier)', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    strategyResults: [makeStrategy({ confidenceWeight: 0 })],
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                lockedInfoDepth={['partial_detail', 'confidence']}
            />
        );

        expect(screen.getByText('Breakout')).toBeInTheDocument();
        expect(
            screen.queryByText(
                koMessage('widgets.analysis.panel.confidenceMedium')
            )
        ).not.toBeInTheDocument();
        expect(
            screen.queryByText(
                koMessage('widgets.analysis.panel.confidenceHigh')
            )
        ).not.toBeInTheDocument();
    });

    it('shows the confidence badge on strategy items for members (confidence unlocked)', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    strategyResults: [makeStrategy({ confidenceWeight: 0.9 })],
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                lockedInfoDepth={[]}
            />
        );

        expect(screen.getByText('Breakout')).toBeInTheDocument();
        expect(
            screen.getByText(koMessage('widgets.analysis.panel.confidenceHigh'))
        ).toBeInTheDocument();
    });

    it('expands pattern accordion to show summary and key prices', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    patternSummaries: [
                        makePattern({
                            keyPrices: [
                                { label: '목표가', price: 220.5 },
                                { label: '지지선', price: 200.0 },
                            ],
                            renderConfig: {
                                label: '기준 가격',
                                show: true,
                                type: 'line',
                                color: '#26a69a',
                            },
                        }),
                    ],
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        fireEvent.click(screen.getByText('상승 삼각형'));
        expect(screen.getByText('패턴 설명')).toBeInTheDocument();
        expect(
            screen.getByText(koMessage('widgets.analysis.AnalysisPanel.251228'))
        ).toBeInTheDocument();
    });

    it('가이드가 있는 패턴·전략은 펼친 본문에 "뜻 보기" 링크를 보인다', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    patternSummaries: [
                        makePattern({ skillName: 'Doji Pattern Guide' }),
                    ],
                    strategyResults: [
                        makeStrategy({ strategyName: '피봇 포인트' }),
                    ],
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(
            screen.queryByRole('link', { name: /뜻 보기/ })
        ).not.toBeInTheDocument();
        for (const toggle of screen
            .getAllByRole('button', { expanded: false })
            .filter(button =>
                /도지|피봇|Doji|Pivot/.test(button.textContent)
            )) {
            fireEvent.click(toggle);
        }

        const hrefs = screen
            .getAllByRole('link', { name: /뜻 보기/ })
            .map(link => link.getAttribute('href'));
        expect(hrefs).toEqual([
            '/guide/candlesticks/doji',
            '/guide/strategies/pivot-points',
        ]);
    });

    it('가이드가 없는 패턴에는 "뜻 보기" 링크가 없다', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    patternSummaries: [makePattern()],
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        fireEvent.click(screen.getByText('상승 삼각형'));
        expect(screen.getByText('패턴 설명')).toBeInTheDocument();
        expect(
            screen.queryByRole('link', { name: /뜻 보기/ })
        ).not.toBeInTheDocument();
    });

    it('renders strategy accordion items for detected strategies', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    strategyResults: [makeStrategy()],
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(screen.getByText('Breakout')).toBeInTheDocument();
    });

    it('filters strategies that overlap with pattern skill names', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    patternSummaries: [makePattern({ skillName: 'Breakout' })],
                    strategyResults: [
                        makeStrategy({ strategyName: 'Breakout' }),
                    ],
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        // The only strategy duplicates a detected pattern name ('Breakout'), so it
        // is de-duplicated out — confidence no longer gates inclusion.
        expect(screen.queryByText('전략')).not.toBeInTheDocument();
    });

    it('낮은 confidence 전략이 패턴 중복이 아니면 전략 섹션에 표시된다', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    strategyResults: [
                        makeStrategy({
                            strategyName: 'UniqueStrategy',
                            confidenceWeight: 0.2,
                        }),
                    ],
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );
        // A low-confidence strategy that does not duplicate a detected pattern is
        // shown — confidence is a display weight and never gates inclusion.
        expect(screen.getByText('UniqueStrategy')).toBeInTheDocument();
    });

    it('renders the plan state badge for a close inside the zone', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    actionRecommendation: makeActionRecommendation({
                        entryRecommendation: 'enter',
                        planState: {
                            position: 'in_zone',
                            distanceAtr: 0,
                            atr: 2,
                            stopDistanceAtr: 1.1,
                            stopBasis: 'model',
                        },
                    }),
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(
            screen.getByText(koMessage('widgets.analysis.planState.label'))
        ).toBeInTheDocument();
        expect(
            screen.getByText(koMessage('widgets.analysis.planState.inZone'))
        ).toBeInTheDocument();
        expect(
            screen.getByText(koMessage('widgets.analysis.AnalysisPanel.034be7'))
        ).toBeInTheDocument();
    });

    it('labels the grade in the header as volatility, not risk', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({ riskLevel: 'high' })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(screen.getByText('변동성')).toBeInTheDocument();
        expect(screen.queryByText('리스크')).not.toBeInTheDocument();
    });

    it('does not show the legacy verdict labels any more', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    actionRecommendation: makeActionRecommendation({
                        entryRecommendation: 'enter',
                    }),
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(screen.queryByText('지금 진입')).not.toBeInTheDocument();
        expect(screen.queryByText('관망')).not.toBeInTheDocument();
        expect(screen.queryByText('진입 보류')).not.toBeInTheDocument();
    });

    it('renders action recommendation text fields', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    actionRecommendation: makeActionRecommendation({
                        positionAnalysis: '현재 위치 분석 내용',
                        entry: '분할 매수 진입 검토',
                        exit: '손절 가격 확인',
                        riskReward: '리스크 대비 리워드',
                    }),
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(screen.getByText('현재 위치')).toBeInTheDocument();
        expect(screen.getByText('진입 전략')).toBeInTheDocument();
        expect(screen.getByText('청산 전략')).toBeInTheDocument();
        expect(screen.getByText('손익비')).toBeInTheDocument();
    });

    it('renders reconciledLevels when present', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    actionRecommendation: makeActionRecommendation({
                        reconciledLevels: {
                            exit: '보정된 청산 전략',
                            riskReward: '보정된 리스크',
                            reason: '보정 사유',
                        },
                    }),
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(
            screen.getByText(koMessage('widgets.analysis.AnalysisPanel.b3df82'))
        ).toBeInTheDocument();
        expect(screen.getByText('보정된 청산 전략')).toBeInTheDocument();
    });

    it('does not render reconciledLevels when exit and riskReward are empty', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    actionRecommendation: makeActionRecommendation({
                        reconciledLevels: {
                            exit: '',
                            riskReward: '',
                            reason: '',
                        },
                    }),
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(
            screen.queryByText(
                koMessage('widgets.analysis.AnalysisPanel.b3df82')
            )
        ).not.toBeInTheDocument();
    });

    it('renders key levels (support and resistance)', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={{
                    support: [
                        {
                            price: 200,
                            reason: '20일선',
                            count: 1,
                            sources: [{ price: 200, reason: '20일선' }],
                        },
                    ],
                    resistance: [
                        {
                            price: 220,
                            reason: '고점 저항',
                            count: 2,
                            sources: [
                                { price: 220, reason: '고점 저항' },
                                { price: 220.5, reason: '피보나치' },
                            ],
                        },
                    ],
                }}
                timeframe="1Day"
            />
        );

        expect(
            screen.getByText(koMessage('widgets.analysis.AnalysisPanel.251228'))
        ).toBeInTheDocument();
        expect(screen.getByText('저항')).toBeInTheDocument();
        expect(screen.getByText('지지')).toBeInTheDocument();
    });

    it('renders PoC when present in key levels', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={{
                    support: [],
                    resistance: [],
                    poc: { price: 210, reason: '거래량 중심' },
                }}
                timeframe="1Day"
            />
        );

        expect(screen.getByText('PoC')).toBeInTheDocument();
        expect(screen.getByText('거래량 중심')).toBeInTheDocument();
    });

    it('renders trendlines when present', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    trendlines: [
                        {
                            direction: 'ascending',
                            start: { time: 1000, price: 180 },
                            end: { time: 2000, price: 200 },
                        },
                        {
                            direction: 'descending',
                            start: { time: 1000, price: 220 },
                            end: { time: 2000, price: 210 },
                        },
                    ],
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(screen.getByText('추세선')).toBeInTheDocument();
        // 방향 라벨은 이제 `shared.lib.trendline` 카탈로그에서 온다.
        expect(screen.getByText('상승 추세선')).toBeInTheDocument();
        expect(screen.getByText('하락 추세선')).toBeInTheDocument();
    });

    it('renders price targets when bullish targets exist', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    priceTargets: {
                        bullish: {
                            condition: '저항 돌파 시',
                            targets: [{ price: 230, basis: '확장 목표' }],
                        },
                        bearish: null,
                    },
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(screen.getByText('가격 목표')).toBeInTheDocument();
        expect(screen.getByText('상승')).toBeInTheDocument();
        expect(screen.getByText('저항 돌파 시')).toBeInTheDocument();
    });

    it('ETF는 etp 호가표로 40,125를 그대로, 표를 안 주면 주식 표로 40,150을 표시한다', () => {
        const analysis = makeAnalysis({
            priceTargets: {
                bullish: {
                    condition: '회복 시',
                    targets: [{ price: 40_125, basis: '확장 목표' }],
                },
                bearish: null,
            },
        });
        const { unmount } = render(
            <AnalysisPanel
                showCopyReport
                symbol="360750.KS"
                analysis={analysis}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                krxTickTable="etp"
            />
        );
        expect(screen.getByText('40,125')).toBeInTheDocument();
        unmount();

        render(
            <AnalysisPanel
                showCopyReport
                symbol="360750.KS"
                analysis={analysis}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );
        expect(screen.getByText('40,150')).toBeInTheDocument();
        expect(screen.queryByText('40,125')).not.toBeInTheDocument();
    });

    it('한국 종목은 레벨·목표가·추세선 가격을 호가 단위 정수로 표시한다', () => {
        // 2026-10-18 스크린샷: `240,300.00`, `271,192.31`, `205,325.00`처럼
        // 소수점과 호가 단위가 아닌 값이 찍혔다.
        render(
            <AnalysisPanel
                showCopyReport
                symbol="005930.KS"
                analysis={makeAnalysis({
                    trendlines: [
                        {
                            direction: 'descending',
                            start: { time: 1000, price: 363_000 },
                            end: { time: 2000, price: 271_192.31 },
                        },
                    ],
                    priceTargets: {
                        bullish: {
                            condition: '회복 시',
                            targets: [{ price: 240_300, basis: '유동성 풀' }],
                        },
                        bearish: {
                            condition: '이탈 시',
                            targets: [{ price: 205_325, basis: '카마릴라 S3' }],
                        },
                    },
                })}
                keyLevels={{
                    support: [
                        {
                            price: 202_500,
                            reason: '스탠다드 피봇 S1',
                            count: 1,
                            sources: [{ price: 202_500, reason: 'S1' }],
                        },
                    ],
                    resistance: [],
                    poc: { price: 56_663, reason: '거래량 중심' },
                }}
                timeframe="1Day"
            />
        );

        expect(screen.getByText('363,000 → 271,000')).toBeInTheDocument();
        expect(screen.getByText('240,500')).toBeInTheDocument();
        expect(screen.getByText('205,500')).toBeInTheDocument();
        expect(screen.getByText('202,500')).toBeInTheDocument();
        expect(screen.getByText('56,700')).toBeInTheDocument();
        expect(document.body.textContent).not.toMatch(/\d{3}\.\d{2}/);
    });

    it('renders price targets when bearish targets exist', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    priceTargets: {
                        bullish: null,
                        bearish: {
                            condition: '지지 이탈 시',
                            targets: [{ price: 190, basis: '하단 지지' }],
                        },
                    },
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(screen.getByText('가격 목표')).toBeInTheDocument();
        expect(screen.getByText('하락')).toBeInTheDocument();
    });

    it('renders indicator results', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    indicatorResults: [
                        {
                            indicatorName: 'RSI',
                            signals: [
                                {
                                    type: 'skill',
                                    trend: 'neutral',
                                    description: 'RSI 중립 영역',
                                },
                            ],
                        },
                    ],
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(
            screen.getByText(koMessage('widgets.analysis.AnalysisPanel.2a1bed'))
        ).toBeInTheDocument();
        expect(screen.getByText('RSI')).toBeInTheDocument();
        expect(screen.getByText('RSI 중립 영역')).toBeInTheDocument();
    });

    it('filters indicator results with empty name', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    indicatorResults: [
                        {
                            indicatorName: '',
                            signals: [
                                {
                                    type: 'skill',
                                    trend: 'neutral',
                                    description: 'hidden',
                                },
                            ],
                        },
                    ],
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(
            screen.queryByText(
                koMessage('widgets.analysis.AnalysisPanel.2a1bed')
            )
        ).not.toBeInTheDocument();
    });

    it('filters indicator results that overlap with pattern skillNames', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    patternSummaries: [makePattern({ skillName: 'RSI' })],
                    indicatorResults: [
                        {
                            indicatorName: 'RSI',
                            signals: [
                                {
                                    type: 'skill',
                                    trend: 'neutral',
                                    description: 'should not appear',
                                },
                            ],
                        },
                    ],
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(
            screen.queryByText(
                koMessage('widgets.analysis.AnalysisPanel.2a1bed')
            )
        ).not.toBeInTheDocument();
    });

    it('shows analyzing state with pulse indicator', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                isAnalyzing={true}
            />
        );

        expect(
            screen.getByText(koMessage('widgets.analysis.AnalysisPanel.f0cdeb'))
        ).toBeInTheDocument();
    });

    it('shows cooldown label on reanalyze button', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                onReanalyze={vi.fn()}
                reanalyzeCooldownUntil={Date.now() + 120000}
            />
        );

        expect(
            screen.getByText('2분 뒤에 다시 분석할 수 있어요')
        ).toBeInTheDocument();
    });

    it('counts the cooldown down on the button and re-enables it when the cooldown ends', () => {
        vi.useFakeTimers();
        try {
            render(
                <AnalysisPanel
                    showCopyReport
                    symbol="AAPL"
                    analysis={makeAnalysis()}
                    keyLevels={EMPTY_KEY_LEVELS}
                    timeframe="1Day"
                    onReanalyze={vi.fn()}
                    reanalyzeCooldownUntil={Date.now() + 2000}
                />
            );

            expect(
                screen.getByRole('button', {
                    name: '2초 뒤에 다시 분석할 수 있어요',
                })
            ).toHaveAttribute('aria-disabled', 'true');

            act(() => {
                vi.advanceTimersByTime(1000);
            });
            expect(
                screen.getByRole('button', {
                    name: '1초 뒤에 다시 분석할 수 있어요',
                })
            ).toHaveAttribute('aria-disabled', 'true');

            act(() => {
                vi.advanceTimersByTime(1000);
            });
            expect(
                screen.getByRole('button', {
                    name: koMessage('widgets.analysis.panel.reanalyze'),
                })
            ).toHaveAttribute('aria-disabled', 'false');
        } finally {
            vi.useRealTimers();
        }
    });

    // 포커스를 받은 버튼이 쿨다운·분석 시작으로 비활성이 될 때 `disabled`면 포커스가
    // body로 떨어진다 — aria-disabled로 막고 클릭은 핸들러가 거른다(REACT.md#AX-3).
    it('keeps the reanalyze button focusable while cooling down and ignores clicks', () => {
        const onReanalyze = vi.fn();
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                onReanalyze={onReanalyze}
                reanalyzeCooldownUntil={Date.now() + 120000}
            />
        );

        const button = screen
            .getByText(/뒤에 다시 분석할 수 있어요/)
            .closest('button')!;
        expect(button).toHaveAttribute('aria-disabled', 'true');
        expect(button).not.toBeDisabled();
        button.focus();
        fireEvent.click(button);
        expect(button).toHaveFocus();
        expect(onReanalyze).not.toHaveBeenCalled();
    });

    it('shows "분석 중" label on reanalyze button when analyzing', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                onReanalyze={vi.fn()}
                isAnalyzing={true}
            />
        );

        expect(
            screen.getByText(koMessage('widgets.analysis.panel.analyzing'))
        ).toBeInTheDocument();
    });

    it('toggles chart visibility via ActionRecommendationSection button', () => {
        const onVisibilityChange = vi.fn();
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    actionRecommendation: makeActionRecommendation(),
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                actionPricesVisible={true}
                onActionPricesVisibilityChange={onVisibilityChange}
            />
        );

        const chartButton = screen.getByRole('button', {
            name: koMessage('widgets.analysis.AnalysisPanel.cfbeac'),
        });
        expect(chartButton).toHaveAttribute('aria-pressed', 'true');
        fireEvent.click(chartButton);
        expect(onVisibilityChange).toHaveBeenCalledWith(false);
    });

    it('약세면 매수 계획의 상태 배지·보정 레벨·차트 가격선 토글을 그리지 않는다', () => {
        // 요약 카드의 무효화 기준·차트 가격선과 같은 판정(`showsLongPlanLevels`)이다.
        // 문단(포지션·진입·청산 설명)은 분석 본문이라 남는다.
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    trend: 'bearish',
                    actionRecommendation: makeActionRecommendation({
                        reconciledLevels: {
                            stopLoss: 199.4,
                            takeProfitPrices: [212.5],
                            exit: '보정된 청산 전략',
                            riskReward: '1:2',
                            reason: '손절가가 진입가 위에 있었습니다',
                        },
                    }),
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                actionPricesVisible={true}
                onActionPricesVisibilityChange={vi.fn()}
            />
        );

        expect(
            screen.getByText(koMessage('widgets.analysis.AnalysisPanel.034be7'))
        ).toBeInTheDocument();
        expect(screen.getByText('현재 위치 분석')).toBeInTheDocument();
        expect(
            screen.queryByText(koMessage('widgets.analysis.planState.label'))
        ).not.toBeInTheDocument();
        expect(
            screen.queryByText(
                koMessage('widgets.analysis.AnalysisPanel.b3df82')
            )
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole('button', {
                name: koMessage('widgets.analysis.AnalysisPanel.cfbeac'),
            })
        ).not.toBeInTheDocument();
    });

    // 토글은 이름 하나를 유지하고 상태는 aria-pressed로만 낸다(REACT.md#AX-3) —
    // 이름을 "숨기기/표시"로 바꾸면 상태가 이름과 aria-pressed로 두 번 읽힌다.
    it('keeps one accessible name for the chart toggle and reports state via aria-pressed', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    actionRecommendation: makeActionRecommendation(),
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                actionPricesVisible={false}
                onActionPricesVisibilityChange={vi.fn()}
            />
        );

        expect(
            screen.getByRole('button', {
                name: koMessage('widgets.analysis.AnalysisPanel.cfbeac'),
            })
        ).toHaveAttribute('aria-pressed', 'false');
    });

    /**
     * 공유 페이지(`views/share/ui/chart/ChartSharePanel`)는 이 핸들러를 넘기지 않는다.
     * 예전에는 그래도 버튼이 렌더돼, 눌러도 아무 일도 없는 컨트롤이 남아
     * 있었다 — 게다가 그 버튼이 숨기겠다고 말하는 가격선은 `StockChart`가
     * 그리는데 공유 페이지는 `ShareCandlestickChart`를 쓰므로 존재하지도 않는다.
     *
     * 이 케이스가 없으면 게이트를 지워도 스위트가 초록이다.
     */
    it('핸들러가 없으면 차트 토글을 렌더하지 않는다', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    actionRecommendation: makeActionRecommendation(),
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                actionPricesVisible={false}
            />
        );

        // 섹션 자체는 남아 있어야 한다 — 버튼만 사라진다.
        expect(
            screen.getByText(koMessage('widgets.analysis.AnalysisPanel.034be7'))
        ).toBeInTheDocument();
        expect(
            screen.queryByRole('button', { name: /차트 가격선/ })
        ).toBeNull();
    });

    it('handles copy report button click', async () => {
        const writeTextMock = vi.fn().mockResolvedValue(undefined);
        const originalClipboard = navigator.clipboard;
        Object.assign(navigator, {
            clipboard: { writeText: writeTextMock },
        });

        try {
            render(
                <AnalysisPanel
                    showCopyReport
                    symbol="AAPL"
                    analysis={makeAnalysis()}
                    keyLevels={EMPTY_KEY_LEVELS}
                    timeframe="1Day"
                />
            );

            const copyButton = screen.getByText(
                koMessage('widgets.analysis.AnalysisPanel.32f681')
            );
            await act(async () => {
                fireEvent.click(copyButton);
            });

            expect(writeTextMock).toHaveBeenCalledWith('report text');
            expect(screen.getByText('복사됨')).toBeInTheDocument();
        } finally {
            Object.assign(navigator, { clipboard: originalClipboard });
        }
    });

    it('shows copy failed state when clipboard fails', async () => {
        const originalClipboard = navigator.clipboard;
        Object.assign(navigator, {
            clipboard: {
                writeText: vi.fn().mockRejectedValue(new Error('denied')),
            },
        });

        try {
            render(
                <AnalysisPanel
                    showCopyReport
                    symbol="AAPL"
                    analysis={makeAnalysis()}
                    keyLevels={EMPTY_KEY_LEVELS}
                    timeframe="1Day"
                />
            );

            const copyButton = screen.getByText(
                koMessage('widgets.analysis.AnalysisPanel.32f681')
            );
            await act(async () => {
                fireEvent.click(copyButton);
            });

            expect(
                screen.getByText(
                    koMessage('widgets.analysis.AnalysisPanel.e815ab')
                )
            ).toBeInTheDocument();
            expect(
                screen.getByText(
                    koMessage('widgets.analysis.AnalysisPanel.c68843')
                )
            ).toBeInTheDocument();
        } finally {
            Object.assign(navigator, { clipboard: originalClipboard });
        }
    });

    it('does not copy when showProgress is true', async () => {
        const writeTextMock = vi.fn();
        Object.assign(navigator, {
            clipboard: { writeText: writeTextMock },
        });

        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                showProgress={true}
            />
        );

        // The button is disabled, but even if clicked the handler guards
        expect(writeTextMock).not.toHaveBeenCalled();
    });

    it('renders low volatility grade', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({ riskLevel: 'low' })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(screen.getByText('낮음')).toBeInTheDocument();
    });

    it('renders medium volatility grade', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({ riskLevel: 'medium' })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(screen.getByText('보통')).toBeInTheDocument();
    });

    it('expands and collapses strategy accordion', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    strategyResults: [makeStrategy()],
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        fireEvent.click(screen.getByText('Breakout'));
        expect(screen.getByText('전략 설명')).toBeInTheDocument();

        fireEvent.click(screen.getByText('Breakout'));
        expect(screen.queryByText('전략 설명')).not.toBeInTheDocument();
    });

    it('hides analyzed time when analyzedAt is not present', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({ analyzedAt: undefined })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(screen.queryByText('1시간 전')).not.toBeInTheDocument();
    });

    it('does not render action recommendation fields with empty values', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    actionRecommendation: makeActionRecommendation({
                        positionAnalysis: '',
                        entry: '진입 전략 텍스트',
                        exit: '',
                        riskReward: '',
                    }),
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(screen.queryByText('현재 위치')).not.toBeInTheDocument();
        expect(screen.getByText('진입 전략')).toBeInTheDocument();
    });

    it('renders confluence info tooltip for key levels with count > 1', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={{
                    support: [
                        {
                            price: 200,
                            reason: '20일선',
                            count: 3,
                            sources: [
                                { price: 200, reason: '20일선' },
                                { price: 200.5, reason: '피보나치' },
                                { price: 199.8, reason: '거래량' },
                            ],
                        },
                    ],
                    resistance: [],
                }}
                timeframe="1Day"
            />
        );

        expect(
            screen.getByText(koMessage('widgets.analysis.AnalysisPanel.251228'))
        ).toBeInTheDocument();
    });

    it('shows no plan badge on an old result without planState', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    actionRecommendation: makeActionRecommendation({
                        entryRecommendation: 'enter',
                        planState: undefined,
                    }),
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(
            screen.queryByText(koMessage('widgets.analysis.planState.label'))
        ).not.toBeInTheDocument();
        expect(screen.queryByText('지금 진입')).not.toBeInTheDocument();
        expect(
            screen.getByText(koMessage('widgets.analysis.AnalysisPanel.034be7'))
        ).toBeInTheDocument();
    });

    it('does not render price targets section when both are null', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    priceTargets: { bullish: null, bearish: null },
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(screen.queryByText('가격 목표')).not.toBeInTheDocument();
    });

    it('does not render price targets when targets arrays are empty', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    priceTargets: {
                        bullish: { condition: 'test', targets: [] },
                        bearish: { condition: 'test', targets: [] },
                    },
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
            />
        );

        expect(screen.queryByText('가격 목표')).not.toBeInTheDocument();
    });
});

describe('AnalysisPanel — 차트 작도 켜기/끄기 토글 (설계 2026-09-29)', () => {
    it('overlaySourceRefs에 속하고 콜백 3개가 모두 있는 카드에만 버튼을 렌더한다', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    patternSummaries: [
                        makePattern({ id: 'p1', skillName: 'Overlaid' }),
                        makePattern({ id: 'p2', skillName: 'Plain' }),
                    ],
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                overlaySourceRefs={new Set(['p1'])}
                onToggleOverlay={vi.fn()}
                onHighlightOverlay={vi.fn()}
                onClearOverlayHighlight={vi.fn()}
            />
        );

        const overlaidCard = screen
            .getByText('Overlaid')
            .closest('div')!.parentElement!;
        const plainCard = screen
            .getByText('Plain')
            .closest('div')!.parentElement!;
        expect(overlaidCard.querySelector('[aria-pressed]')).not.toBeNull();
        expect(plainCard.querySelector('[aria-pressed]')).toBeNull();
    });

    it('버튼에 오른쪽 여백 클래스(mr-2)가 붙어 옆 배지·카드 끝과 붙지 않는다', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    patternSummaries: [
                        makePattern({ id: 'p1', skillName: 'Overlaid' }),
                    ],
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                overlaySourceRefs={new Set(['p1'])}
                onToggleOverlay={vi.fn()}
                onHighlightOverlay={vi.fn()}
                onClearOverlayHighlight={vi.fn()}
            />
        );

        expect(
            screen.getByRole('button', { name: 'Overlaid 차트에서 보기' })
        ).toHaveClass('mr-2');
    });

    it('overlaySourceRefs에 속해도 콜백이 하나라도 없으면 버튼을 렌더하지 않는다', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    patternSummaries: [makePattern({ id: 'p1' })],
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                overlaySourceRefs={new Set(['p1'])}
            />
        );

        expect(
            screen.queryByRole('button', { name: /차트에서 보기/ })
        ).not.toBeInTheDocument();
    });

    it('버튼 클릭 시 onToggleOverlay를 카드 id로 호출하고 aria-pressed가 hiddenOverlayKeys를 반영한다', () => {
        const onToggle = vi.fn();
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    strategyResults: [
                        makeStrategy({ id: 's1', strategyName: 'Overlaid' }),
                    ],
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                overlaySourceRefs={new Set(['s1'])}
                hiddenOverlayKeys={new Set()}
                onToggleOverlay={onToggle}
                onHighlightOverlay={vi.fn()}
                onClearOverlayHighlight={vi.fn()}
            />
        );

        // 접근 가능한 이름은 카드 제목을 실은 aria-label이다 — 화면에 보이는
        // 텍스트("차트에서 보기")만으로는 카드를 특정할 수 없어 스크린리더
        // 사용자가 어느 카드의 토글인지 구분하지 못했다.
        const button = screen.getByRole('button', {
            name: 'Overlaid 차트에서 보기',
        });
        expect(button).toHaveAttribute('aria-pressed', 'true');

        fireEvent.click(button);
        expect(onToggle).toHaveBeenCalledWith('s1');
    });

    it('hiddenOverlayKeys에 카드 id가 있으면 aria-pressed=false', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    patternSummaries: [
                        makePattern({ id: 'p1', skillName: 'Hidden' }),
                    ],
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                overlaySourceRefs={new Set(['p1'])}
                hiddenOverlayKeys={new Set(['p1'])}
                onToggleOverlay={vi.fn()}
                onHighlightOverlay={vi.fn()}
                onClearOverlayHighlight={vi.fn()}
            />
        );

        expect(
            screen.getByRole('button', { name: 'Hidden 차트에서 보기' })
        ).toHaveAttribute('aria-pressed', 'false');
    });

    // 이탈은 `null`이 아니라 멱등 해제(`onClearOverlayHighlight(id)`)다 — `null`로 지우면
    // 키보드 포커스로 다른 카드가 잡고 있던 강조까지 사라진다.
    it('마우스 포인터로 카드에 진입하면 카드 id로 강조하고, 이탈하면 그 id만 멱등 해제한다', () => {
        const onHighlight = vi.fn();
        const onClear = vi.fn();
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    patternSummaries: [
                        makePattern({ id: 'p1', skillName: 'Overlaid' }),
                    ],
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                overlaySourceRefs={new Set(['p1'])}
                onToggleOverlay={vi.fn()}
                onHighlightOverlay={onHighlight}
                onClearOverlayHighlight={onClear}
            />
        );

        const card = screen
            .getByText('Overlaid')
            .closest('div')!.parentElement!;
        fireEvent.pointerEnter(card, { pointerType: 'mouse' });
        expect(onHighlight).toHaveBeenCalledWith('p1');

        fireEvent.pointerLeave(card, { pointerType: 'mouse' });
        expect(onClear).toHaveBeenCalledWith('p1');
        expect(onHighlight).not.toHaveBeenCalledWith(null);
    });

    it('터치 포인터의 진입·이탈은 강조를 걸지 않는다(설계: 모바일은 강조 없음)', () => {
        const onHighlight = vi.fn();
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    patternSummaries: [
                        makePattern({ id: 'p1', skillName: 'Overlaid' }),
                    ],
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                overlaySourceRefs={new Set(['p1'])}
                onToggleOverlay={vi.fn()}
                onHighlightOverlay={onHighlight}
                onClearOverlayHighlight={vi.fn()}
            />
        );

        const card = screen
            .getByText('Overlaid')
            .closest('div')!.parentElement!;
        fireEvent.pointerEnter(card, { pointerType: 'touch' });
        fireEvent.pointerLeave(card, { pointerType: 'touch' });
        expect(onHighlight).not.toHaveBeenCalled();
    });

    it('버튼 blur 시 onClearOverlayHighlight를 카드 id로 호출한다(멱등 해제)', () => {
        const onClear = vi.fn();
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    patternSummaries: [
                        makePattern({ id: 'p1', skillName: 'Overlaid' }),
                    ],
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                overlaySourceRefs={new Set(['p1'])}
                onToggleOverlay={vi.fn()}
                onHighlightOverlay={vi.fn()}
                onClearOverlayHighlight={onClear}
            />
        );

        const button = screen.getByRole('button', {
            name: 'Overlaid 차트에서 보기',
        });
        fireEvent.blur(button);
        expect(onClear).toHaveBeenCalledWith('p1');
    });

    it.each([
        ['종목 화면은 첫 문단만 펼치고 나머지를 접는다', true],
        ['공유 화면은 글을 다 펼친다', false],
    ])('쉬운 글: %s', (_label, foldPlainText) => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                foldPlainText={foldPlainText}
                plain={'첫 문단입니다.\n\n둘째 문단입니다.\n\n셋째 문단입니다.'}
            />
        );

        const second = screen.getByText('둘째 문단입니다.');
        expect(second.closest('details') !== null).toBe(foldPlainText);
        expect(
            screen.getByText('첫 문단입니다.').closest('details')
        ).toBeNull();
    });

    it('plain 뷰에서는 카드 자체가 마운트되지 않아 버튼도 렌더되지 않는다', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    patternSummaries: [makePattern({ id: 'p1' })],
                })}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                overlaySourceRefs={new Set(['p1'])}
                onToggleOverlay={vi.fn()}
                onHighlightOverlay={vi.fn()}
                onClearOverlayHighlight={vi.fn()}
                plain="평이화된 산문입니다."
            />
        );

        expect(
            screen.queryByRole('button', { name: /차트에서 보기/ })
        ).not.toBeInTheDocument();
    });

    it('카드가 쉽게보기 전환으로 언마운트되면 onClearOverlayHighlight를 그 카드 id로 호출한다', () => {
        // PlainAnalysisSwitch가 쉽게보기로 전환되면 원본 트리(카드 전체)를
        // 마운트 해제한다 — 강조된 카드가 해제 없이 사라지면 강조 상태가
        // 더 이상 존재하지 않는 카드를 영원히 가리키는 죽은 상태로 남는다.
        const onToggle = vi.fn();
        const onClear = vi.fn();
        const analysis = makeAnalysis({
            patternSummaries: [makePattern({ id: 'p1', skillName: 'Stuck' })],
        });
        const { rerender } = render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={analysis}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                overlaySourceRefs={new Set(['p1'])}
                onToggleOverlay={onToggle}
                onHighlightOverlay={vi.fn()}
                onClearOverlayHighlight={onClear}
            />
        );
        expect(
            screen.getByRole('button', { name: 'Stuck 차트에서 보기' })
        ).toBeInTheDocument();

        rerender(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={analysis}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                overlaySourceRefs={new Set(['p1'])}
                onToggleOverlay={onToggle}
                onHighlightOverlay={vi.fn()}
                onClearOverlayHighlight={onClear}
                plain="평이화된 산문입니다."
            />
        );

        expect(
            screen.queryByRole('button', { name: /차트에서 보기/ })
        ).not.toBeInTheDocument();
        expect(onClear).toHaveBeenCalledExactlyOnceWith('p1');
        expect(onToggle).not.toHaveBeenCalled();
    });

    describe('키보드 포커스(:focus-visible)일 때만 강조를 건다', () => {
        const originalMatches = Element.prototype.matches;

        afterEach(() => {
            vi.restoreAllMocks();
        });

        // `:focus-visible`만 강제하고 나머지 selector는 원래 구현으로 위임한다 —
        // testing-library의 접근성 조회(role·name 계산)도 내부에서 `matches`를
        // 쓰므로, 전역으로 모든 selector에 고정값을 반환하면 `getByRole` 자체가
        // 깨진다.
        function stubFocusVisible(focusVisible: boolean) {
            vi.spyOn(Element.prototype, 'matches').mockImplementation(function (
                this: Element,
                selector: string
            ) {
                if (selector === ':focus-visible') return focusVisible;
                return originalMatches.call(this, selector);
            });
        }

        it(':focus-visible이 true면 onFocus가 onHighlightOverlay를 카드 id로 호출한다', () => {
            stubFocusVisible(true);
            const onHighlight = vi.fn();
            render(
                <AnalysisPanel
                    showCopyReport
                    symbol="AAPL"
                    analysis={makeAnalysis({
                        patternSummaries: [
                            makePattern({ id: 'p1', skillName: 'Overlaid' }),
                        ],
                    })}
                    keyLevels={EMPTY_KEY_LEVELS}
                    timeframe="1Day"
                    overlaySourceRefs={new Set(['p1'])}
                    onToggleOverlay={vi.fn()}
                    onHighlightOverlay={onHighlight}
                    onClearOverlayHighlight={vi.fn()}
                />
            );

            fireEvent.focus(
                screen.getByRole('button', { name: 'Overlaid 차트에서 보기' })
            );
            expect(onHighlight).toHaveBeenCalledWith('p1');
        });

        it(':focus-visible이 false면 onFocus가 onHighlightOverlay를 호출하지 않는다(탭·클릭 포커스)', () => {
            stubFocusVisible(false);
            const onHighlight = vi.fn();
            render(
                <AnalysisPanel
                    showCopyReport
                    symbol="AAPL"
                    analysis={makeAnalysis({
                        patternSummaries: [
                            makePattern({ id: 'p1', skillName: 'Overlaid' }),
                        ],
                    })}
                    keyLevels={EMPTY_KEY_LEVELS}
                    timeframe="1Day"
                    overlaySourceRefs={new Set(['p1'])}
                    onToggleOverlay={vi.fn()}
                    onHighlightOverlay={onHighlight}
                    onClearOverlayHighlight={vi.fn()}
                />
            );

            fireEvent.focus(
                screen.getByRole('button', { name: 'Overlaid 차트에서 보기' })
            );
            expect(onHighlight).not.toHaveBeenCalledWith('p1');
        });
    });
});

// HIGH-2 — 부분/누락 필드 계약을 고정한다.
// `@y0ngha/siglens-core`가 배열/객체 필드를 누락한 부분 응답을 돌려줄 수 있고,
// AnalysisPanel은 외부에서 단독으로 import되므로 무방비 .filter/.map/.length 접근이
// 렌더 중 throw하면 안 된다. 아래 케이스들은 HIGH-1 가드 이전엔 실패하고
// 이후엔 빈 섹션으로 렌더된다.
describe('AnalysisPanel — 상세 구역 순서', () => {
    // 카드가 보여 준 가격을 넓혀 보는 구역이 먼저 온다 — 주요 가격대, 그다음 매매 전략.
    it('주요 가격대가 매매 전략보다 먼저 온다', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis({
                    actionRecommendation: makeActionRecommendation(),
                })}
                keyLevels={{
                    support: [
                        {
                            price: 95,
                            reason: '지지 근거',
                            count: 1,
                            sources: [],
                        },
                    ],
                    resistance: [],
                }}
                timeframe="1Day"
            />
        );

        const keyLevels = screen.getByText(
            koMessage('widgets.analysis.AnalysisPanel.5ec98c')
        );
        const action = screen.getByText(
            koMessage('widgets.analysis.AnalysisPanel.034be7')
        );
        expect(
            keyLevels.compareDocumentPosition(action) &
                Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
    });
});

describe('AnalysisPanel — missing/partial field resilience', () => {
    // 정적 타입은 모든 배열을 required로 선언하므로, 런타임 누락을 재현하려면
    // 타입을 의도적으로 우회해야 한다. 부분 객체를 AnalysisResponse로 캐스트한다.
    function makePartialAnalysis(
        overrides: Record<string, unknown> = {}
    ): AnalysisResponse {
        return {
            summary: '요약 텍스트',
            trend: 'bullish',
            riskLevel: 'medium',
            analyzedAt: '2025-01-01T00:00:00Z',
            ...overrides,
        } as unknown as AnalysisResponse;
    }

    it('renders without throwing when array fields are undefined', () => {
        expect(() =>
            render(
                <AnalysisPanel
                    showCopyReport
                    symbol="AAPL"
                    analysis={makePartialAnalysis({
                        trendlines: undefined,
                        patternSummaries: undefined,
                        strategyResults: undefined,
                        indicatorResults: undefined,
                        priceTargets: undefined,
                    })}
                    keyLevels={EMPTY_KEY_LEVELS}
                    timeframe="1Day"
                />
            )
        ).not.toThrow();

        // 무방비 섹션은 비고 패턴 섹션은 빈 상태(감지된 패턴 없음)로 렌더된다.
        expect(screen.getByText('요약 텍스트')).toBeInTheDocument();
        expect(
            screen.getByText(koMessage('widgets.analysis.AnalysisPanel.8d481f'))
        ).toBeInTheDocument();
        expect(screen.queryByText('추세선')).not.toBeInTheDocument();
        expect(
            screen.queryByText(
                koMessage('widgets.analysis.AnalysisPanel.2a1bed')
            )
        ).not.toBeInTheDocument();
        expect(screen.queryByText('전략')).not.toBeInTheDocument();
        expect(screen.queryByText('가격 목표')).not.toBeInTheDocument();
    });

    it('renders without throwing when keyLevels is missing support/resistance', () => {
        const partialKeyLevels = {
            poc: { price: 210, reason: '거래량 중심' },
        } as unknown as ClusteredKeyLevels;

        expect(() =>
            render(
                <AnalysisPanel
                    showCopyReport
                    symbol="AAPL"
                    analysis={makeAnalysis()}
                    keyLevels={partialKeyLevels}
                    timeframe="1Day"
                />
            )
        ).not.toThrow();

        // support/resistance가 없어도 PoC만으로 주요 가격대 섹션이 렌더된다.
        expect(
            screen.getByText(koMessage('widgets.analysis.AnalysisPanel.251228'))
        ).toBeInTheDocument();
        expect(screen.getByText('PoC')).toBeInTheDocument();
        expect(screen.queryByText('저항')).not.toBeInTheDocument();
        expect(screen.queryByText('지지')).not.toBeInTheDocument();
    });

    it('renders without throwing when keyLevels is an empty object', () => {
        const emptyKeyLevels = {} as unknown as ClusteredKeyLevels;

        expect(() =>
            render(
                <AnalysisPanel
                    showCopyReport
                    symbol="AAPL"
                    analysis={makeAnalysis()}
                    keyLevels={emptyKeyLevels}
                    timeframe="1Day"
                />
            )
        ).not.toThrow();

        // 모든 레벨이 비어 주요 가격대 섹션 자체가 렌더되지 않는다.
        expect(
            screen.queryByText(
                koMessage('widgets.analysis.AnalysisPanel.251228')
            )
        ).not.toBeInTheDocument();
    });

    it('handles an unknown TrendlineDirection value gracefully', () => {
        expect(() =>
            render(
                <AnalysisPanel
                    showCopyReport
                    symbol="AAPL"
                    analysis={makeAnalysis({
                        trendlines: [
                            {
                                // ascending|descending 밖의 미래 enum 값을 가정한다.
                                direction:
                                    'horizontal' as unknown as 'ascending',
                                start: { time: 1000, price: 180 },
                                end: { time: 2000, price: 200 },
                            },
                        ],
                    })}
                    keyLevels={EMPTY_KEY_LEVELS}
                    timeframe="1Day"
                />
            )
        ).not.toThrow();

        // 알 수 없는 방향은 중립 fallback 라벨('추세선')로 degrade한다.
        // 섹션 헤더 '추세선' 1 + fallback 라벨 '추세선' 1 = 정확히 2개.
        const trendlineTexts = screen.getAllByText('추세선');
        expect(trendlineTexts.length).toBe(2);
    });
});

describe('AnalysisPanel — "내 평단 기준으로 분석했어요" 투명성 배지', () => {
    // 4건의 독립 사전-PR 감사가 지적한 정직성 갭 수정: 배지는 이제 홀딩 존재
    // 여부(tier + useSymbolHolding)가 아니라 서버-authoritative `isPersonalized`
    // prop 하나로만 게이트된다 — submitAnalysisAction이 THIS 제출에서 실제로
    // 포지션 버킷 캐시 키를 썼는지의 유일한 진실값이다.
    it('isPersonalized=true + 서사가 있는 분석이면 배지를 노출한다', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                isPersonalized
            />
        );

        expect(
            screen.getByTestId('personalized-analysis-badge')
        ).toBeInTheDocument();
        expect(
            screen.getByText(koMessage('widgets.analysis.AnalysisPanel.2c520f'))
        ).toBeInTheDocument();
    });

    it('isPersonalized=false면 배지를 숨긴다', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                isPersonalized={false}
            />
        );

        expect(
            screen.queryByTestId('personalized-analysis-badge')
        ).not.toBeInTheDocument();
    });

    it('isPersonalized prop 미전달(하위 호환 기본값 false)이면 배지를 숨긴다', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeAnalysis()}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                // isPersonalized prop 미전달 — 이 prop을 모르는 기존 호출부/테스트와
                // 동일하게 기본값 false로 처리되어 배지가 숨겨진다.
            />
        );

        expect(
            screen.queryByTestId('personalized-analysis-badge')
        ).not.toBeInTheDocument();
    });

    it('isPersonalized=true여도 fallback(서사 없음) 분석이면 배지를 숨긴다', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={FALLBACK_ANALYSIS}
                keyLevels={EMPTY_KEY_LEVELS}
                timeframe="1Day"
                isPersonalized
            />
        );

        expect(
            screen.queryByTestId('personalized-analysis-badge')
        ).not.toBeInTheDocument();
    });
});

describe('AnalysisPanel — 👍/👎 평가 버튼', () => {
    const SETTINGS = { modelId: 'deepseek-v4-flash', reasoning: false };
    const feedbackUp = () =>
        screen.queryByRole('button', {
            name: koMessage('features.ai-feedback.AiFeedbackButtons.up'),
        });
    const panel = (
        props: Partial<React.ComponentProps<typeof AnalysisPanel>> = {}
    ) => (
        <AnalysisPanel
            showCopyReport
            symbol="AAPL"
            analysis={makeAnalysis()}
            keyLevels={EMPTY_KEY_LEVELS}
            timeframe="1Day"
            feedbackSettings={SETTINGS}
            {...props}
        />
    );

    it('끝난 분석 아래에 붙는다', () => {
        render(panel());

        expect(feedbackUp()).toBeInTheDocument();
    });

    it('평가에 실을 모델 설정이 없는 읽기 전용 화면(공유 스냅샷)에는 붙지 않는다', () => {
        render(panel({ feedbackSettings: undefined }));

        expect(feedbackUp()).not.toBeInTheDocument();
    });

    it.each([
        ['분석 중', { isAnalyzing: true }],
        ['진행 연출 중', { showProgress: true }],
    ])('%s에는 붙지 않는다', (_label, props) => {
        render(panel(props));

        expect(feedbackUp()).not.toBeInTheDocument();
    });

    it('내용 없는 폴백 응답에는 붙지 않는다', () => {
        render(panel({ analysis: FALLBACK_ANALYSIS }));

        expect(feedbackUp()).not.toBeInTheDocument();
    });
});
