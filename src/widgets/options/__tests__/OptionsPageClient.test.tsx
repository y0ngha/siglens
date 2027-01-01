import { cleanup, render, screen } from '@testing-library/react';
import type { OptionsSnapshot, SlotMapping } from '@y0ngha/siglens-core';
import { OptionsPageClient } from '@/widgets/options/OptionsPageClient';

vi.mock('react-error-boundary', () => ({
    ErrorBoundary: ({ children }: { children: React.ReactNode }) => (
        <>{children}</>
    ),
}));

vi.mock('@/features/symbol-model/model/SymbolModelContext', () => ({
    useSymbolModel: () => ({ modelId: 'gemini-3.5-flash-lite' }),
}));
vi.mock('@/features/symbol-model/hooks/useAnalysisSettingsHydrated', () => ({
    useAnalysisSettingsHydrated: () => true,
}));

vi.mock('@/features/ad-slot/ui/AdSlot', () => ({
    AdSlot: ({ placement }: { placement: string }) => (
        <div data-testid="ad-slot" data-placement={placement} />
    ),
}));

vi.mock('@/shared/ui/CrossLinkCards', () => ({
    CrossLinkCards: ({ isFund }: { isFund?: boolean }) => (
        <div data-testid="cross-links" data-fund={String(isFund)} />
    ),
}));

vi.mock('@/widgets/options/ExpirationSelector', () => ({
    ExpirationSelector: () => <div data-testid="exp-selector" />,
}));

// 실제 위젯과 동일하게 `hideView`에서 UI를 내지 않되 **마운트는 유지**한다.
// 마운트 유지가 계약의 핵심 — 트리에서 빠지면 useRegisterShareable이 돌지
// 않아 헤더 공유 버튼이 이 탭의 분석 결과를 등록받지 못한다.
const { analysisRenders } = vi.hoisted(() => ({
    analysisRenders: [] as Array<{
        isSettingsHydrated?: boolean;
        cacheOnly?: boolean;
    }>,
}));

vi.mock('@/widgets/options/OptionsAiAnalysis', () => ({
    OptionsAiAnalysis: ({
        hideView = false,
        snapshotCapturedAt,
        showSnapshotBasis,
        isSettingsHydrated,
        cacheOnly,
    }: {
        hideView?: boolean;
        snapshotCapturedAt?: string;
        showSnapshotBasis?: boolean;
        isSettingsHydrated?: boolean;
        cacheOnly?: boolean;
    }) => {
        analysisRenders.push({ isSettingsHydrated, cacheOnly });
        return hideView ? (
            <div data-testid="ai-analysis-headless" />
        ) : (
            <div
                data-testid="ai-analysis"
                data-captured-at={snapshotCapturedAt}
                data-show-basis={String(showSnapshotBasis)}
            />
        );
    },
}));

vi.mock('@/widgets/options/OptionsAiAnalysisError', () => ({
    OptionsAiAnalysisError: () => <div>Error</div>,
}));

vi.mock('@/widgets/options/OptionsAiAnalysisStaleNotice', () => ({
    OptionsAiAnalysisStaleNotice: () => <div data-testid="stale-notice" />,
}));

vi.mock('@/widgets/options/OptionsChainTable', () => ({
    OptionsChainTable: () => <div data-testid="chain-table" />,
}));

vi.mock('@/widgets/options/OpenInterestChart', () => ({
    OpenInterestChart: () => <div data-testid="oi-chart" />,
}));

vi.mock('@/widgets/options/StrikeVolumeChart', () => ({
    StrikeVolumeChart: () => <div data-testid="volume-chart" />,
}));

vi.mock('@/widgets/options/OptionsMetricsRow', () => ({
    OptionsMetricsRow: ({
        capturedAt,
        showCapturedCaption,
    }: {
        capturedAt: string;
        showCapturedCaption: boolean;
    }) => (
        <div
            data-testid="metrics-row"
            data-captured-at={capturedAt}
            data-show-caption={String(showCapturedCaption)}
        />
    ),
}));

vi.mock('@/widgets/options/OptionsStaleDataBanner', () => ({
    OptionsStaleDataBanner: () => <div data-testid="stale-banner" />,
}));

vi.mock('@/widgets/options/hooks/useOptionsChainMetrics', () => ({
    useOptionsChainMetrics: () => ({
        chain: null,
        metrics: null,
        oiByStrike: [],
    }),
}));

// oiStale = !isEtRegularSessionOpen(now) && isOpenInterestSnapshotStale(snapshot).
// 두 입력을 테스트마다 뒤집을 수 있어야 정규장 밖 경로를 검증할 수 있다.
const { mockSessionOpen, mockOiSnapshotStale } = vi.hoisted(() => ({
    mockSessionOpen: vi.fn(() => true),
    mockOiSnapshotStale: vi.fn(() => false),
}));

vi.mock('@y0ngha/siglens-core', async () => ({
    ...(await vi.importActual('@y0ngha/siglens-core')),
    isEtRegularSessionOpen: () => mockSessionOpen(),
}));

vi.mock('@/shared/lib/options/openInterestStale', () => ({
    isOpenInterestSnapshotStale: () => mockOiSnapshotStale(),
}));

/** 정규장 밖 + OI 스냅샷 stale → `oiStale === true`. */
function setOiStale(): void {
    mockSessionOpen.mockReturnValue(false);
    mockOiSnapshotStale.mockReturnValue(true);
}

const SNAPSHOT: OptionsSnapshot = {
    symbol: 'AAPL',
    underlyingPrice: 150,
    capturedAt: '2025-01-15T10:00:00Z',
    chains: [
        {
            expirationDate: '2025-06-20',
            daysToExpiration: 30,
            calls: [],
            puts: [],
        },
    ],
};

const SLOTS: Array<SlotMapping | null> = [
    {
        slot: { key: '1W', label: '근월', targetDays: 7 },
        expirationDate: '2025-06-20',
    },
    null,
];

describe('OptionsPageClient', () => {
    beforeEach(() => {
        mockSessionOpen.mockReturnValue(true);
        mockOiSnapshotStale.mockReturnValue(false);
        analysisRenders.length = 0;
    });

    describe('analysis query readiness', () => {
        it('never enables the analysis for a render whose cacheOnly is still unevaluated (stale snapshot, hydrated settings)', () => {
            setOiStale();

            render(
                <OptionsPageClient
                    isFund={false}
                    symbol="AAPL"
                    companyName="Apple"
                    snapshot={SNAPSHOT}
                    slots={SLOTS}
                    hasSnapshotProse
                />
            );

            expect(analysisRenders.length).toBeGreaterThan(0);
            expect(
                analysisRenders.filter(
                    r => r.isSettingsHydrated === true && r.cacheOnly !== true
                )
            ).toEqual([]);
            expect(analysisRenders.at(-1)).toEqual({
                isSettingsHydrated: true,
                cacheOnly: true,
            });
        });

        it('enables the analysis once staleness is evaluated for a fresh snapshot', () => {
            render(
                <OptionsPageClient
                    isFund={false}
                    symbol="AAPL"
                    companyName="Apple"
                    snapshot={SNAPSHOT}
                    slots={SLOTS}
                />
            );

            expect(analysisRenders.at(-1)).toEqual({
                isSettingsHydrated: true,
                cacheOnly: false,
            });
        });
    });

    it.each([true, false])('하단 링크에 펀드인지(%s)를 넘긴다', isFund => {
        render(
            <OptionsPageClient
                symbol="SPY"
                isFund={isFund}
                companyName="SPY"
                snapshot={SNAPSHOT}
                slots={SLOTS}
            />
        );
        expect(screen.getByTestId('cross-links')).toHaveAttribute(
            'data-fund',
            String(isFund)
        );
    });

    it('renders ExpirationSelector', () => {
        render(
            <OptionsPageClient
                isFund={false}
                symbol="AAPL"
                companyName="Apple"
                snapshot={SNAPSHOT}
                slots={SLOTS}
            />
        );
        expect(screen.getByTestId('exp-selector')).toBeInTheDocument();
    });

    it('renders AI analysis section', () => {
        render(
            <OptionsPageClient
                isFund={false}
                symbol="AAPL"
                companyName="Apple"
                snapshot={SNAPSHOT}
                slots={SLOTS}
            />
        );
        expect(screen.getByTestId('ai-analysis')).toBeInTheDocument();
    });

    // audit fix FIX 2: hasSnapshotProse=true means the SSR-persistent
    // OptionsSnapshotProse (rendered by page.tsx above this component) is
    // already showing the same AI conclusion (summary/perExpiration/signals)
    // — mounting the widget too would duplicate that text for sighted users
    // and screen readers.
    it('keeps the AI analysis widget mounted but view-less when hasSnapshotProse is true (Share registration must keep running)', () => {
        render(
            <OptionsPageClient
                isFund={false}
                symbol="AAPL"
                companyName="Apple"
                snapshot={SNAPSHOT}
                slots={SLOTS}
                hasSnapshotProse
            />
        );
        expect(screen.queryByTestId('ai-analysis')).not.toBeInTheDocument();
        expect(screen.getByTestId('ai-analysis-headless')).toBeInTheDocument();
        expect(screen.queryByTestId('stale-notice')).not.toBeInTheDocument();
    });

    /**
     * 정규장 밖에는 활발히 거래되는 종목 대부분이 `oiStale`이 된다. 이
     * 조합에서 위젯을 통째로 언마운트하면, 스냅샷 프로즈로 완료된 분석이
     * 보이는데도 헤더 공유 버튼이 이 탭의 분석 결과를 등록받지 못한다.
     */
    it('keeps the widget mounted (cacheOnly, view-less) when oiStale and a snapshot exists', () => {
        setOiStale();

        render(
            <OptionsPageClient
                isFund={false}
                symbol="AAPL"
                companyName="Apple"
                snapshot={SNAPSHOT}
                slots={SLOTS}
                hasSnapshotProse
            />
        );

        expect(screen.getByTestId('ai-analysis-headless')).toBeInTheDocument();
        // 프로즈가 이미 결론을 보여주므로 stale 안내 카드는 중복이라 띄우지 않는다.
        expect(screen.queryByTestId('stale-notice')).not.toBeInTheDocument();
    });

    it('shows the stale notice and no widget when oiStale and there is no snapshot', () => {
        setOiStale();

        render(
            <OptionsPageClient
                isFund={false}
                symbol="AAPL"
                companyName="Apple"
                snapshot={SNAPSHOT}
                slots={SLOTS}
            />
        );

        expect(screen.getByTestId('stale-notice')).toBeInTheDocument();
        expect(screen.queryByTestId('ai-analysis')).not.toBeInTheDocument();
        expect(
            screen.queryByTestId('ai-analysis-headless')
        ).not.toBeInTheDocument();
    });

    describe('정규장 밖 + 마지막 정상 스냅샷(OI 있음)', () => {
        beforeEach(() => {
            mockSessionOpen.mockReturnValue(false);
            mockOiSnapshotStale.mockReturnValue(false);
        });

        it('stale 배너와 안내 카드를 띄우지 않고 AI 위젯을 정상 렌더한다', () => {
            render(
                <OptionsPageClient
                    isFund={false}
                    symbol="AAPL"
                    companyName="Apple"
                    snapshot={SNAPSHOT}
                    slots={SLOTS}
                />
            );

            expect(screen.queryByTestId('stale-banner')).toBeNull();
            expect(screen.queryByTestId('stale-notice')).toBeNull();
            expect(screen.getByTestId('ai-analysis')).toBeInTheDocument();
        });

        it('AI 분석 카드에도 같은 수집 시각과 기준 표시를 넘긴다', () => {
            render(
                <OptionsPageClient
                    isFund={false}
                    symbol="AAPL"
                    companyName="Apple"
                    snapshot={SNAPSHOT}
                    slots={SLOTS}
                />
            );

            const card = screen.getByTestId('ai-analysis');
            expect(card).toHaveAttribute(
                'data-captured-at',
                SNAPSHOT.capturedAt
            );
            expect(card).toHaveAttribute('data-show-basis', 'true');
        });

        it('지표 행에 수집 시각을 넘기고 직전 정규장 캡션을 켠다', () => {
            render(
                <OptionsPageClient
                    isFund={false}
                    symbol="AAPL"
                    companyName="Apple"
                    snapshot={SNAPSHOT}
                    slots={SLOTS}
                />
            );

            const row = screen.getByTestId('metrics-row');
            expect(row).toHaveAttribute(
                'data-captured-at',
                SNAPSHOT.capturedAt
            );
            expect(row).toHaveAttribute('data-show-caption', 'true');
        });
    });

    it('정규장 중에는 캡션을 켜지 않는다', () => {
        mockSessionOpen.mockReturnValue(true);

        render(
            <OptionsPageClient
                isFund={false}
                symbol="AAPL"
                companyName="Apple"
                snapshot={SNAPSHOT}
                slots={SLOTS}
            />
        );
        expect(screen.getByTestId('ai-analysis')).toHaveAttribute(
            'data-show-basis',
            'false'
        );
        cleanup();

        render(
            <OptionsPageClient
                isFund={false}
                symbol="AAPL"
                companyName="Apple"
                snapshot={SNAPSHOT}
                slots={SLOTS}
            />
        );

        expect(screen.getByTestId('metrics-row')).toHaveAttribute(
            'data-show-caption',
            'false'
        );
    });

    it('정규장 밖이어도 stale이면(배너가 뜨는 경우) 캡션을 켜지 않는다', () => {
        setOiStale();

        render(
            <OptionsPageClient
                isFund={false}
                symbol="AAPL"
                companyName="Apple"
                snapshot={SNAPSHOT}
                slots={SLOTS}
            />
        );

        expect(screen.getByTestId('stale-banner')).toBeInTheDocument();
        expect(screen.getByTestId('metrics-row')).toHaveAttribute(
            'data-show-caption',
            'false'
        );
    });

    it('renders metrics row', () => {
        render(
            <OptionsPageClient
                isFund={false}
                symbol="AAPL"
                companyName="Apple"
                snapshot={SNAPSHOT}
                slots={SLOTS}
            />
        );
        expect(screen.getByTestId('metrics-row')).toBeInTheDocument();
    });

    it('renders charts', () => {
        render(
            <OptionsPageClient
                isFund={false}
                symbol="AAPL"
                companyName="Apple"
                snapshot={SNAPSHOT}
                slots={SLOTS}
            />
        );
        expect(screen.getByTestId('oi-chart')).toBeInTheDocument();
        expect(screen.getByTestId('volume-chart')).toBeInTheDocument();
    });

    it('renders chain table and cross links', () => {
        render(
            <OptionsPageClient
                isFund={false}
                symbol="AAPL"
                companyName="Apple"
                snapshot={SNAPSHOT}
                slots={SLOTS}
            />
        );
        expect(screen.getByTestId('chain-table')).toBeInTheDocument();
        expect(screen.getByTestId('cross-links')).toBeInTheDocument();
    });

    it('광고는 핵심 지표 다음, 행사가별 차트 앞에 둔다', () => {
        render(
            <OptionsPageClient
                isFund={false}
                symbol="AAPL"
                companyName="Apple"
                snapshot={SNAPSHOT}
                slots={SLOTS}
            />
        );

        const ad = screen.getByTestId('ad-slot');
        expect(ad).toHaveAttribute('data-placement', 'symbol-content');
        expect(ad.previousElementSibling).toBe(
            screen.getByTestId('metrics-row')
        );
        expect(ad.nextElementSibling).toContainElement(
            screen.getByTestId('oi-chart')
        );
    });
});
