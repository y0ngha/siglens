import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import type { AnalysisResponse, Timeframe } from '@y0ngha/siglens-core';
import { renderToString } from 'react-dom/server';
import { useAssetInfo } from '@/entities/ticker/hooks/useAssetInfo';
import { aiAskUrl } from '@/shared/config/aiHost';
import { useHydrated } from '@/shared/hooks/useHydrated';
import { timeframeLabel } from '@/shared/lib/timeframeLabel';
import type { AssetInfo } from '@/shared/lib/types';
import { catalogTranslator } from '@/shared/test-utils/catalogTranslator';
import { IntlTestProvider } from '@/shared/test-utils/intlRenderWrapper';
import { koMessage } from '@/shared/test-utils/koMessage';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { useTimeframeChange } from '@/views/symbol/hooks/useTimeframeChange';
import { SymbolPageClient } from '@/views/symbol/SymbolPageClient';
import { ChartAlertLevelsProvider } from '@/views/symbol/ui/chart/ChartAlertLevelsContext';

vi.mock('react-error-boundary', () => ({
    ErrorBoundary: ({
        children,
    }: {
        children: React.ReactNode;
        [key: string]: unknown;
    }) => <div data-testid="error-boundary">{children}</div>,
}));

vi.mock('@/views/symbol/ui/chart/ChartQuoteLine', () => ({
    ChartQuoteLine: (props: Record<string, unknown>) => (
        <div
            data-testid="chart-quote"
            data-timeframe={props.timeframe as string}
            data-profile={props.marketProfile as string}
        />
    ),
}));
vi.mock('@/widgets/chart/ChartErrorFallback', () => ({
    ChartErrorFallback: () => <div data-testid="chart-error" />,
}));
vi.mock('@/widgets/chart/ChartSkeleton', () => ({
    ChartSkeleton: () => <div data-testid="chart-skeleton" />,
}));
vi.mock('@/widgets/chart/TimeframeSelector', () => ({
    TimeframeSelector: ({
        value,
        timeframes,
        onChange: _onChange,
    }: {
        value: string;
        timeframes?: readonly string[];
        onChange: (v: string) => void;
    }) => (
        <div
            data-testid="timeframe-selector"
            data-timeframes={timeframes?.join(',')}
        >
            {value}
        </div>
    ),
}));

vi.mock('@/shared/hooks/useHydrated', () => ({
    useHydrated: vi.fn(() => true),
}));

vi.mock('@/views/symbol/ChartContent', () => ({
    ChartContent: (props: Record<string, unknown>) => (
        <div
            data-testid="chart-content"
            data-notice={props.fallbackInstrumentNotice as string | undefined}
        >
            {props.symbol as string}
            <div data-testid="panel-end-slot">
                {props.panelEndSlot as React.ReactNode}
            </div>
            <div data-testid="mobile-ask-ai">
                {props.mobileAskAiLink as React.ReactNode}
            </div>
        </div>
    ),
}));

vi.mock('@/entities/ticker/hooks/useAssetInfo', () => ({
    useAssetInfo: vi.fn(() => undefined),
}));

vi.mock('@/views/symbol/hooks/useTimeframeChange', () => ({
    useTimeframeChange: vi.fn(() => ({
        timeframe: '1Day' as Timeframe,
        displayTimeframe: '1Day' as Timeframe,
        isTimeframeSwitching: false,
        timeframeChangeCount: 0,
        handleTimeframeChange: vi.fn(),
    })),
}));

vi.mock('@/features/symbol-model/model/SymbolModelContext', () => ({
    useSymbolModel: vi.fn(() => ({ tier: 'free', isTierHydrated: true })),
}));

vi.mock('@/views/symbol/SymbolPageContext', () => ({
    SymbolPageProvider: ({ children }: { children: React.ReactNode }) => (
        <div data-testid="provider">{children}</div>
    ),
}));

describe('SymbolPageClient', () => {
    const defaultProps = {
        symbol: 'AAPL',
        companyName: 'Apple Inc.',
        displayName: '애플, Apple Inc. (AAPL)',
        initialAnalysis: {} as AnalysisResponse,
        initialAnalysisFailed: false,
        indicatorCount: 20,
        skillCount: 30,
    };

    it('renders without crashing', () => {
        const { container } = render(<SymbolPageClient {...defaultProps} />);
        expect(container.firstElementChild).toBeDefined();
    });

    it('액션 바의 "AI에게 묻기"는 패널 끝과 같은 링크를 ChartContent에 넘긴다', () => {
        render(<SymbolPageClient {...defaultProps} />);

        const name = new RegExp(koMessage('widgets.ask-ai-fab.label'));
        const bar = within(screen.getByTestId('mobile-ask-ai')).getByRole(
            'link',
            { name }
        );
        const panel = within(screen.getByTestId('panel-end-slot')).getByRole(
            'link',
            { name }
        );
        expect(bar.getAttribute('href')).toBe(panel.getAttribute('href'));
    });

    it('서버가 정한 상품 안내를 ChartContent에 넘긴다', () => {
        render(
            <SymbolPageClient
                {...defaultProps}
                fallbackInstrumentNotice="inverse_etf"
            />
        );
        expect(screen.getByTestId('chart-content')).toHaveAttribute(
            'data-notice',
            'inverse_etf'
        );
    });

    it('wraps content in SymbolPageProvider', () => {
        render(<SymbolPageClient {...defaultProps} />);
        expect(screen.getByTestId('provider')).toBeDefined();
    });

    it('renders the timeframe selector with current value', () => {
        render(<SymbolPageClient {...defaultProps} />);
        expect(screen.getByTestId('timeframe-selector').textContent).toBe(
            '1Day'
        );
    });

    describe('셀렉터에 넘기는 프레임은 종목의 시장 프로필 allowedTimeframes다', () => {
        const framesOf = (): string[] =>
            (
                screen
                    .getByTestId('timeframe-selector')
                    .getAttribute('data-timeframes') ?? ''
            ).split(',');

        it('us-equity(프로필 생략 포함): 7개, 4Hour와 1Week 포함', () => {
            render(<SymbolPageClient {...defaultProps} />);
            expect(framesOf()).toEqual([
                '5Min',
                '15Min',
                '30Min',
                '1Hour',
                '4Hour',
                '1Day',
                '1Week',
            ]);
        });

        it('kr-equity: 4Hour 없이 6개(yahoo에 4시간이 없다)', () => {
            render(
                <SymbolPageClient
                    {...defaultProps}
                    symbol="005930.KS"
                    marketProfile="kr-equity"
                />
            );
            expect(framesOf()).toEqual([
                '5Min',
                '15Min',
                '30Min',
                '1Hour',
                '1Day',
                '1Week',
            ]);
        });

        it('crypto: 5Min, 1Hour, 1Day, 1Week 4개', () => {
            render(
                <SymbolPageClient
                    {...defaultProps}
                    symbol="BTCUSD"
                    marketProfile="crypto"
                />
            );
            expect(framesOf()).toEqual(['5Min', '1Hour', '1Day', '1Week']);
        });
    });

    it('renders ChartContent inside the error boundary', () => {
        render(<SymbolPageClient {...defaultProps} />);
        expect(screen.getByTestId('chart-content')).toBeDefined();
    });

    it('passes symbol to ChartContent', () => {
        render(<SymbolPageClient {...defaultProps} />);
        expect(
            screen.getByTestId('chart-content').firstChild?.textContent
        ).toBe('AAPL');
    });

    /*
     * 차트 탭의 Ask-AI 링크는 AI 패널 맨 아래 슬롯으로 들어가고, 보고 있는 봉 주기의 차트를 묻는다.
     * 종목명은 종목 레이아웃의 떠 있는 버튼과 같은 식(`pickAssetName`)이다.
     */
    describe('panelEndSlot의 다음 행동', () => {
        const askLink = () =>
            within(screen.getByTestId('panel-end-slot')).getByRole('link', {
                name: /AI/,
            });

        const APPLE_INFO = {
            symbol: 'AAPL',
            name: 'Apple Inc.',
            koreanName: '애플',
        } as AssetInfo;

        // `clearMocks`가 꺼져 있어 값이 다음 테스트로 샌다 — 기본(자산 정보 없음)으로 되돌린다.
        afterEach(() => {
            vi.mocked(useAssetInfo).mockReturnValue(undefined);
        });

        it('ko: 한글 종목명 질문과 접두사 없는 ai 호스트 주소를 href에 싣는다', () => {
            vi.mocked(useAssetInfo).mockReturnValue(APPLE_INFO);
            render(<SymbolPageClient {...defaultProps} />);

            const question = catalogTranslator('widgets.ask-ai-fab', 'ko')(
                'chartQuestion',
                {
                    name: '애플(AAPL)',
                    timeframe: timeframeLabel('1Day', 'ko'),
                }
            );
            expect(askLink()).toHaveAttribute(
                'href',
                aiAskUrl('/', question, { sendOnArrival: true })
            );
        });

        it('en: 영어 종목명 질문과 /en 접두 경로를 href에 싣는다', () => {
            vi.mocked(useAssetInfo).mockReturnValue(APPLE_INFO);
            renderWithIntl(<SymbolPageClient {...defaultProps} />, {
                locale: 'en',
            });

            const question = catalogTranslator('widgets.ask-ai-fab', 'en')(
                'chartQuestion',
                {
                    name: 'Apple Inc. (AAPL)',
                    timeframe: timeframeLabel('1Day', 'en'),
                }
            );
            expect(askLink()).toHaveAttribute(
                'href',
                aiAskUrl('/en', question, { sendOnArrival: true })
            );
        });

        it('자산 정보가 아직 없으면 대문자 티커로 질문을 만든다', () => {
            vi.mocked(useAssetInfo).mockReturnValue(undefined);
            render(<SymbolPageClient {...defaultProps} symbol="aapl" />);

            const question = catalogTranslator('widgets.ask-ai-fab', 'ko')(
                'chartQuestion',
                { name: 'AAPL', timeframe: timeframeLabel('1Day', 'ko') }
            );
            expect(askLink()).toHaveAttribute(
                'href',
                aiAskUrl('/', question, { sendOnArrival: true })
            );
        });

        describe('"이 가격대 알림 받기" 버튼', () => {
            const SEEN = [{ kind: 'support', price: 170 }] as const;

            function renderWith(
                timeframe: Timeframe,
                marketProfile: 'us-equity' | 'kr-equity' | 'crypto'
            ) {
                vi.mocked(useTimeframeChange).mockReturnValue({
                    timeframe,
                    displayTimeframe: timeframe,
                    isTimeframeSwitching: false,
                    timeframeChangeCount: 0,
                    handleTimeframeChange: vi.fn(),
                });
                // 카드가 보인 가격대는 ChartContent가 공급한다 — 여기선 값만 끼운다.
                return renderWithIntl(
                    <QueryClientProvider client={new QueryClient()}>
                        <ChartAlertLevelsProvider value={SEEN}>
                            <SymbolPageClient
                                {...defaultProps}
                                marketProfile={marketProfile}
                            />
                        </ChartAlertLevelsProvider>
                    </QueryClientProvider>
                );
            }

            const cta = () =>
                screen.queryByRole('button', {
                    name: koMessage('features.mail-alert.chartAlertCta'),
                });

            afterEach(() => {
                vi.mocked(useTimeframeChange).mockReturnValue({
                    timeframe: '1Day',
                    displayTimeframe: '1Day',
                    isTimeframeSwitching: false,
                    timeframeChangeCount: 0,
                    handleTimeframeChange: vi.fn(),
                });
            });

            it('일봉 주식에서 카드가 보인 가격대가 있으면 나온다', () => {
                renderWith('1Day', 'us-equity');

                expect(cta()).not.toBeNull();
            });

            it('일봉이 아니면 가격대가 있어도 없다(서버가 일봉 분석을 읽는다)', () => {
                renderWith('1Hour', 'us-equity');

                expect(cta()).toBeNull();
            });

            it('코인에는 없다', () => {
                renderWith('1Day', 'crypto');

                expect(cta()).toBeNull();
            });
        });

        it('채움 링크 "종합 분석 보기"가 AI 링크보다 먼저 오고 종합 탭으로 간다', () => {
            render(<SymbolPageClient {...defaultProps} symbol="aapl" />);

            const slot = within(screen.getByTestId('panel-end-slot'));
            const overall = slot.getByRole('link', {
                name: koMessage('views.symbol.SymbolPageClient.overallCta'),
            });
            expect(overall).toHaveAttribute('href', '/AAPL/overall');
            expect(
                overall.compareDocumentPosition(askLink()) &
                    Node.DOCUMENT_POSITION_FOLLOWING
            ).toBeTruthy();
        });
    });

    /**
     * 이 컴포넌트는 이제 서버에서도 렌더된다(`useUrlSearchParam` — CSR bailout 없음).
     * 봉 seed가 없는 채로 ChartContent를 서버 렌더하면 그 안의 `useSuspenseQuery`가
     * 서버 렌더 중에 봉 Server Action을 부른다 — seed가 없으면 하이드레이션 전엔
     * ChartSkeleton만 그린다.
     */
    describe('봉 seed 유무에 따른 차트 렌더', () => {
        function serverHtml(hasBarsSeed?: boolean): string {
            return renderToString(
                <IntlTestProvider>
                    <SymbolPageClient
                        {...defaultProps}
                        {...(hasBarsSeed === undefined ? {} : { hasBarsSeed })}
                    />
                </IntlTestProvider>
            );
        }

        describe('서버·하이드레이션 렌더(useHydrated=false)', () => {
            beforeEach(() => {
                vi.mocked(useHydrated).mockReturnValue(false);
            });

            it('seed가 있으면 차트와 큰 현재가를 서버 HTML에 그린다', () => {
                const html = serverHtml(true);
                expect(html).toContain('data-testid="chart-quote"');
                expect(html).toContain('data-testid="chart-content"');
                expect(html).not.toContain('data-testid="chart-skeleton"');
            });

            it('hasBarsSeed를 생략하면 seed가 있는 것으로 본다', () => {
                expect(serverHtml()).toContain('data-testid="chart-content"');
            });

            it('seed가 없으면 ChartSkeleton만 그리고 ChartContent를 렌더하지 않는다', () => {
                const html = serverHtml(false);
                expect(html).toContain('data-testid="chart-skeleton"');
                expect(html).not.toContain('data-testid="chart-content"');
                // 봉이 없는데 그리면 서버 렌더 중에 봉 Server Action을 부른다.
                expect(html).not.toContain('data-testid="chart-quote"');
            });

            it('seed가 없어도 가시 h1·타임프레임 바는 서버 HTML에 나간다', () => {
                const html = serverHtml(false);
                expect(html).toContain('<h1');
                expect(html).toContain('data-testid="timeframe-selector"');
            });
        });

        it('seed가 없으면 하이드레이션 뒤 브라우저에서 차트를 마운트한다', () => {
            vi.mocked(useHydrated).mockReturnValue(true);
            render(<SymbolPageClient {...defaultProps} hasBarsSeed={false} />);
            expect(screen.getByTestId('chart-content')).toBeInTheDocument();
            expect(screen.queryByTestId('chart-skeleton')).toBeNull();
        });
    });
});
