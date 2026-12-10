import { render } from '@testing-library/react';
import type { MarketFearGreedSnapshot } from '@y0ngha/siglens-core';
import { getTranslations } from 'next-intl/server';
import { beforeAll } from 'vitest';
import koMessages from '@/../messages/ko.json';
import type {
    MarketFearGreedCryptoView,
    MarketFearGreedView,
} from '@/entities/market-fear-greed/model';
import type { EnumLabelTranslator } from '@/shared/lib/enumLabelTranslator';
import { sentimentLabelText } from '@/shared/lib/fearGreedLabels';
import { koMessage } from '@/shared/test-utils/koMessage';
import { MarketFearGreedPage } from '@/widgets/market-fear-greed/MarketFearGreedPage';

/** ko 카탈로그의 팩터 라벨 — 소스 상수를 대체한다. */
const FG = koMessages.shared.lib.fearGreedFactor as unknown as {
    label: Record<string, string>;
    descriptionCrypto: Record<string, string>;
};

let t: EnumLabelTranslator;
beforeAll(async () => {
    t = await getTranslations({ locale: 'ko', namespace: 'shared.enumLabel' });
});

const snapshot: MarketFearGreedSnapshot = {
    score: 62,
    label: 'GREED',
    confidence: 'normal',
    sampleSize: 412,
    asOf: '2026-08-14',
    factors: [
        { key: 'momentum', rawValue: 0.05, percentile: 80 },
        { key: 'volatility', rawValue: -0.1, percentile: 70 },
        { key: 'safe_haven', rawValue: 0.02, percentile: 55 },
        { key: 'junk_bond', rawValue: 0.01, percentile: 60 },
        { key: 'breadth', rawValue: -0.01, percentile: 45 },
    ],
};

const view: MarketFearGreedView = {
    snapshot,
    comparisons: [
        { key: 'now', date: '2026-08-14', score: 62, label: 'GREED' },
        { key: '1w', date: '2026-08-07', score: 58, label: 'GREED' },
        { key: '1m', date: '2026-07-15', score: 40, label: 'FEAR' },
        { key: '1y', date: '2025-08-14', score: 25, label: 'EXTREME_FEAR' },
    ],
};

describe('MarketFearGreedPage', () => {
    describe('with a valid snapshot', () => {
        it('renders the hero score, sentiment text, and asOf date', () => {
            const { container, getByText } = render(
                <MarketFearGreedPage market="us" view={view} />
            );
            // The "now" comparison tile also reads 62 — scope to the hero
            // gauge's SVG (role="img") to avoid matching the mini gauge too.
            const heroSvg = container.querySelector('svg[role="img"]');
            expect(heroSvg?.getAttribute('aria-label')).toContain('62');
            expect(
                getByText(sentimentLabelText('GREED', t))
            ).toBeInTheDocument();
            expect(getByText('2026년 8월 14일 종가 기준')).toBeInTheDocument();
        });

        it('renders all four comparison period labels', () => {
            const { getByText } = render(
                <MarketFearGreedPage market="us" view={view} />
            );
            expect(getByText('현재')).toBeInTheDocument();
            expect(
                getByText(
                    koMessage('shared.seo.symbol.fearGreed.factsPeriodWeek')
                )
            ).toBeInTheDocument();
            expect(
                getByText(
                    koMessage('shared.seo.symbol.fearGreed.factsPeriodMonth')
                )
            ).toBeInTheDocument();
            expect(
                getByText(
                    koMessage('shared.seo.symbol.fearGreed.factsPeriodYear')
                )
            ).toBeInTheDocument();
        });

        it('renders all five factor names', () => {
            const { getByText } = render(
                <MarketFearGreedPage market="us" view={view} />
            );
            expect(getByText(FG.label.momentum)).toBeInTheDocument();
            expect(getByText(FG.label.volatility)).toBeInTheDocument();
            expect(getByText(FG.label.safe_haven)).toBeInTheDocument();
            expect(
                // `junk_bond`는 시장별 이름을 쓴다 — 미국은 하이일드 수요(한국은 신용 스프레드).
                getByText(FG.label.junk_bond_us!)
            ).toBeInTheDocument();
            expect(getByText(FG.label.breadth)).toBeInTheDocument();
        });

        it('renders the CNN-difference footnote', () => {
            const { getByText } = render(
                <MarketFearGreedPage market="us" view={view} />
            );
            const footnote = getByText(/CNN Fear & Greed Index/);
            expect(footnote.textContent).toContain('5개');
            expect(footnote.textContent).toContain('7개');
            expect(footnote.textContent).toContain('풋/콜');
        });

        it('shows the normal-confidence footer for confidence "normal"', () => {
            const { getByText } = render(
                <MarketFearGreedPage market="us" view={view} />
            );
            expect(
                getByText('지난 412거래일과 비교해 매긴 점수예요.')
            ).toBeInTheDocument();
        });
    });

    describe('with confidence "limited"', () => {
        it('surfaces the reduced-confidence text', () => {
            const limitedView: MarketFearGreedView = {
                ...view,
                snapshot: {
                    ...snapshot,
                    confidence: 'limited',
                    sampleSize: 45,
                },
            };
            const { getByText } = render(
                <MarketFearGreedPage market="us" view={limitedView} />
            );
            expect(
                getByText(
                    '비교할 기록이 45거래일뿐이라 점수가 덜 정확할 수 있어요.'
                )
            ).toBeInTheDocument();
        });
    });

    describe('with a null snapshot', () => {
        it('renders the empty state without throwing and without a gauge', () => {
            const emptyView: MarketFearGreedView = {
                snapshot: null,
                comparisons: [],
            };
            const { getByText, container } = render(
                <MarketFearGreedPage market="us" view={emptyView} />
            );
            expect(
                getByText(
                    koMessage(
                        'widgets.market-fear-greed.MarketFearGreedPage.1d7b3e'
                    )
                )
            ).toBeInTheDocument();
            expect(container.querySelector('svg[role="img"]')).toBeNull();
        });
    });

    /*
     * 섹션 제목 톤 가드 — h2가 자기가 거느린 요인 h3보다 작거나 흐려지면 위계가
     * 뒤집힌다. 리터럴 클래스로 돌아가는 드리프트를 토큰 값으로 막는다.
     */
    it('섹션 제목이 HEADING_SECTION 톤을 유지한다', () => {
        const { getAllByRole } = render(
            <MarketFearGreedPage market="us" view={view} />
        );
        const headings = getAllByRole('heading', { level: 2 });
        expect(headings).toHaveLength(2);
        for (const h of headings) {
            const tokens = h.className.split(/\s+/);
            expect(tokens).toContain('text-lg');
            expect(tokens).toContain('font-semibold');
            expect(tokens).toContain('text-secondary-100');
            /* 이전 톤으로의 회귀를 직접 막는다. */
            expect(tokens).not.toContain('text-sm');
            expect(tokens).not.toContain('font-medium');
        }
    });
});

describe('MarketFearGreedPage — crypto', () => {
    const cryptoView: MarketFearGreedCryptoView = {
        snapshot: {
            score: 28,
            label: 'FEAR',
            confidence: 'normal',
            sampleSize: 900,
            asOf: '2026-09-24',
            factors: [
                { key: 'momentum', rawValue: -0.1, percentile: 20 },
                { key: 'downside_volatility', rawValue: -0.03, percentile: 30 },
                { key: 'safe_haven', rawValue: -0.05, percentile: 25 },
                { key: 'breadth', rawValue: 0.2, percentile: 15 },
                { key: 'alt_season', rawValue: 0.3, percentile: 40 },
                { key: 'volume_flow', rawValue: 0.45, percentile: 35 },
            ],
        },
        comparisons: [],
    };

    it('renders one bar per crypto factor with crypto labels and descriptions', () => {
        const { getByText, getAllByRole } = render(
            <MarketFearGreedPage market="crypto" view={cryptoView} />
        );

        expect(getAllByRole('progressbar')).toHaveLength(6);
        for (const { key } of cryptoView.snapshot!.factors) {
            expect(getByText(FG.label[key]!)).toBeInTheDocument();
            expect(getByText(FG.descriptionCrypto[key]!)).toBeInTheDocument();
        }
    });

    it('explains how it differs from alternative.me instead of CNN', () => {
        const { getByText, queryByText } = render(
            <MarketFearGreedPage market="crypto" view={cryptoView} />
        );

        expect(getByText(/alternative\.me/)).toBeInTheDocument();
        expect(queryByText(/CNN/)).not.toBeInTheDocument();
    });
});
