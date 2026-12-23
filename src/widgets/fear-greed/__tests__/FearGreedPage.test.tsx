import { render } from '@testing-library/react';
import type { FearGreedSnapshot } from '@y0ngha/siglens-core';
import { renderToString } from 'react-dom/server';
import {
    ShareableAnalysisProvider,
    useShareable,
} from '@/features/share/model/ShareableAnalysisContext';
import { IntlTestProvider } from '@/shared/test-utils/intlRenderWrapper';
import { FearGreedPage } from '@/widgets/fear-greed/FearGreedPage';

const baseSnapshot: FearGreedSnapshot = {
    score: 50,
    label: 'NEUTRAL',
    groups: [
        { name: 'Flow', score: 45, factors: [] },
        { name: 'Trend', score: 55, factors: [] },
    ],
    confidence: 'normal',
    sampleSize: 200,
    warning: null,
};

const SEED_UPDATED_AT = Date.parse('2026-10-01T00:00:00Z');

const { mockUseFearGreedFromSymbol } = vi.hoisted(() => ({
    mockUseFearGreedFromSymbol: vi.fn(),
}));
vi.mock('@/widgets/fear-greed/hooks/useFearGreedFromSymbol', () => ({
    useFearGreedFromSymbol: (...args: unknown[]) =>
        mockUseFearGreedFromSymbol(...args),
}));

// Mock the chart subcomponent (it uses lightweight-charts and is hard to render under jsdom).
vi.mock('@/widgets/fear-greed/FearGreedHistoricalChart', () => ({
    FearGreedHistoricalChart: () => null,
}));

describe('FearGreedPage', () => {
    /**
     * 게이지·칩·그룹은 서버 seed로 SSR된다 — 예전의 하이드레이션 게이트(점수 없는
     * 스켈레톤)는 없다. 재조회가 사람 입력 이후로 미뤄져 하이드레이션 렌더가 SSR과
     * 같은 seed를 읽으므로 #418 위험이 없다(`FearGreedPage` 본문 주석).
     */
    describe('server render (renderToString)', () => {
        beforeEach(() => {
            mockUseFearGreedFromSymbol.mockReturnValue({
                snapshot: baseSnapshot,
                history: [],
                dataUpdatedAt: SEED_UPDATED_AT,
            });
        });

        function renderServerHtml(): string {
            return renderToString(
                <IntlTestProvider>
                    <FearGreedPage symbol="BTCUSD" />
                </IntlTestProvider>
            );
        }

        it('점수와 라벨 칩을 서버 HTML에 싣는다', () => {
            const html = renderServerHtml();
            expect(html).toContain('>50<');
            expect(html).toContain('중립');
        });

        /**
         * 차트는 마지막 252점이라 매일 거래하는 암호화폐는 약 8개월이다. 제목이 "최근 1년"으로
         * 고정돼 있으면 틀리므로, 그려지는 점이 걸친 기간에서 정한다.
         */
        it('암호화폐처럼 매일 쌓인 252점이면 제목이 "최근 8개월"이다', () => {
            const start = Date.UTC(2025, 0, 1);
            mockUseFearGreedFromSymbol.mockReturnValue({
                snapshot: baseSnapshot,
                history: Array.from({ length: 300 }, (_, i) => ({
                    date: new Date(start + i * 86_400_000)
                        .toISOString()
                        .slice(0, 10),
                    score: 50,
                    label: 'NEUTRAL' as const,
                })),
                dataUpdatedAt: SEED_UPDATED_AT,
            });
            const html = renderServerHtml();
            expect(html).toContain('공포 탐욕 지수 추이 (최근 8개월)');
            expect(html).not.toContain('최근 1년');
        });

        it('그릴 점이 없으면 기존 제목(최근 1년)을 그대로 둔다', () => {
            expect(renderServerHtml()).toContain(
                '공포 탐욕 지수 추이 (최근 1년)'
            );
        });

        it('그룹 막대를 서버 HTML에 싣는다', () => {
            const html = renderServerHtml();
            expect(html).toContain('수급 그룹');
            expect(html).toContain('추세 그룹');
        });

        it('로딩 스켈레톤(status)을 내지 않는다', () => {
            const html = renderServerHtml();
            expect(html).not.toContain('role="status"');
            expect(html).not.toContain('aria-busy="true"');
        });
    });

    /**
     * 서버 봉 조회가 실패해 seed가 없으면(`hasSeed={false}`) 서버 렌더에서 쿼리 훅을 부르지
     * 않는다 — 훅의 `useSuspenseQuery`가 Server Function을 서버 렌더 중에 불러 페이지가 500이
     * 되던 경로다(2026-10-07 운영 `/[symbol]/fear-greed`).
     */
    describe('without server seed (hasSeed=false)', () => {
        beforeEach(() => {
            mockUseFearGreedFromSymbol.mockClear();
            mockUseFearGreedFromSymbol.mockReturnValue({
                snapshot: baseSnapshot,
                history: [],
                dataUpdatedAt: SEED_UPDATED_AT,
            });
        });

        it('서버 렌더는 쿼리 훅을 부르지 않고 스켈레톤만 낸다', () => {
            const html = renderToString(
                <IntlTestProvider>
                    <FearGreedPage symbol="ATGSF" hasSeed={false} />
                </IntlTestProvider>
            );
            expect(mockUseFearGreedFromSymbol).not.toHaveBeenCalled();
            expect(html).toContain('role="status"');
            expect(html).toContain('aria-busy="true"');
            expect(html).not.toContain('>50<');
        });

        it('브라우저 렌더에서는 쿼리를 마운트해 점수를 그린다', () => {
            const { getAllByText } = render(
                <FearGreedPage symbol="ATGSF" hasSeed={false} />
            );
            expect(mockUseFearGreedFromSymbol).toHaveBeenCalledWith(
                expect.objectContaining({ symbol: 'ATGSF' })
            );
            expect(getAllByText('50').length).toBeGreaterThan(0);
        });
    });

    describe('client render', () => {
        describe('with snapshot', () => {
            beforeEach(() => {
                mockUseFearGreedFromSymbol.mockReturnValue({
                    snapshot: baseSnapshot,
                    history: [],
                    dataUpdatedAt: SEED_UPDATED_AT,
                });
            });

            it('renders Hero score and the sample-size footer', () => {
                const { getByText, getAllByText } = render(
                    <FearGreedPage symbol="NVDA" />
                );
                // Hero focal-stack score `50` and the gauge tick label `50` both render,
                // so we expect at least 2 matches (one for the focal score, one for the tick).
                expect(getAllByText('50').length).toBeGreaterThanOrEqual(2);
                expect(
                    getByText('지난 200거래일과 비교해 매긴 점수예요.')
                ).toBeInTheDocument();
            });

            it('limited confidence swaps in the reduced-accuracy footer', () => {
                mockUseFearGreedFromSymbol.mockReturnValue({
                    snapshot: {
                        ...baseSnapshot,
                        confidence: 'limited',
                        sampleSize: 45,
                    },
                    history: [],
                    dataUpdatedAt: SEED_UPDATED_AT,
                });
                const { getByText } = render(<FearGreedPage symbol="NVDA" />);
                expect(
                    getByText(
                        '비교할 기록이 45거래일뿐이라 점수가 덜 정확할 수 있어요.'
                    )
                ).toBeInTheDocument();
            });

            it('hideSampleFooter removes the footer but keeps the rest', () => {
                const { queryByText, getAllByText } = render(
                    <FearGreedPage symbol="NVDA" hideSampleFooter />
                );
                expect(queryByText(/거래일/)).toBeNull();
                expect(getAllByText('50').length).toBeGreaterThanOrEqual(2);
            });

            it('renders all groups', () => {
                const { getByText } = render(<FearGreedPage symbol="NVDA" />);
                expect(getByText('수급 그룹')).toBeInTheDocument();
                expect(getByText('추세 그룹')).toBeInTheDocument();
            });
        });

        describe('without snapshot', () => {
            it('renders insufficient-data placeholder', () => {
                mockUseFearGreedFromSymbol.mockReturnValue({
                    snapshot: null,
                    history: [],
                    dataUpdatedAt: SEED_UPDATED_AT,
                });
                const { getByText } = render(<FearGreedPage symbol="NVDA" />);
                expect(
                    getByText(/공포 탐욕 지수를 계산할 데이터가 부족해요/)
                ).toBeInTheDocument();
            });
        });

        /**
         * fear-greed is deterministic (no async analysis job), so the
         * registered `trigger` is a no-op — but `ShareButton` always calls it
         * on click regardless of kind. This verifies the real user-visible
         * contract: calling the registered trigger is safe (doesn't throw)
         * and doesn't mutate the already-rendered snapshot UI.
         */
        describe('share registration trigger', () => {
            beforeEach(() => {
                mockUseFearGreedFromSymbol.mockReturnValue({
                    snapshot: baseSnapshot,
                    history: [],
                    dataUpdatedAt: SEED_UPDATED_AT,
                });
            });

            function ShareTriggerProbe() {
                const shareable = useShareable();
                return (
                    <button type="button" onClick={() => shareable?.trigger()}>
                        invoke-trigger
                    </button>
                );
            }

            it('registers a no-op trigger that is safe to call and leaves the snapshot UI unchanged', () => {
                const { getByText, getByRole } = render(
                    <ShareableAnalysisProvider>
                        <FearGreedPage symbol="NVDA" />
                        <ShareTriggerProbe />
                    </ShareableAnalysisProvider>
                );

                expect(
                    getByText('지난 200거래일과 비교해 매긴 점수예요.')
                ).toBeInTheDocument();
                expect(() =>
                    getByRole('button', { name: 'invoke-trigger' }).click()
                ).not.toThrow();
                // Trigger is a pure no-op — the same snapshot text still renders.
                expect(
                    getByText('지난 200거래일과 비교해 매긴 점수예요.')
                ).toBeInTheDocument();
            });
        });

        /**
         * 공유 버튼은 등록된 값을 읽는다. 등록은 `analyzedAt` 같은 원시값이 바뀔 때만 다시
         * 일어나므로, 재조회가 가져온 새 스냅샷이 공유에 실리려면 받은 시각이 따라 바뀌어야 한다.
         */
        describe('share registration payload', () => {
            function ShareProbe() {
                const shareable = useShareable();
                return (
                    <output data-testid="shared">
                        {JSON.stringify({
                            result: shareable?.result ?? null,
                            context: shareable?.context ?? null,
                        })}
                    </output>
                );
            }

            function readShared(getByTestId: (id: string) => HTMLElement): {
                result: { score: number } | null;
                context: { displayName: string; analyzedAt: string } | null;
            } {
                return JSON.parse(getByTestId('shared').textContent ?? 'null');
            }

            function tree(displayName?: string) {
                return (
                    <ShareableAnalysisProvider>
                        <FearGreedPage
                            symbol="NVDA"
                            displayName={displayName}
                        />
                        <ShareProbe />
                    </ShareableAnalysisProvider>
                );
            }

            it('재조회로 새 스냅샷이 오면 등록된 결과가 새 점수로 바뀐다', () => {
                mockUseFearGreedFromSymbol.mockReturnValue({
                    snapshot: baseSnapshot,
                    history: [],
                    dataUpdatedAt: SEED_UPDATED_AT,
                });
                const { getByTestId, rerender } = render(tree());
                expect(readShared(getByTestId).result?.score).toBe(50);

                mockUseFearGreedFromSymbol.mockReturnValue({
                    snapshot: { ...baseSnapshot, score: 72 },
                    history: [],
                    dataUpdatedAt: Date.parse('2026-10-02T09:30:00Z'),
                });
                rerender(tree());

                expect(readShared(getByTestId).result?.score).toBe(72);
            });

            it('스냅샷을 받은 시각을 analyzedAt(ISO)으로 등록한다', () => {
                mockUseFearGreedFromSymbol.mockReturnValue({
                    snapshot: baseSnapshot,
                    history: [],
                    dataUpdatedAt: Date.parse('2026-10-02T09:30:00Z'),
                });
                const { getByTestId } = render(tree());
                expect(readShared(getByTestId).context?.analyzedAt).toBe(
                    '2026-10-02T09:30:00.000Z'
                );
            });

            it('displayName을 받으면 회사명으로 등록한다', () => {
                mockUseFearGreedFromSymbol.mockReturnValue({
                    snapshot: baseSnapshot,
                    history: [],
                    dataUpdatedAt: SEED_UPDATED_AT,
                });
                const { getByTestId } = render(tree('NVIDIA Corporation'));
                expect(readShared(getByTestId).context?.displayName).toBe(
                    'NVIDIA Corporation'
                );
            });

            it('displayName이 없으면 심볼로 등록한다', () => {
                mockUseFearGreedFromSymbol.mockReturnValue({
                    snapshot: baseSnapshot,
                    history: [],
                    dataUpdatedAt: SEED_UPDATED_AT,
                });
                const { getByTestId } = render(tree());
                expect(readShared(getByTestId).context?.displayName).toBe(
                    'NVDA'
                );
            });
        });

        describe('limited confidence', () => {
            it('renders limited confidence note', () => {
                mockUseFearGreedFromSymbol.mockReturnValue({
                    snapshot: { ...baseSnapshot, confidence: 'limited' },
                    history: [],
                    dataUpdatedAt: SEED_UPDATED_AT,
                });
                const { getAllByText, getByText } = render(
                    <FearGreedPage symbol="NVDA" />
                );
                // 배지('데이터 부족')와 하단 안내문이 함께 제한 상태를 알린다.
                expect(
                    getAllByText(/데이터 부족/).length
                ).toBeGreaterThanOrEqual(1);
                expect(
                    getByText(/점수가 덜 정확할 수 있어요/)
                ).toBeInTheDocument();
            });
        });
    });

    describe('afterGaugeSlot (현재 점수 다음 자리)', () => {
        const slot = <div data-testid="slot" />;

        it('기간별 비교와 그룹 점수 사이에 그린다', () => {
            mockUseFearGreedFromSymbol.mockReturnValue({
                snapshot: baseSnapshot,
                history: [],
                dataUpdatedAt: SEED_UPDATED_AT,
            });
            const { getByTestId, getByRole } = render(
                <FearGreedPage symbol="NVDA" afterGaugeSlot={slot} />
            );

            const wrapper = getByTestId('slot').parentElement;
            const groups = getByRole('heading', { name: /수급 그룹/ });
            expect(wrapper?.previousElementSibling?.tagName).toBe('SECTION');
            expect(wrapper?.nextElementSibling).toContainElement(groups);
        });

        it('점수가 없으면 그리지 않는다', () => {
            mockUseFearGreedFromSymbol.mockReturnValue({
                snapshot: null,
                history: [],
                dataUpdatedAt: SEED_UPDATED_AT,
            });
            const { queryByTestId } = render(
                <FearGreedPage symbol="NVDA" afterGaugeSlot={slot} />
            );

            expect(queryByTestId('slot')).toBeNull();
        });
    });
});
