import { screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import type { KrInvestorFlowRow } from '@/entities/market-article/model';
import { signColorClass } from '@/shared/lib/priceFormat';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { resolveAsyncServerTree } from '@/shared/test-utils/resolveAsyncServerTree';
import ko from '../../../../messages/ko.json';
import { InvestorFlowsTable } from '../ui/InvestorFlowsTable';

const t = ko.views['market-daily'];

async function renderTable(rows: readonly KrInvestorFlowRow[]) {
    const tree = await InvestorFlowsTable({ rows });
    return renderWithIntl(
        (await resolveAsyncServerTree(tree)) as ReactElement,
        { locale: 'ko' }
    );
}

/** 시장 이름(rowheader)으로 행을 찾는다. 행 순서에 기대지 않는다. */
const rowOf = (marketName: string) =>
    screen.getByRole('row', { name: new RegExp(marketName) });

const row = (
    market: KrInvestorFlowRow['market'],
    foreignNet: number,
    institutionNet: number,
    individualNet: number
): KrInvestorFlowRow => ({
    market,
    sessionDate: '2026-12-11',
    foreignNet,
    institutionNet,
    individualNet,
});

describe('InvestorFlowsTable', () => {
    it('열 머리글과 시장 이름을 한국어 카탈로그 문구로 보인다', async () => {
        await renderTable([row('kospi', 1, 2, 3), row('kosdaq', 4, 5, 6)]);

        expect(
            screen
                .getAllByRole('columnheader')
                .map(header => header.textContent)
        ).toEqual([
            t.colMarket,
            t.colForeign,
            t.colInstitution,
            t.colIndividual,
        ]);
        expect(
            screen.getAllByRole('rowheader').map(header => header.textContent)
        ).toEqual([t.marketKospi, t.marketKosdaq]);
    });

    it('순매수는 조·억 단위와 부호를 붙여 외국인, 기관, 개인 순으로 보인다', async () => {
        await renderTable([row('kospi', -17_931, 16_843, 4_418)]);

        const cells = within(rowOf(t.marketKospi)).getAllByRole('cell');

        expect(cells.map(cell => cell.textContent)).toEqual([
            '-1조 7,931억 원',
            '+1조 6,843억 원',
            '+4,418억 원',
        ]);
    });

    it('순매수는 오르면 상승색, 내리면 하락색이다', async () => {
        await renderTable([row('kospi', 5, -5, 7)]);

        const cells = within(rowOf(t.marketKospi)).getAllByRole('cell');

        expect(
            cells.map(cell => [
                cell.classList.contains(signColorClass(5)),
                cell.classList.contains(signColorClass(-5)),
            ])
        ).toEqual([
            [true, false],
            [false, true],
            [true, false],
        ]);
    });

    it('0은 부호 없이 0원이고 상승·하락 색이 아닌 기본 글자색이다', async () => {
        await renderTable([row('kosdaq', 0, 0, 0)]);

        const cells = within(rowOf(t.marketKosdaq)).getAllByRole('cell');

        expect(
            cells.map(cell => ({
                text: cell.textContent,
                // 0의 중립 색은 컴포넌트 안의 지역 값이라(내보내지 않고 signColorClass로도 못 낸다) 리터럴로 고정한다.
                neutral: cell.classList.contains('text-secondary-100'),
                success: cell.classList.contains(signColorClass(5)),
                danger: cell.classList.contains(signColorClass(-5)),
            }))
        ).toEqual(
            Array.from({ length: 3 }, () => ({
                text: '0원',
                neutral: true,
                success: false,
                danger: false,
            }))
        );
    });
});
