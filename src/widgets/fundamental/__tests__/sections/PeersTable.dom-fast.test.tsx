import { render, screen } from '@testing-library/react';
import type { FundamentalPeerInput } from '@y0ngha/siglens-core';
import { koMessage } from '@/shared/test-utils/koMessage';
import { PeersTable } from '@/widgets/fundamental/sections/PeersTable';

const SAMPLE_PEERS: FundamentalPeerInput[] = [
    {
        symbol: 'MSFT',
        companyName: 'Microsoft Corp.',
        marketCap: 3_000_000_000_000,
    },
    {
        symbol: 'GOOGL',
        companyName: 'Alphabet Inc.',
        marketCap: 2_000_000_000_000,
    },
];

describe('PeersTable', () => {
    it('renders peer rows when peers provided', () => {
        render(<PeersTable peers={SAMPLE_PEERS} isFund={false} />);
        expect(
            screen.getByRole('heading', {
                name: koMessage('widgets.fundamental.PeersTable.0f2e1e'),
            })
        ).toBeInTheDocument();
        expect(screen.getByText('MSFT')).toBeInTheDocument();
        expect(screen.getByText('Microsoft Corp.')).toBeInTheDocument();
    });

    it('renders empty state heading when peers is empty array', () => {
        render(<PeersTable peers={[]} isFund={false} />);
        expect(
            screen.getByRole('heading', {
                name: koMessage('widgets.fundamental.PeersTable.0f2e1e'),
            })
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                koMessage('widgets.financials.section.emptySection')
            )
        ).toBeInTheDocument();
    });

    it('큐레이션 peer는 색인되는 차트 /{peer}로 링크한다 (항상-noindex 펀더멘털 탭이 아니라)', () => {
        render(<PeersTable peers={SAMPLE_PEERS} isFund={false} />);
        expect(screen.getByText('MSFT').closest('a')).toHaveAttribute(
            'href',
            '/MSFT'
        );
        expect(screen.getByText('GOOGL').closest('a')).toHaveAttribute(
            'href',
            '/GOOGL'
        );
    });

    it('큐레이션 밖 peer는 링크 없는 텍스트다 (noindex 롱테일로 크롤 예산을 쓰지 않는다)', () => {
        render(
            <PeersTable
                peers={[
                    {
                        symbol: 'ZZZNOTREAL',
                        companyName: 'Unlisted Co.',
                        marketCap: 1_000_000,
                    },
                ]}
                isFund={false}
            />
        );
        const cell = screen.getByText('ZZZNOTREAL');
        expect(cell.closest('a')).toBeNull();
        expect(screen.queryAllByRole('link')).toHaveLength(0);
    });

    describe('비슷한 펀드', () => {
        const FUNDS = [
            {
                symbol: 'VOO',
                companyName: 'Vanguard S&P 500 ETF',
                marketCap: 0,
            },
            { symbol: 'IVV', companyName: 'iShares Core', marketCap: 1e12 },
        ];

        it('펀드용 제목과 이름 열을 쓰고 0인 시가총액을 보이지 않는다', () => {
            render(<PeersTable peers={FUNDS} isFund />);
            expect(
                screen.getByRole('heading', {
                    name: koMessage('widgets.fundamental.fund.peers.heading'),
                })
            ).toBeInTheDocument();
            expect(
                screen.getByRole('columnheader', {
                    name: koMessage('widgets.fundamental.fund.peers.name'),
                })
            ).toBeInTheDocument();
            const caps = screen
                .getAllByRole('row')
                .slice(1)
                .map(row => row.lastElementChild?.textContent);
            expect(caps[0]).toBe('-');
            expect(caps[1]).toMatch(/1조/);
        });

        it('회사 표는 이름 열과 0 표기를 그대로 둔다', () => {
            render(<PeersTable peers={FUNDS} isFund={false} />);
            expect(
                screen.getByRole('columnheader', {
                    name: koMessage('widgets.fundamental.PeersTable.5e86bf'),
                })
            ).toBeInTheDocument();
            expect(
                screen.getAllByRole('row')[1]?.lastElementChild?.textContent
            ).not.toBe('-');
        });
    });
});
