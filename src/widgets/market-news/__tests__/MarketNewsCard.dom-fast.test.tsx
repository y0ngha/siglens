import { render, screen } from '@testing-library/react';
import { getTranslations } from 'next-intl/server';
import { describe, it, expect, beforeAll, type MockInstance } from 'vitest';
import type { MarketNewsCardItem } from '@/entities/market-news/lib/toCardItem';
import type { EnumLabelTranslator } from '@/shared/lib/enumLabelTranslator';
import { sentimentLabel, SENTIMENT_CLASS } from '@/shared/lib/sentimentDisplay';
import { koMessage } from '@/shared/test-utils/koMessage';
import { MarketNewsCard } from '@/widgets/market-news/MarketNewsCard';

let t: EnumLabelTranslator;
beforeAll(async () => {
    t = await getTranslations({ locale: 'ko', namespace: 'shared.enumLabel' });
});

const BASE: MarketNewsCardItem = {
    id: 'm1',
    url: 'https://example.com/btc',
    source: 'CoinWire',
    publishedAt: '2026-06-15T10:00:00Z',
    titleEn: 'BTC hits record',
    titleKo: 'BTC 상승',
    summaryKo: 'BTC 요약이에요.',
    bodyKo: null,
    sentiment: 'bullish' as const,
    priceImpact: 'high' as const,
    category: 'macro' as const,
    tickers: [],
};

describe('MarketNewsCard는', () => {
    it('암호화폐 티커 칩을 표시하되 딥링크는 걸지 않는다', () => {
        render(
            <MarketNewsCard
                category="crypto"
                item={{ ...BASE, tickers: ['BTCUSD'] }}
            />
        );
        const chip = screen.getByText('BTCUSD');
        // For non-stock categories, the chip must NOT be wrapped in an anchor.
        expect(chip.closest('a')).toBeNull();
    });

    it('큐레이션 주식 티커 칩은 색인되는 뉴스 탭 /[symbol]/news로 딥링크한다', () => {
        render(
            <MarketNewsCard
                category="stock"
                item={{ ...BASE, tickers: ['AAPL'] }}
            />
        );
        expect(screen.getByText('AAPL').closest('a')).toHaveAttribute(
            'href',
            '/AAPL/news'
        );
    });

    it('큐레이션 밖(noindex 롱테일) 주식 티커 칩은 링크 없는 텍스트다', () => {
        render(
            <MarketNewsCard
                category="stock"
                item={{ ...BASE, tickers: ['ZZZNOTREAL'] }}
            />
        );
        const chip = screen.getByText('ZZZNOTREAL');
        expect(chip.closest('a')).toBeNull();
        expect(chip).toHaveAttribute('data-testid', 'ticker-chip');
    });

    /**
     * 제목 링크의 `::after`가 카드 전체를 덮으므로, 안에 있는 다른 링크는
     * `relative z-10`으로 그 위에 올라와야 눌린다. 빠지면 칩이 덮여 죽는다.
     */
    it('주식 티커 칩 링크는 stretched link 위로 올라온다 (relative z-10)', () => {
        render(
            <MarketNewsCard
                category="stock"
                item={{ ...BASE, tickers: ['AAPL'] }}
            />
        );
        const chip = screen.getByText('AAPL').closest('a');
        expect(chip).toHaveClass('relative', 'z-10');
    });

    it('제목이 원문 새 탭 링크이고 링크 안에 링크가 없다', () => {
        const { container } = render(
            <MarketNewsCard
                category="stock"
                item={{ ...BASE, tickers: ['AAPL'] }}
            />
        );
        const titleLink = screen.getByRole('link', { name: /BTC 상승/ });
        expect(titleLink).toHaveAttribute('href', 'https://example.com/btc');
        expect(titleLink).toHaveAttribute('target', '_blank');
        expect(container.querySelectorAll('a a')).toHaveLength(0);
    });

    it('제목이 비어 있으면 출처 이름이 링크 텍스트가 된다', () => {
        render(
            <MarketNewsCard
                category="general"
                item={{ ...BASE, titleKo: null, titleEn: '' }}
            />
        );
        expect(screen.getByRole('link', { name: /CoinWire/ })).toHaveAttribute(
            'href',
            'https://example.com/btc'
        );
    });

    it('분석 중(pending)인 카드도 제목은 링크다', () => {
        render(
            <MarketNewsCard
                category="general"
                item={{
                    ...BASE,
                    sentiment: null,
                    priceImpact: null,
                    category: null,
                    summaryKo: null,
                }}
            />
        );
        expect(screen.getByRole('link', { name: /BTC 상승/ })).toHaveAttribute(
            'href',
            'https://example.com/btc'
        );
    });

    describe('카테고리 배지', () => {
        it.each([
            ['earnings', '실적'],
            ['m_and_a', '인수합병'],
            ['guidance', '가이던스'],
            ['regulation', '규제'],
            ['macro', '거시경제'],
            ['product', '제품/서비스'],
        ] as const)(
            '%s → "%s"로 한국어 라벨을 보여 주고 raw enum은 노출하지 않는다',
            (value, label) => {
                const { container } = render(
                    <MarketNewsCard
                        category="general"
                        item={{ ...BASE, category: value }}
                    />
                );
                expect(screen.getByText(label)).toBeInTheDocument();
                expect(container.textContent).not.toContain(value);
            }
        );

        it('other는 배지를 그리지 않는다', () => {
            const { container } = render(
                <MarketNewsCard
                    category="general"
                    item={{ ...BASE, category: 'other' }}
                />
            );
            expect(container.textContent).not.toMatch(/other|기타/);
        });

        it('알 수 없는 값도 배지를 그리지 않는다', () => {
            const unknown = JSON.parse('"brand_new"');
            const { container } = render(
                <MarketNewsCard
                    category="general"
                    item={{ ...BASE, category: unknown }}
                />
            );
            expect(container.textContent).not.toContain('brand_new');
        });
    });

    it('티커가 없으면 칩 영역을 렌더하지 않는다', () => {
        render(
            <MarketNewsCard
                category="general"
                item={{ ...BASE, tickers: [] }}
            />
        );
        expect(screen.queryByTestId('ticker-chips')).toBeNull();
    });

    it('pending 상태(sentiment === null)에서 AnalysisSkeleton을 렌더하고 감성 배지 텍스트는 DOM에 없다', () => {
        render(
            <MarketNewsCard
                category="crypto"
                item={{
                    ...BASE,
                    sentiment: null,
                    priceImpact: null,
                    category: null,
                    summaryKo: null,
                }}
            />
        );
        // AnalysisSkeleton renders "AI 분석 중…" text
        expect(
            screen.getByText(
                koMessage('widgets.market-news.MarketNewsCard.d12df8')
            )
        ).toBeInTheDocument();
        // Sentiment badge text (e.g. '긍정') must not be in the DOM
        expect(screen.queryByText(sentimentLabel('bullish', t))).toBeNull();
    });

    it('분석 중 카드는 완성 카드의 요약 섹션·원문 보기 줄 높이를 미리 잡아 둔다(교체 때 CLS 방지)', () => {
        const pendingItem = {
            ...BASE,
            sentiment: null,
            priceImpact: null,
            category: null,
            summaryKo: null,
        };
        const { container, rerender } = render(
            <MarketNewsCard category="crypto" item={pendingItem} />
        );

        const skeletonSection = container.querySelector(
            '[aria-hidden="true"].border-t'
        );
        expect(skeletonSection).not.toBeNull();
        // 본문 줄은 실제 요약(`text-sm leading-relaxed`)과 같은 클래스로 높이를 잡는다(px 복사 없음).
        expect(
            skeletonSection?.querySelectorAll('.text-sm.leading-relaxed')
        ).toHaveLength(3);
        expect(skeletonSection?.querySelectorAll('.text-xs')).toHaveLength(1);
        expect(
            screen.getByTestId('news-card-link-placeholder')
        ).toBeInTheDocument();

        rerender(<MarketNewsCard category="crypto" item={BASE} />);

        expect(screen.queryByTestId('news-card-link-placeholder')).toBeNull();
        expect(
            screen.getByText(
                koMessage('widgets.market-news.MarketNewsCard.adb2bb'),
                {
                    exact: false,
                }
            )
        ).toBeInTheDocument();
    });

    it('priceImpact === "high"일 때 카드 루트에 border-l-ui-warning 클래스가 있다', () => {
        render(
            <MarketNewsCard
                category="crypto"
                item={{ ...BASE, priceImpact: 'high' }}
            />
        );
        // The article element is the card root
        const article = screen.getByRole('article');
        expect(article.className).toContain('border-l-ui-warning');
    });

    it('titleKo === null이면 titleEn을 렌더한다', () => {
        render(
            <MarketNewsCard
                category="general"
                item={{ ...BASE, titleKo: null, titleEn: 'English Headline' }}
            />
        );
        expect(screen.getByText('English Headline')).toBeInTheDocument();
    });

    it('summaryKo가 있으면 해당 텍스트를 렌더한다', () => {
        render(
            <MarketNewsCard
                category="general"
                item={{ ...BASE, summaryKo: 'BTC 요약이에요.' }}
            />
        );
        expect(screen.getByText('BTC 요약이에요.')).toBeInTheDocument();
    });

    /** 회귀 가드 — NewsList와 같은 사고. 제목만 로케일을 타면 안 된다. */
    it('사이드카 번역이 있으면 요약을 그 언어로 렌더한다', () => {
        render(
            <MarketNewsCard
                category="general"
                item={{
                    ...BASE,
                    summaryKo: 'BTC 요약이에요.',
                    bodyKo: 'BTC 본문이에요.',
                    summaryLocalized: 'BTC summary here.',
                    bodyLocalized: 'BTC body here.',
                }}
            />
        );
        expect(screen.getByText('BTC summary here.')).toBeInTheDocument();
        expect(screen.queryByText('BTC 요약이에요.')).not.toBeInTheDocument();
    });

    /** H-3 — 카드가 원문 전문을 재게시하지 않는다. bodyKo가 있어도 렌더하지 않는다. */
    it('bodyKo가 있어도 본문 섹션을 렌더하지 않는다', () => {
        render(
            <MarketNewsCard
                category="general"
                item={{ ...BASE, bodyKo: 'BTC 본문이에요.' }}
            />
        );
        expect(screen.queryByText('BTC 본문이에요.')).not.toBeInTheDocument();
    });

    it('summaryKo와 출처가 함께 렌더된다', () => {
        render(
            <MarketNewsCard
                category="general"
                item={{ ...BASE, summaryKo: 'BTC 요약이에요.' }}
            />
        );
        expect(screen.getByText('BTC 요약이에요.')).toBeInTheDocument();
        expect(screen.getByText('CoinWire')).toBeInTheDocument();
    });

    it('sentiment === "bullish"이면 배지에 "긍정" 레이블과 bullish 클래스가 있다', () => {
        render(
            <MarketNewsCard
                category="crypto"
                item={{ ...BASE, sentiment: 'bullish' }}
            />
        );
        const badge = screen.getByText(sentimentLabel('bullish', t));
        expect(badge).toBeInTheDocument();
        expect(badge.className).toContain(
            SENTIMENT_CLASS['bullish'].split(' ')[0]
        );
    });

    it('주식 카드에 tickers=[AAPL, MSFT]이면 두 개의 ticker-chip이 올바른 href로 렌더된다 (S21)', () => {
        render(
            <MarketNewsCard
                category="stock"
                item={{ ...BASE, tickers: ['AAPL', 'MSFT'] }}
            />
        );
        const chips = screen.getAllByTestId('ticker-chip');
        expect(chips).toHaveLength(2);
        expect(chips[0]).toHaveAttribute('href', '/AAPL/news');
        expect(chips[1]).toHaveAttribute('href', '/MSFT/news');
    });

    describe('중복 값', () => {
        let consoleError: MockInstance<typeof console.error>;
        beforeEach(() => {
            consoleError = vi
                .spyOn(console, 'error')
                .mockImplementation(() => {});
        });
        afterEach(() => {
            consoleError.mockRestore();
        });

        it('같은 티커가 두 번 와도 칩을 모두 그리고 중복 key 경고가 없다', () => {
            render(
                <MarketNewsCard
                    category="stock"
                    item={{ ...BASE, tickers: ['AAPL', 'AAPL'] }}
                />
            );
            expect(screen.getAllByTestId('ticker-chip')).toHaveLength(2);
            const logged = consoleError.mock.calls
                .map(args => String(args[0]))
                .join('\n');
            expect(logged).not.toContain('same key');
        });
    });

    describe('enrichmentStopped', () => {
        const PENDING = {
            ...BASE,
            sentiment: null,
            priceImpact: null,
            category: null,
            summaryKo: null,
        };

        it('보강 전 카드는 기본적으로 스켈레톤을 보인다', () => {
            render(<MarketNewsCard category="general" item={PENDING} />);
            expect(
                screen.getByText(
                    koMessage('widgets.market-news.MarketNewsCard.d12df8')
                )
            ).toBeInTheDocument();
        });

        it('true이면 보강 전 카드도 스켈레톤 없이 그리고 출처를 보인다', () => {
            render(
                <MarketNewsCard
                    category="general"
                    item={PENDING}
                    enrichmentStopped
                />
            );
            expect(
                screen.queryByText(
                    koMessage('widgets.market-news.MarketNewsCard.d12df8')
                )
            ).not.toBeInTheDocument();
            expect(screen.getByText('CoinWire')).toBeInTheDocument();
        });
    });
});
