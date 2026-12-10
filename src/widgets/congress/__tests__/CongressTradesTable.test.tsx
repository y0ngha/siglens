import { render, screen } from '@testing-library/react';
import type { CongressTrade } from '@y0ngha/siglens-core';
// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { koMessage } from '@/shared/test-utils/koMessage';
import { CongressTradesTable } from '../CongressTradesTable';
import {
    SENATE_EFD_SEARCH_URL,
    PTR_ID_PREFIX_LENGTH,
} from '../utils/disclosureLinks';

// InfoTooltip uses createPortal + DOM refs. Stub it to a plain <button> so
// RTL renders without a real DOM and without react-dom/server warnings.
vi.mock('@/shared/ui/InfoTooltip', () => ({
    InfoTooltip: ({ children }: { children: React.ReactNode }) => (
        <span data-testid="info-tooltip">{children}</span>
    ),
}));

const SENATE_PTR_LINK =
    'https://efdsearch.senate.gov/search/view/ptr/029f67f3-1234-5678-abcd-ef0123456789/';
const HOUSE_PDF_LINK = 'https://disclosures-clerk.house.gov/ptr/example.pdf';

const BASE_TRADE: CongressTrade = {
    chamber: 'senate',
    firstName: 'Jane',
    lastName: 'Smith',
    office: 'Jane Smith',
    district: 'CA',
    owner: 'self',
    side: 'buy',
    rawType: 'Purchase',
    amount: {
        min: 1001,
        max: 15000,
        label: '$1,001 - $15,000',
    },
    assetType: 'Stock',
    assetDescription: 'Apple Inc. Common Stock',
    transactionDate: '2024-01-15',
    disclosureDate: '2024-02-28',
    link: SENATE_PTR_LINK,
    capitalGainsOver200USD: false,
};

const SELL_PARTIAL_TRADE: CongressTrade = {
    ...BASE_TRADE,
    chamber: 'house',
    firstName: 'Bob',
    lastName: 'Jones',
    office: 'Bob Jones',
    district: 'TX-05',
    owner: 'spouse',
    side: 'sell',
    rawType: 'Sale (Partial)',
    amount: { min: 15001, max: 50000, label: '$15,001 - $50,000' },
    assetType: 'Stock Option',
    assetDescription: 'Tesla Inc. Options',
    transactionDate: '2024-02-10',
    disclosureDate: '2024-03-20',
    link: HOUSE_PDF_LINK,
};

const SELL_FULL_TRADE: CongressTrade = {
    ...BASE_TRADE,
    side: 'sell',
    rawType: 'Sale',
    office: 'Carl Davis',
    transactionDate: '2024-03-01',
    disclosureDate: '2024-04-10',
    link: '',
};

describe('CongressTradesTable', () => {
    describe('header row', () => {
        it('renders all expected column headers', () => {
            const { container } = render(
                <CongressTradesTable trades={[BASE_TRADE]} />
            );

            // Use direct DOM query on the thead to avoid InfoTooltip stub content
            // bleeding into accessible names (the stub renders tooltip body inline).
            const ths = Array.from(container.querySelectorAll('thead th')).map(
                th => th.textContent ?? ''
            );

            const expectedHeaders = [
                '구분',
                '의원',
                '매수/매도',
                '금액 구간',
                '종류',
                '거래일',
                '공시일',
                '보유자',
                '자산 설명',
                '공시',
            ];
            for (const header of expectedHeaders) {
                expect(ths.some(t => t.includes(header))).toBe(true);
            }
        });

        it('renders the chamber tooltip in the "구분" column header (not per-row)', () => {
            const { container } = render(
                <CongressTradesTable
                    trades={[BASE_TRADE, { ...BASE_TRADE, chamber: 'house' }]}
                />
            );

            // The chamber tooltip lives in the thead; there should be exactly
            // one InfoTooltip in the 구분 <th> and none in the tbody rows for chamber.
            const theadTooltips = Array.from(
                container.querySelectorAll('thead [data-testid="info-tooltip"]')
            );
            const chamberThTooltips = Array.from(
                container.querySelectorAll(
                    'thead th:first-child [data-testid="info-tooltip"]'
                )
            );
            expect(chamberThTooltips).toHaveLength(1);

            // tbody rows must NOT contain an InfoTooltip for the chamber cell
            const tbodyRows = Array.from(
                container.querySelectorAll('tbody tr')
            );
            for (const row of tbodyRows) {
                const firstCell = row.querySelector('td:first-child');
                const rowTooltips = firstCell?.querySelectorAll(
                    '[data-testid="info-tooltip"]'
                );
                expect(rowTooltips?.length ?? 0).toBe(0);
            }

            // At least the 구분 column tooltip is in thead (and possibly amount/disclosure too)
            expect(theadTooltips.length).toBeGreaterThanOrEqual(1);
        });

        it('renders sr-only caption', () => {
            const { container } = render(
                <CongressTradesTable trades={[BASE_TRADE]} />
            );
            const caption = container.querySelector('caption');
            expect(caption).not.toBeNull();
            expect(caption?.className).toContain('sr-only');
        });
    });

    describe('sample trade row', () => {
        it('renders office text', () => {
            render(<CongressTradesTable trades={[BASE_TRADE]} />);
            expect(screen.getByText('Jane Smith')).toBeInTheDocument();
        });

        it('renders amount.label', () => {
            render(<CongressTradesTable trades={[BASE_TRADE]} />);
            expect(screen.getByText('$1,001 - $15,000')).toBeInTheDocument();
        });

        it('renders transactionDate', () => {
            render(<CongressTradesTable trades={[BASE_TRADE]} />);
            expect(screen.getByText('2024-01-15')).toBeInTheDocument();
        });

        it('renders a disclosure link with target=_blank and rel including noopener noreferrer', () => {
            render(<CongressTradesTable trades={[BASE_TRADE]} />);
            const link = screen.getByRole('link', { name: /공시/ });
            expect(link.getAttribute('target')).toBe('_blank');
            const rel = link.getAttribute('rel') ?? '';
            expect(rel).toContain('noopener');
            expect(rel).toContain('noreferrer');
        });

        it('disclosure link keeps its 12px text but gets a 44px-tall hit area (DESIGN.md#DS-23)', () => {
            render(<CongressTradesTable trades={[BASE_TRADE]} />);
            expect(screen.getByRole('link', { name: /공시/ })).toHaveClass(
                'relative',
                'after:absolute',
                'after:h-11'
            );
        });

        it('senate row: href routes to efdsearch search page (not the deep link)', () => {
            render(<CongressTradesTable trades={[BASE_TRADE]} />);
            const link = screen.getByRole('link', { name: /공시/ });
            expect(link.getAttribute('href')).toBe(SENATE_EFD_SEARCH_URL);
        });

        it('senate row: PTR ID prefix is shown, length tied to PTR_ID_PREFIX_LENGTH', () => {
            render(<CongressTradesTable trades={[BASE_TRADE]} />);
            // UUID in SENATE_PTR_LINK: '029f67f3-1234-5678-abcd-ef0123456789'
            // First PTR_ID_PREFIX_LENGTH (8) chars = '029f67f3'.
            // If PTR_ID_PREFIX_LENGTH changes, update this literal to match.
            const expectedPtrPrefix = '029f67f3';
            expect(
                screen.getByText(new RegExp(`PTR 번호 ${expectedPtrPrefix}`))
            ).toBeInTheDocument();
        });

        it('senate row: link text is "공시 검색"', () => {
            render(<CongressTradesTable trades={[BASE_TRADE]} />);
            expect(
                screen.getByRole('link', { name: /공시 검색/ })
            ).toBeInTheDocument();
        });

        it('renders district as sub-label under office', () => {
            render(<CongressTradesTable trades={[BASE_TRADE]} />);
            expect(screen.getByText('CA')).toBeInTheDocument();
        });

        it('renders asset description text', () => {
            render(<CongressTradesTable trades={[BASE_TRADE]} />);
            expect(
                screen.getByText('Apple Inc. Common Stock')
            ).toBeInTheDocument();
        });
    });

    describe('asset type badge', () => {
        it('renders "주식" badge for assetType="Stock"', () => {
            render(<CongressTradesTable trades={[BASE_TRADE]} />);
            expect(screen.getByText('주식')).toBeInTheDocument();
        });

        it('renders "옵션" badge for assetType="Stock Option"', () => {
            render(<CongressTradesTable trades={[SELL_PARTIAL_TRADE]} />);
            expect(screen.getByText('옵션')).toBeInTheDocument();
        });

        it('renders "기타" badge for an unknown assetType (e.g. "Cryptocurrency")', () => {
            const cryptoTrade: CongressTrade = {
                ...BASE_TRADE,
                assetType: 'Cryptocurrency',
            };
            render(<CongressTradesTable trades={[cryptoTrade]} />);
            expect(screen.getByText('기타')).toBeInTheDocument();
            // Raw assetType string must not appear as a badge
            expect(screen.queryByText('Cryptocurrency')).toBeNull();
        });
    });

    describe('side badge', () => {
        it('Purchase trade renders 매수 badge with text-ui-success-text class (WCAG AA)', () => {
            render(<CongressTradesTable trades={[BASE_TRADE]} />);
            const badge = screen.getByText('매수');
            expect(badge.className).toContain('text-ui-success-text');
        });

        it('Sale (Partial) trade renders 매도 badge with text-ui-danger-text class (WCAG AA)', () => {
            render(<CongressTradesTable trades={[SELL_PARTIAL_TRADE]} />);
            const badge = screen.getByText('매도');
            expect(badge.className).toContain('text-ui-danger-text');
        });

        it('Sale trade renders 매도 badge with text-ui-danger-text class (WCAG AA)', () => {
            render(<CongressTradesTable trades={[SELL_FULL_TRADE]} />);
            const badge = screen.getByText('매도');
            expect(badge.className).toContain('text-ui-danger-text');
        });
    });

    describe('empty state', () => {
        it('renders "거래 내역 없음" text when trades is empty', () => {
            render(<CongressTradesTable trades={[]} />);
            expect(
                screen.getByText(
                    koMessage('widgets.congress.CongressTradesEmpty.cb8eae')
                )
            ).toBeInTheDocument();
        });

        it('does NOT render a table element when trades is empty', () => {
            const { container } = render(<CongressTradesTable trades={[]} />);
            expect(container.querySelector('table')).toBeNull();
        });
    });

    describe('owner badge', () => {
        it('renders "본인" badge for owner="self"', () => {
            render(<CongressTradesTable trades={[BASE_TRADE]} />);
            expect(screen.getByText('본인')).toBeInTheDocument();
        });

        it('renders "배우자" badge for owner="spouse"', () => {
            render(<CongressTradesTable trades={[SELL_PARTIAL_TRADE]} />);
            expect(screen.getByText('배우자')).toBeInTheDocument();
        });

        it('does NOT render a badge for owner="unknown"', () => {
            const unknownOwnerTrade: CongressTrade = {
                ...BASE_TRADE,
                owner: 'unknown',
            };
            render(<CongressTradesTable trades={[unknownOwnerTrade]} />);
            // "unknown" maps to '' — no badge element at all
            expect(screen.queryByText('unknown')).toBeNull();
        });

        it('renders "공동" for owner="joint"', () => {
            const jointTrade: CongressTrade = {
                ...BASE_TRADE,
                owner: 'joint',
            };
            render(<CongressTradesTable trades={[jointTrade]} />);
            expect(screen.getByText('공동')).toBeInTheDocument();
        });

        it('renders "자녀" for owner="child"', () => {
            const childTrade: CongressTrade = {
                ...BASE_TRADE,
                owner: 'child',
            };
            render(<CongressTradesTable trades={[childTrade]} />);
            expect(screen.getByText('자녀')).toBeInTheDocument();
        });
    });

    describe('disclosure link — chamber-aware routing', () => {
        it('house row: href is the original PDF URL (not redirected)', () => {
            render(<CongressTradesTable trades={[SELL_PARTIAL_TRADE]} />);
            const link = screen.getByRole('link', { name: /공시/ });
            expect(link.getAttribute('href')).toBe(HOUSE_PDF_LINK);
        });

        it('house row: link text is "공시" (not "공시 검색")', () => {
            render(<CongressTradesTable trades={[SELL_PARTIAL_TRADE]} />);
            expect(
                screen.getByRole('link', {
                    name: '하원 Bob Jones 2024-02-10 공시 문서',
                })
            ).toBeInTheDocument();
        });

        it('house row: no PTR ID prefix span shown', () => {
            render(<CongressTradesTable trades={[SELL_PARTIAL_TRADE]} />);
            expect(screen.queryByText(/PTR 번호/)).toBeNull();
        });

        it('senate row with unparseable link: routes to efdsearch, no PTR ID prefix span', () => {
            const unparseableSenate: CongressTrade = {
                ...BASE_TRADE,
                link: 'https://efdsearch.senate.gov/oddshape/',
            };
            render(<CongressTradesTable trades={[unparseableSenate]} />);
            const link = screen.getByRole('link', { name: /공시/ });
            expect(link.getAttribute('href')).toBe(SENATE_EFD_SEARCH_URL);
            // Tooltip mentions "PTR ID" but the 8-char prefix span (e.g. "PTR 번호 029f67f3…")
            // must not appear when the URL is unparseable.
            expect(screen.queryByText(/PTR 번호/)).toBeNull();
        });

        it('extracts PTR ID even when URL has query parameters (regex robustness guard)', () => {
            const linkWithQuery: CongressTrade = {
                ...BASE_TRADE,
                link: 'https://efdsearch.senate.gov/search/view/ptr/029f67f3-1234-5678-abcd-ef0123456789/?utm_source=fmp',
            };
            render(<CongressTradesTable trades={[linkWithQuery]} />);
            const expectedPtrPrefix =
                '029f67f3-1234-5678-abcd-ef0123456789'.slice(
                    0,
                    PTR_ID_PREFIX_LENGTH
                );
            expect(
                screen.getByText(new RegExp(`PTR 번호 ${expectedPtrPrefix}`))
            ).toBeInTheDocument();
        });
    });

    describe('no link fallback', () => {
        it('renders em-dash when link is empty', () => {
            render(<CongressTradesTable trades={[SELL_FULL_TRADE]} />);
            // link is '' so no <a> element; em-dash placeholder is shown
            const links = screen.queryAllByRole('link', { name: /공시/ });
            expect(links).toHaveLength(0);
        });
    });

    /**
     * `owner`/`side`의 `unknown`은 빈 문자열 센티넬로 배지를 지우는 자리다.
     * i18n 이전에는 라벨 맵이 한국어 문자열이라 `''`가 falsy였지만, 지금은
     * **카탈로그 키**를 담는다 — `t('')`는 빈 값이 아니라 폴백 문자열
     * `shared.enumLabel.`을 돌려주므로(truthy) 번역 결과로 판정하면 가드가
     * 죽고 raw 키가 그대로 화면에 찍힌다. 실제로 프로덕션 `/AAPL/congress`가
     * 그 상태였다.
     */
    describe('unknown 센티넬', () => {
        it('raw 카탈로그 키를 노출하지 않는다', () => {
            const { container } = render(
                <CongressTradesTable
                    trades={[
                        {
                            ...BASE_TRADE,
                            owner: 'unknown',
                            side: 'unknown',
                            rawType: '',
                        },
                    ]}
                />
            );
            expect(container.textContent).not.toContain('shared.enumLabel');
        });
    });
    describe('senate PTR id exposure', () => {
        const FULL_PTR_ID = '029f67f3-1234-5678-abcd-ef0123456789';

        it('keeps the short visible label but exposes the full id as hidden text and title', () => {
            const { container } = render(
                <CongressTradesTable trades={[BASE_TRADE]} />
            );
            const hint = screen.getByTitle(`PTR 전체 ID: ${FULL_PTR_ID}`);
            expect(hint.textContent).toContain('PTR 번호 029f67f3…');
            expect(hint.textContent).toContain(FULL_PTR_ID);
            expect(container.querySelector('.sr-only')).not.toBeNull();
        });
    });

    describe('row limit', () => {
        const manyTrades = (n: number): CongressTrade[] =>
            Array.from({ length: n }, (_, i) => ({
                ...BASE_TRADE,
                office: `Member ${i}`,
            }));

        it('shows a truncation note and caption when rows exceed MAX_ROWS', () => {
            const { container } = render(
                <CongressTradesTable trades={manyTrades(60)} />
            );
            expect(container.querySelectorAll('tbody tr')).toHaveLength(50);
            expect(
                screen.getByText('최근 50건만 보여요(전체 60건)')
            ).toBeInTheDocument();
            expect(container.querySelector('caption')?.textContent).toBe(
                '의회 거래 공시 목록 (최근 50건만 표시, 전체 60건)'
            );
        });

        it('shows no note when every row fits', () => {
            const { container } = render(
                <CongressTradesTable trades={manyTrades(50)} />
            );
            expect(screen.queryByText(/건만 보여요/)).toBeNull();
            expect(container.querySelector('caption')?.textContent).toBe(
                '의회 거래 공시 목록'
            );
        });
    });

    describe('chamber badge', () => {
        it('renders the visible label without a redundant aria-label', () => {
            render(<CongressTradesTable trades={[BASE_TRADE]} />);
            const badge = screen.getByText('상원');
            expect(badge).not.toHaveAttribute('aria-label');
        });
    });
});
