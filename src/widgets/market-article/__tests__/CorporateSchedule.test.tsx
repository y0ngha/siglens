import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { CorporateSchedule } from '../ui/CorporateSchedule';

const LABELS = {
    earningsHeading: '실적 발표',
    earningsCaption: '다음 거래일 실적 발표 종목',
    company: '종목',
    timing: '시점',
    epsEstimate: '예상 EPS',
    timingBmo: '장 시작 전',
    timingAmc: '장 마감 후',
    timingUnknown: '시간 미정',
    exDividendsHeading: '배당락',
    exDividendsCaption: '다음 거래일 배당락 종목',
    dividendAmount: '주당 배당금',
};

describe('CorporateSchedule', () => {
    it('적자 예상은 기호 앞에 마이너스를 둔다(`-$0.03`)', () => {
        renderWithIntl(
            <CorporateSchedule
                labels={LABELS}
                earnings={[
                    {
                        symbol: 'PL',
                        nameKo: '플래닛 랩스',
                        timing: null,
                        epsEstimated: -0.03,
                    },
                ]}
                exDividends={[]}
            />
        );

        expect(screen.getByText('-$0.03')).toBeInTheDocument();
        expect(screen.queryByText('$-0.03')).not.toBeInTheDocument();
    });

    it('실적 발표 시점 세 가지(장 시작 전, 장 마감 후, 미정)를 각각 말한다', () => {
        renderWithIntl(
            <CorporateSchedule
                labels={LABELS}
                earnings={[
                    {
                        symbol: 'COST',
                        nameKo: '코스트코',
                        timing: 'amc',
                        epsEstimated: 4.95,
                    },
                    {
                        symbol: 'WMT',
                        nameKo: '월마트',
                        timing: 'bmo',
                        epsEstimated: null,
                    },
                    {
                        symbol: 'ORCL',
                        nameKo: '오라클',
                        timing: null,
                        epsEstimated: 1.5,
                    },
                ]}
                exDividends={[]}
            />
        );

        expect(
            within(screen.getByRole('row', { name: /코스트코/ })).getByText(
                '장 마감 후'
            )
        ).toBeInTheDocument();
        expect(
            within(screen.getByRole('row', { name: /월마트/ })).getByText(
                '장 시작 전'
            )
        ).toBeInTheDocument();
        expect(
            within(screen.getByRole('row', { name: /오라클/ })).getByText(
                '시간 미정'
            )
        ).toBeInTheDocument();
        // 컨센서스가 없으면 0이 아니라 -다.
        expect(
            within(screen.getByRole('row', { name: /월마트/ })).getByText('-')
        ).toBeInTheDocument();
        expect(screen.getByText('$4.95')).toBeInTheDocument();
    });

    it('종목 이름은 종목 페이지로 잇는다(배당락 표도 같다)', () => {
        renderWithIntl(
            <CorporateSchedule
                labels={LABELS}
                earnings={[
                    {
                        symbol: 'COST',
                        nameKo: '코스트코',
                        timing: 'amc',
                        epsEstimated: 4.95,
                    },
                ]}
                exDividends={[
                    { symbol: 'OXY', nameKo: '옥시덴탈', amount: 0.24 },
                ]}
            />
        );

        expect(
            screen.getByRole('link', { name: '코스트코 (COST)' })
        ).toHaveAttribute('href', '/COST');
        expect(
            screen.getByRole('link', { name: '옥시덴탈 (OXY)' })
        ).toHaveAttribute('href', '/OXY');
        expect(screen.getByText('$0.24')).toBeInTheDocument();
    });

    it('한 목록이 비면 그 표를 그리지 않는다(빈 머리글만 남기지 않는다)', () => {
        renderWithIntl(
            <CorporateSchedule
                labels={LABELS}
                earnings={[]}
                exDividends={[
                    { symbol: 'OXY', nameKo: '옥시덴탈', amount: 0.24 },
                ]}
            />
        );

        expect(screen.queryByText('실적 발표')).not.toBeInTheDocument();
        expect(screen.getByText('배당락')).toBeInTheDocument();
        expect(screen.getAllByRole('table')).toHaveLength(1);
    });
});
