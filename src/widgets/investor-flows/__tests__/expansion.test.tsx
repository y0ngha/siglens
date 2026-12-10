import { render, screen, within } from '@testing-library/react';
import type {
    InvestorFlowsSnapshot,
    SqueezeRiskScore,
} from '@y0ngha/siglens-core';
// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import {
    evaluate,
    makeExpandedSnapshot,
    makeFailsToDeliver,
    makeOffering,
    makeProposedSale,
    makeSnapshot,
    makeSqueezeContext,
    makeThresholdList,
} from '@/entities/investor-flows/__tests__/fixtures/flowsFixtures';
import type { CollectingArms } from '@/entities/investor-flows/model';
import { koMessage } from '@/shared/test-utils/koMessage';
import { DilutionSection } from '../sections/DilutionSection';
import { FailsToDeliverBlock } from '../sections/FailsToDeliverBlock';
import { OptionsPositionsBlock } from '../sections/OptionsPositionsBlock';
import { ProposedSalesBlock } from '../sections/ProposedSalesBlock';
import { ShortSection } from '../sections/ShortSection';
import { SqueezeScoreCard } from '../sections/SqueezeScoreCard';
import { ThresholdListBadge } from '../sections/ThresholdListBadge';

vi.mock('@/shared/ui/InfoTooltip', () => ({
    InfoTooltip: ({ children }: { children: React.ReactNode }) => (
        <span data-testid="info-tooltip">{children}</span>
    ),
}));

const NO_ARMS: CollectingArms = {
    institutional: false,
    short: false,
    failsToDeliver: false,
    proposedSales: false,
    offerings: false,
    thresholdList: false,
};

const WINDOW = { from: '2026-04-19', to: '2026-10-16', days: 180 };

function squeezeRisk(over: Partial<SqueezeRiskScore> = {}): SqueezeRiskScore {
    return {
        score: 72,
        level: 'high',
        components: [
            {
                id: 'short_interest_pct_float',
                value: 19.5,
                normalized: 0.8,
                weight: 0.3,
                contribution: 24,
            },
            {
                id: 'price_change_20d',
                value: 22,
                normalized: 0.9,
                weight: 0.25,
                contribution: 23,
            },
        ],
        missing: [],
        sufficiency: 'full',
        levelCapped: false,
        includesFinra: true,
        includesExchangeLists: false,
        asOf: '2026-10-16',
        lastBarDate: '2026-10-15',
        ...over,
    };
}

describe('SqueezeScoreCard', () => {
    it('shows the core score, a text level label and each component with its points', () => {
        render(<SqueezeScoreCard risk={squeezeRisk()} />);
        const card = screen.getByTestId('flows-squeeze-card');
        expect(within(card).getByText('72 / 100')).toBeInTheDocument();
        expect(within(card).getByText('높음')).toBeInTheDocument();
        expect(
            within(card).getByText(/공매도 잔고\(유통주식 대비\)/)
        ).toBeInTheDocument();
        expect(within(card).getByText('+24점')).toBeInTheDocument();
        expect(within(card).getByText('19.50%')).toBeInTheDocument();
        expect(within(card).getByText('+22.0%')).toBeInTheDocument();
    });

    it('과열 목록 연속 등재는 정수 거래일로, 등재되지 않았으면(0) "없음"으로 보인다(0.0일이 아니다)', () => {
        const thresholdComponent = (value: number) => ({
            id: 'threshold_list_days' as const,
            value,
            normalized: value > 0 ? 0.5 : 0,
            weight: 0.1,
            contribution: value > 0 ? 5 : 0,
        });
        const { unmount } = render(
            <SqueezeScoreCard
                risk={squeezeRisk({ components: [thresholdComponent(15)] })}
            />
        );
        expect(screen.getByText('15거래일')).toBeInTheDocument();
        unmount();

        render(
            <SqueezeScoreCard
                risk={squeezeRisk({ components: [thresholdComponent(0)] })}
            />
        );
        const card = screen.getByTestId('flows-squeeze-card');
        expect(within(card).getByText('없음')).toBeInTheDocument();
        expect(within(card).queryByText(/0\.0일/)).toBeNull();
    });

    it('names the sources that went in, and the last close the price inputs used', () => {
        render(<SqueezeScoreCard risk={squeezeRisk()} />);
        expect(
            screen.getByText(
                '반영한 자료: FINRA 공매도, 일봉 가격과 거래량 (가격은 2026-10-15 종가까지)'
            )
        ).toBeInTheDocument();
    });

    it('lists the exchange lists and SEC fails only when they contributed', () => {
        render(
            <SqueezeScoreCard
                risk={squeezeRisk({
                    includesFinra: false,
                    includesExchangeLists: true,
                    lastBarDate: null,
                    components: [
                        {
                            id: 'fails_to_deliver_pct',
                            value: 0.6,
                            normalized: 0.6,
                            weight: 0.5,
                            contribution: 30,
                        },
                    ],
                })}
            />
        );
        expect(
            screen.getByText('반영한 자료: SEC 결제 불이행, 거래소 과열 목록')
        ).toBeInTheDocument();
    });

    it('explains a partial score and a capped level', () => {
        render(
            <SqueezeScoreCard
                risk={squeezeRisk({
                    sufficiency: 'partial',
                    missing: ['days_to_cover', 'short_interest_trend'],
                    levelCapped: true,
                    level: 'elevated',
                })}
            />
        );
        expect(
            screen.getByText(/자료 2개가 없어 남은 자료로/)
        ).toBeInTheDocument();
        expect(
            screen.getByText(/'주의'보다 높게 보지 않아요/)
        ).toBeInTheDocument();
        expect(screen.getByText('주의')).toBeInTheDocument();
    });

    it('says it did not score when the short side is insufficient (no number)', () => {
        render(
            <SqueezeScoreCard
                risk={squeezeRisk({
                    score: null,
                    level: null,
                    components: [],
                    sufficiency: 'insufficient',
                })}
            />
        );
        expect(
            screen.getByText(/공매도 쪽 데이터가 부족해 점수를 내지 않았어요/)
        ).toBeInTheDocument();
        expect(screen.queryByText(/\/ 100/)).toBeNull();
    });
});

describe('FailsToDeliverBlock', () => {
    const metrics = evaluate(makeExpandedSnapshot()).short.metrics;

    it('shows the recent peak with its own settlement date', () => {
        render(
            <FailsToDeliverBlock
                points={makeFailsToDeliver()}
                metrics={{
                    ...metrics,
                    failsToDeliverPeakQty: 4_200_000,
                    failsToDeliverPeakDate: '2026-09-24',
                }}
                collecting={false}
            />
        );
        expect(
            screen.getByText(koMessage('widgets.investor-flows.ftd.peakQty'))
        ).toBeInTheDocument();
        expect(screen.getByText('결제일 2026-09-24')).toBeInTheDocument();
    });

    it('keeps four decimals for a tiny share of outstanding instead of showing 0.00%', () => {
        render(
            <FailsToDeliverBlock
                points={makeFailsToDeliver()}
                metrics={{ ...metrics, failsToDeliverPctOutstanding: 0.0006 }}
                collecting={false}
            />
        );
        expect(screen.getByText('0.0006%')).toBeInTheDocument();
        expect(screen.queryByText('0.00%')).toBeNull();
    });

    it('shows a lower bound instead of 0.0000% when the share rounds to zero even at four decimals', () => {
        render(
            <FailsToDeliverBlock
                points={makeFailsToDeliver()}
                metrics={{ ...metrics, failsToDeliverPctOutstanding: 0.00002 }}
                collecting={false}
            />
        );
        expect(screen.getByText('<0.0001%')).toBeInTheDocument();
        expect(screen.queryByText('0.0000%')).toBeNull();
    });

    it('draws the bar chart, the latest date and the SEC caveat and lag note', () => {
        render(
            <FailsToDeliverBlock
                points={makeFailsToDeliver()}
                metrics={metrics}
                collecting={false}
            />
        );
        expect(
            screen.getByRole('img', { name: /결제 불이행이 있던 5개 결제일/ })
        ).toBeInTheDocument();
        expect(
            screen.getByText('가장 최근 기록은 결제일 2026-09-30예요.')
        ).toBeInTheDocument();
        expect(
            screen.getByText(/결제 불이행은 무차입 공매도의 증거가 아니에요/)
        ).toBeInTheDocument();
        expect(screen.getByText(/약 2주 뒤에 공개해요/)).toBeInTheDocument();
    });

    it('says there were no fails in the window for an empty list', () => {
        render(
            <FailsToDeliverBlock
                points={[]}
                metrics={metrics}
                collecting={false}
            />
        );
        expect(
            screen.getByText(/최근 120일 동안 결제 불이행 기록이 없어요/)
        ).toBeInTheDocument();
        expect(screen.queryByRole('img')).toBeNull();
    });

    it('says it could not load for null (different from "no fails")', () => {
        render(
            <FailsToDeliverBlock
                points={null}
                metrics={metrics}
                collecting={false}
            />
        );
        expect(
            screen.getByText(/결제 불이행 자료를 불러오지 못했어요/)
        ).toBeInTheDocument();
    });

    it('shows the collecting notice while the first file is not stored yet', () => {
        render(
            <FailsToDeliverBlock points={[]} metrics={metrics} collecting />
        );
        expect(
            screen.getByTestId('flows-collecting-failsToDeliver')
        ).toBeInTheDocument();
    });
});

describe('ThresholdListBadge', () => {
    it('shows a listed badge with the streak, markets and dated exchange source', () => {
        render(<ThresholdListBadge status={makeThresholdList()} />);
        expect(
            screen.getByText(
                koMessage('widgets.investor-flows.threshold.listedBadge')
            )
        ).toBeInTheDocument();
        expect(screen.getByText('15거래일 연속, Nasdaq')).toBeInTheDocument();
        expect(
            screen.getByText('출처: Nasdaq, NYSE, Cboe (2026-10-15 목록 기준)')
        ).toBeInTheDocument();
    });

    it('states "not listed" plainly without the warning badge', () => {
        render(
            <ThresholdListBadge
                status={makeThresholdList({
                    listed: false,
                    consecutiveDays: 0,
                    markets: [],
                })}
            />
        );
        expect(
            screen.getByText(
                koMessage('widgets.investor-flows.threshold.notListed')
            )
        ).toBeInTheDocument();
        expect(
            screen.queryByText(
                koMessage('widgets.investor-flows.threshold.listedBadge')
            )
        ).toBeNull();
    });

    it('says it is collecting before the first list (and claims no source yet)', () => {
        render(<ThresholdListBadge status={null} />);
        expect(
            screen.getByText(
                koMessage('widgets.investor-flows.threshold.collecting')
            )
        ).toBeInTheDocument();
        expect(screen.queryByText(/출처/)).toBeNull();
    });
});

describe('ProposedSalesBlock', () => {
    it('lists filer, relationship, shares, value, sale date and a 10b5-1 badge for planned sales', () => {
        render(
            <ProposedSalesBlock
                sales={[
                    makeProposedSale(),
                    makeProposedSale({
                        filer: 'Fixture Director C',
                        filingDate: '2026-09-01',
                        planAdoptionDate: null,
                    }),
                ]}
                collecting={false}
            />
        );
        const block = screen.getByTestId('flows-form144');
        expect(
            within(block).getAllByText('Fixture Officer F').length
        ).toBeGreaterThan(0);
        // 카드(좁은 화면)와 표(넓은 화면) 두 벌이라 배지는 계획 매도 1건 × 2다.
        expect(
            within(block).getAllByText(
                koMessage('widgets.investor-flows.form144.planBadge')
            )
        ).toHaveLength(2);
        expect(within(block).getAllByText('2026-10-13').length).toBeGreaterThan(
            0
        );
        const link = within(block).getAllByRole('link', {
            name: 'Fixture Officer F 매도 예정 신고 공시 보기',
        })[0];
        expect(link).toHaveAttribute('rel', 'noopener noreferrer');
        expect(link).toHaveAttribute('target', '_blank');
    });

    it('does not link a non-https URL', () => {
        render(
            <ProposedSalesBlock
                sales={[makeProposedSale({ url: 'javascript:alert(1)' })]}
                collecting={false}
            />
        );
        expect(
            screen.queryByRole('link', { name: /매도 예정 신고 공시 보기/ })
        ).toBeNull();
    });

    it('separates "none on file", "could not load" and "collecting"', () => {
        const { rerender } = render(
            <ProposedSalesBlock sales={[]} collecting={false} />
        );
        expect(
            screen.getByText(koMessage('widgets.investor-flows.form144.none'))
        ).toBeInTheDocument();
        rerender(<ProposedSalesBlock sales={undefined} collecting={false} />);
        expect(
            screen.getByText(/매도 예정 신고를 불러오지 못했어요/)
        ).toBeInTheDocument();
        rerender(<ProposedSalesBlock sales={[]} collecting />);
        expect(
            screen.getByTestId('flows-collecting-filings')
        ).toBeInTheDocument();
    });
});

describe('DilutionSection', () => {
    it('차트 배지가 점프하는 제목은 sticky 헤더 아래로 띄운다(scroll-mt)', () => {
        render(
            <DilutionSection
                filings={[makeOffering()]}
                scoringWindow={WINDOW}
                collecting={false}
            />
        );
        const heading = document.getElementById('flows-dilution-heading');
        expect(heading).not.toBeNull();
        expect(heading).toHaveClass('scroll-mt-24');
    });

    it('shows kind badges as text, the form, date, SEC link and the scoring window', () => {
        render(
            <DilutionSection
                filings={[
                    makeOffering(),
                    makeOffering({
                        form: 'S-3ASR',
                        kind: 'shelf',
                        filingDate: '2026-07-10',
                        url: 'https://www.sec.gov/s3',
                    }),
                    makeOffering({
                        form: 'D',
                        kind: 'private_placement',
                        filingDate: '2026-05-01',
                        url: 'https://www.sec.gov/d',
                    }),
                ]}
                scoringWindow={WINDOW}
                collecting={false}
            />
        );
        const section = screen
            .getByRole('heading', { level: 2, name: /증자 희석 공시/ })
            .closest('section') as HTMLElement;
        for (const label of ['ATM', '선반 등록', '사모']) {
            expect(within(section).getByText(label)).toBeInTheDocument();
        }
        expect(within(section).getByText('424B5')).toBeInTheDocument();
        const links = within(section).getAllByRole('link', {
            name: /SEC 원문/,
        });
        expect(links).toHaveLength(3);
        // 같은 글자의 링크가 여럿이어도 이름(양식·제출일)으로 서로 구분된다.
        expect(
            new Set(links.map(link => link.getAttribute('aria-label')))
        ).toHaveProperty('size', 3);
        expect(
            within(section).getByText(
                '점수는 최근 180일(2026-04-19 ~ 2026-10-16) 공시로 매겨요.'
            )
        ).toBeInTheDocument();
        expect(
            within(section).getByText(/출처: 미국 SEC EDGAR/)
        ).toBeInTheDocument();
    });

    it('separates "none on file", "could not load" and "collecting"', () => {
        const { rerender } = render(
            <DilutionSection
                filings={[]}
                scoringWindow={WINDOW}
                collecting={false}
            />
        );
        expect(
            screen.getByText(koMessage('widgets.investor-flows.dilution.none'))
        ).toBeInTheDocument();
        rerender(
            <DilutionSection
                filings={undefined}
                scoringWindow={WINDOW}
                collecting={false}
            />
        );
        expect(
            screen.getByText(/증자 희석 공시를 불러오지 못했어요/)
        ).toBeInTheDocument();
        rerender(
            <DilutionSection filings={[]} scoringWindow={WINDOW} collecting />
        );
        expect(
            screen.getByTestId('flows-collecting-filings')
        ).toBeInTheDocument();
    });
});

describe('OptionsPositionsBlock', () => {
    it('shows put and call notional with filer counts, the hedge caveat and the core ratio', () => {
        const snapshot = makeExpandedSnapshot();
        const metrics = evaluate(snapshot).institutional.metrics;
        render(
            <OptionsPositionsBlock
                quarters={snapshot.institutional.options ?? []}
                metrics={metrics}
            />
        );
        const block = screen.getByTestId('flows-options');
        expect(
            within(block).getByText(/헤지일 때가 많아요/)
        ).toBeInTheDocument();
        expect(within(block).getAllByText(/640곳/).length).toBeGreaterThan(0);
        expect(
            within(block).getByText(
                /2026-06-30 풋\/콜 명목 비율 1\.47 \(직전 분기 0\.75\)/
            )
        ).toBeInTheDocument();
    });

    it('renders nothing without option quarters', () => {
        const { container } = render(
            <OptionsPositionsBlock
                quarters={[]}
                metrics={evaluate(makeSnapshot()).institutional.metrics}
            />
        );
        expect(container).toBeEmptyDOMElement();
    });
});

describe('ShortSection — expansion wiring', () => {
    const props = (
        snapshot: InvestorFlowsSnapshot,
        over: { regShoEnabled?: boolean; squeeze?: boolean } = {}
    ) => ({
        snapshot,
        scorecard: evaluate(
            snapshot,
            true,
            over.squeeze === false
                ? {}
                : { squeezeContext: makeSqueezeContext() }
        ),
        finraEnabled: true,
        regShoEnabled: over.regShoEnabled ?? true,
        collecting: NO_ARMS,
    });

    it('puts the squeeze score card first when core scored it with price context', () => {
        render(<ShortSection {...props(makeExpandedSnapshot())} />);
        const section = screen
            .getByRole('heading', { level: 2, name: /^공매도/ })
            .closest('section') as HTMLElement;
        const card = within(section).getByTestId('flows-squeeze-card');
        const ftd = within(section).getByTestId('flows-ftd');
        expect(
            card.compareDocumentPosition(ftd) & Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
    });

    it('omits the squeeze card without price context', () => {
        render(
            <ShortSection
                {...props(makeExpandedSnapshot(), { squeeze: false })}
            />
        );
        expect(screen.queryByTestId('flows-squeeze-card')).toBeNull();
    });

    it('draws the threshold badge only while the Reg SHO flag is on', () => {
        const snapshot = makeExpandedSnapshot({
            thresholdList: makeThresholdList(),
        });
        const { rerender } = render(<ShortSection {...props(snapshot)} />);
        expect(screen.getByTestId('flows-threshold')).toBeInTheDocument();
        rerender(
            <ShortSection {...props(snapshot, { regShoEnabled: false })} />
        );
        expect(screen.queryByTestId('flows-threshold')).toBeNull();
        expect(screen.queryByText(/Nasdaq/)).toBeNull();
    });
});
