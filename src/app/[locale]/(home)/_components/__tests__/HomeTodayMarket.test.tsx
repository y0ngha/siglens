import { screen, within } from '@testing-library/react';
import { marketArticleListItem } from '@/__tests__/fixtures/marketArticleFixtures';
import { issueRecord } from '@/__tests__/fixtures/marketIssueFixtures';
import { toActiveSummary } from '@/entities/market-issue/lib/issueSummaries';
import {
    SIGNAL_HUBS,
    signalHubPath,
} from '@/entities/signal-history/lib/signalHubs';
import type { Locale } from '@/shared/i18n/locales';
import { formatKoreanDateTime } from '@/shared/lib/formatKoreanDateTime';
import { formatSignedPercent } from '@/shared/lib/priceFormat';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import en from '../../../../../../messages/en.json';
import ko from '../../../../../../messages/ko.json';
import type { HomeTodayMarketData } from '../../_lib/loadHomeTodayMarket';
import { toTodayMarketView } from '../../_lib/todayMarketView';
import { HomeTodayMarket } from '../HomeTodayMarket';

const c = ko.app.home.todayMarket;
const US_SCANNED_AT = '2026-11-14T21:00:00.000Z';

const FULL: HomeTodayMarketData = {
    activeIssues: [],
    fearGreed: {
        us: { date: '2026-11-13', score: 45.6, label: 'NEUTRAL' },
        kr: { date: '2026-11-14', score: 20, label: 'EXTREME_FEAR' },
        crypto: { date: '2026-11-15', score: 70, label: 'GREED' },
    },
    signals: {
        us: {
            computedAt: US_SCANNED_AT,
            rows: [
                {
                    symbol: 'NVDA',
                    koreanName: '엔비디아',
                    changePercent: 2.5,
                    signalType: 'golden_cross',
                    expected: false,
                },
            ],
        },
        kr: {
            computedAt: null,
            rows: [
                {
                    symbol: '005930.KS',
                    koreanName: '삼성전자',
                    changePercent: -1.2,
                    signalType: 'rsi_bullish_divergence',
                    expected: true,
                },
            ],
        },
    },
};

function renderSection(
    data: HomeTodayMarketData = FULL,
    locale: Locale = 'ko'
) {
    const view = toTodayMarketView(data);
    if (view === null) return null;
    return renderWithIntl(<HomeTodayMarket locale={locale} view={view} />, {
        locale,
    });
}

describe('HomeTodayMarket', () => {
    it('시장별 공포탐욕 점수를 반올림해 보이고 각 허브로 링크한다', () => {
        renderSection();

        const us = screen.getByRole('link', { name: new RegExp(c.marketUs) });
        expect(us).toHaveAttribute('href', '/fear-greed');
        expect(within(us).getByText('46')).toBeInTheDocument();
        expect(
            screen.getByRole('link', { name: new RegExp(c.marketKr) })
        ).toHaveAttribute('href', '/fear-greed/kr');
        expect(
            screen.getByRole('link', { name: new RegExp(c.marketCrypto) })
        ).toHaveAttribute('href', '/fear-greed/crypto');
    });

    it('신호 종목은 종목 페이지로, 전체 보기는 시장 신호 허브로 간다', () => {
        renderSection();

        // 행 전체가 링크라 접근 이름에 신호 이름·등락률이 이어진다(이름이 맨 앞).
        const nvdaRow = screen.getByRole('link', { name: /^엔비디아/ });
        expect(nvdaRow).toHaveAttribute('href', '/NVDA');
        expect(nvdaRow).toHaveClass('min-h-11');
        expect(
            within(nvdaRow).getByText(formatSignedPercent(2.5))
        ).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /^삼성전자/ })).toHaveAttribute(
            'href',
            '/005930.KS'
        );
        expect(
            screen.getByRole('link', {
                name: c.viewAll.replace('{market}', c.signalsKr),
            })
        ).toHaveAttribute('href', '/market/kr#market-signals');
        expect(screen.getByText(formatSignedPercent(2.5))).toBeInTheDocument();
    });

    it('예상 단계 신호에만 "예상" 표시를 붙인다', () => {
        renderSection();

        const krRow = screen
            .getByRole('link', { name: /^삼성전자/ })
            .closest('li');
        const usRow = screen
            .getByRole('link', { name: /^엔비디아/ })
            .closest('li');
        expect(within(krRow!).getByText(c.expectedTag)).toBeInTheDocument();
        expect(within(usRow!).queryByText(c.expectedTag)).toBeNull();
    });

    it('스캔 시각이 있으면 기준 시각을 밝히고, 없으면 그 줄을 뺀다', () => {
        renderSection();

        expect(
            screen.getByText(
                c.signalsBasis.replace(
                    '{time}',
                    formatKoreanDateTime(US_SCANNED_AT, 'ko')
                )
            )
        ).toBeInTheDocument();
        // 한국 묶음은 computedAt이 null이라 기준 줄이 하나뿐이다.
        expect(
            screen.getAllByText(
                new RegExp(c.signalsBasis.replace('{time}', '.+'))
            )
        ).toHaveLength(1);
    });

    it('기준일은 세션 날짜 그대로 찍힌다(UTC 자정으로 읽어도 KST로 하루 밀리지 않는다)', () => {
        renderSection();

        const us = screen.getByRole('link', { name: new RegExp(c.marketUs) });
        expect(
            within(us).getByText(c.asOf.replace('{date}', '11월 13일'))
        ).toBeInTheDocument();
    });

    it('점수 막대는 링크 이름에 섞이지 않게 보조기술에서 숨긴다', () => {
        renderSection();

        const us = screen.getByRole('link', { name: new RegExp(c.marketUs) });
        expect(within(us).queryByRole('progressbar')).toBeNull();
    });

    it('점수가 없는(웜업) 시장 칸은 그리지 않는다', () => {
        renderSection({
            ...FULL,
            fearGreed: {
                ...FULL.fearGreed,
                crypto: { date: '2026-11-15', score: null, label: null },
            },
        });

        expect(
            screen.queryByRole('link', { name: new RegExp(c.marketCrypto) })
        ).toBeNull();
        expect(
            screen.getByRole('link', { name: new RegExp(c.marketUs) })
        ).toBeInTheDocument();
    });

    it('신호가 없는 시장은 목록을 그리지 않는다', () => {
        renderSection({
            ...FULL,
            signals: {
                us: FULL.signals.us,
                kr: { rows: [], computedAt: US_SCANNED_AT },
            },
        });

        expect(screen.queryByRole('heading', { name: c.signalsKr })).toBeNull();
        expect(
            screen.getByRole('heading', { name: c.signalsUs })
        ).toBeInTheDocument();
    });

    it('공포탐욕도 신호도 없으면 섹션 자체를 내지 않는다', () => {
        expect(
            renderSection({
                activeIssues: [],
                fearGreed: { us: null, kr: null, crypto: null },
                signals: {
                    us: { rows: [], computedAt: null },
                    kr: { rows: [], computedAt: null },
                },
            })
        ).toBeNull();
    });

    it('ko가 아닌 로케일은 한글 이름 대신 티커(거래소 접미사 제거)를 쓴다', () => {
        renderSection(FULL, 'en');

        expect(
            screen.getByRole('heading', {
                name: en.app.home.todayMarket.heading,
            })
        ).toBeInTheDocument();
        expect(
            screen.getByRole('link', { name: /^NVDA(?!\.)/ })
        ).toHaveAttribute('href', '/en/NVDA');
        expect(
            screen.getByRole('link', { name: /^005930(?!\.)/ })
        ).toBeInTheDocument();
        expect(screen.queryByText('삼성전자')).toBeNull();
    });

    describe('신호 허브 링크', () => {
        it('허브마다 링크 하나가 카드 안에 있고 경로는 signalHubPath다', () => {
            renderSection();

            const nav = screen.getByRole('navigation', {
                name: ko.app.market.signalHub.marketLinksHeading,
            });
            const links = within(nav).getAllByRole('link');
            expect(links).toHaveLength(SIGNAL_HUBS.length);
            expect(links.map(link => link.getAttribute('href'))).toEqual(
                SIGNAL_HUBS.map(hub => signalHubPath(hub.slug))
            );
            expect(
                screen.getByRole('region', { name: c.heading }).contains(nav)
            ).toBe(true);
        });

        it('카드 안이라 제목은 h3다(h2는 카드 제목 하나뿐)', () => {
            renderSection();

            expect(
                screen.getByRole('heading', {
                    level: 3,
                    name: ko.app.market.signalHub.marketLinksHeading,
                })
            ).toBeInTheDocument();
            expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(
                1
            );
        });

        it('신호 종목이 없어도 허브 링크는 남는다', () => {
            renderSection({
                ...FULL,
                signals: {
                    us: { rows: [], computedAt: null },
                    kr: { rows: [], computedAt: null },
                },
            });

            expect(screen.getAllByRole('link', { name: /종목$/ })).toHaveLength(
                SIGNAL_HUBS.length
            );
        });
    });

    describe('모바일 압축', () => {
        const FOUR_ROWS = Array.from({ length: 4 }, (_, i) => ({
            symbol: `SYM${i}`,
            koreanName: null,
            changePercent: i,
            signalType: 'golden_cross' as const,
            expected: false,
        }));

        it('시장별 4번째 신호 행만 max-sm:hidden이고 링크는 DOM에 남는다', () => {
            renderSection({
                ...FULL,
                signals: {
                    us: { rows: FOUR_ROWS, computedAt: null },
                    kr: {
                        rows: FOUR_ROWS.slice(0, 2).map(row => ({
                            ...row,
                            symbol: `KR${row.symbol}`,
                        })),
                        computedAt: null,
                    },
                },
            });

            const rows = FOUR_ROWS.map(row =>
                screen
                    .getByRole('link', {
                        name: new RegExp(`^${row.symbol}(?!\\d)`),
                    })
                    .closest('li')
            );
            expect(
                rows.map(li => li?.className.includes('max-sm:hidden'))
            ).toEqual([false, false, false, true]);
        });

        it('세 시장의 점수가 모든 폭에서 한 줄에 같은 폭으로 나란하다', () => {
            renderSection();

            const us = screen.getByRole('link', {
                name: new RegExp(c.marketUs),
            });
            const list = us.closest('ul');
            expect(list).toHaveClass('grid-flow-col', 'auto-cols-fr');
            expect(list?.children).toHaveLength(3);
        });
    });
    describe('첫 줄(시황 글 제목)', () => {
        const lead = marketArticleListItem({
            market: 'us',
            kind: 'close',
            sessionDate: '2026-12-09',
            slug: '2026-12-09',
            title: '12월 9일 미국 증시 마감: S&P 500 보합',
        });

        it('글이 있으면 제목이 글로 가는 첫 줄이고 구역 소개는 빠진다', () => {
            const view = toTodayMarketView(FULL);
            if (view === null) throw new Error('fixture');
            renderWithIntl(
                <HomeTodayMarket
                    locale="ko"
                    view={view}
                    leadReports={[lead]}
                />,
                { locale: 'ko' }
            );

            const link = screen.getByRole('link', { name: lead.title });
            expect(link).toHaveAttribute('href', '/market/daily/us/2026-12-09');
            expect(link).toHaveClass('min-h-11');
            expect(screen.getByText(lead.title)).toHaveAttribute('lang', 'ko');
            expect(screen.queryByText(c.intro)).toBeNull();
        });

        it('글이 없으면 구역 소개를 보인다', () => {
            renderSection();

            expect(screen.getByText(c.intro)).toBeInTheDocument();
        });
    });

    describe('주요 이슈 띠', () => {
        const issues = [
            toActiveSummary(issueRecord()),
            toActiveSummary(
                issueRecord({
                    slug: 'fomc-20261210',
                    titleKo: '연준 금리 동결',
                    summaryKo: '연준이 금리를 동결했어요.',
                })
            ),
        ].flatMap(summary => (summary === null ? [] : [summary]));

        it('이슈가 있으면 "오늘의 시장" 카드 안에 h3 구역으로 이슈 페이지에 잇는다', () => {
            const view = toTodayMarketView(FULL);
            if (view === null) throw new Error('fixture');

            renderWithIntl(
                <HomeTodayMarket
                    locale="ko"
                    view={view}
                    activeIssues={issues}
                />
            );

            expect(
                screen.getByRole('heading', {
                    level: 3,
                    name: ko.widgets['market-issues'].strip.heading,
                })
            ).toBeInTheDocument();
            expect(
                screen
                    .getAllByRole('link')
                    .map(link => link.getAttribute('href'))
            ).toEqual(
                expect.arrayContaining([
                    '/market/issues/us-ppi-2026-11-20261210',
                    '/market/issues/fomc-20261210',
                ])
            );
        });

        it('이슈가 없으면(생략·빈 배열) 구역도 빈 자리도 만들지 않는다', () => {
            const view = toTodayMarketView(FULL);
            if (view === null) throw new Error('fixture');

            const { container, rerender } = renderWithIntl(
                <HomeTodayMarket locale="ko" view={view} />
            );
            const without = container.innerHTML;
            rerender(
                <HomeTodayMarket locale="ko" view={view} activeIssues={[]} />
            );

            expect(container.innerHTML).toBe(without);
            expect(
                screen.queryByRole('heading', {
                    name: ko.widgets['market-issues'].strip.heading,
                })
            ).not.toBeInTheDocument();
            expect(container.innerHTML).not.toContain('/market/issues/');
        });
    });
});
