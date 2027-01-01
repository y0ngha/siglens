import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ScoreMetric } from '@y0ngha/siglens-core';
import { LOCALES } from '@/shared/i18n/locales';
import { catalogMessage, koMessage } from '@/shared/test-utils/koMessage';
import { MESSAGE_CATALOGS } from '@/shared/test-utils/messageCatalogs';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { MetricRow } from '@/widgets/financials/ui/axis-card/MetricRow';
import { DEFAULT_STATEMENT_CURRENCY } from '@/widgets/financials/utils/statementCurrency';

const LABEL_PATH = 'widgets.financials.metricLabel.accrualRatio';
const INFO_NAME = koMessage('shared.ui.InfoTooltip.9b3193');

const OTHER_METRIC_IDS = (
    Object.keys(
        MESSAGE_CATALOGS.ko.widgets.financials.metricLabel
    ) as ScoreMetric['id'][]
).filter(id => id !== 'accrualRatio');

function metricOf(id: ScoreMetric['id'], value: number | null): ScoreMetric {
    return { id, labelKo: 'core 라벨', value, unit: 'ratio' };
}

function renderRow(id: ScoreMetric['id'], value: number | null = 1.2) {
    return renderWithIntl(
        <MetricRow
            metric={metricOf(id, value)}
            currency={DEFAULT_STATEMENT_CURRENCY}
        />
    );
}

describe('MetricRow', () => {
    it('순이익 대비 영업현금 줄은 라벨, ⓘ, 값을 보인다', () => {
        renderRow('accrualRatio');
        expect(screen.getByText(koMessage(LABEL_PATH))).toBeInTheDocument();
        expect(screen.getByText('1.20x')).toBeInTheDocument();
        expect(
            screen.getByRole('button', { name: INFO_NAME })
        ).toBeInTheDocument();
        expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    });

    it('키보드로 도움말을 열면 값이 비는 이유까지 읽힌다', async () => {
        const user = userEvent.setup();
        renderRow('accrualRatio', null);
        expect(screen.getByText('-')).toBeInTheDocument();

        await user.tab();
        expect(screen.getByRole('button', { name: INFO_NAME })).toHaveFocus();
        await user.keyboard('{Enter}');

        const paragraphs = [
            ...screen.getByRole('tooltip').querySelectorAll('p'),
        ].map(p => p.textContent);
        expect(paragraphs).toEqual([
            '영업으로 들어온 현금을 순이익으로 나눈 값이에요.',
            '1보다 크면 이익이 현금으로 뒷받침된다는 뜻이에요.',
            '순이익이 적자인 기간에는 계산하지 않아요.',
        ]);
    });

    it('터치로 도움말이 열린다', async () => {
        const user = userEvent.setup();
        renderRow('accrualRatio');
        await user.pointer({
            keys: '[TouchA]',
            target: screen.getByRole('button', { name: INFO_NAME }),
        });
        expect(screen.getByRole('tooltip')).toBeInTheDocument();
    });

    it.each(OTHER_METRIC_IDS)('%s 줄에는 라벨과 값만 있다', id => {
        const { container } = renderRow(id);
        const label = koMessage(`widgets.financials.metricLabel.${id}`);
        expect(container.innerHTML).toBe(
            '<div class="flex items-baseline justify-between gap-2 border-b border-secondary-700 py-1.5 last:border-b-0">' +
                `<span class="text-xs text-secondary-300">${label}</span>` +
                '<span class="font-mono text-xs font-medium tabular-nums">1.20x</span>' +
                '</div>'
        );
    });

    it.each(LOCALES)('%s 카탈로그에 라벨과 세 문단 도움말이 있다', locale => {
        expect(catalogMessage(locale, LABEL_PATH)).not.toMatch(
            /발생액|accrual|アクルーアル|应计/i
        );
        expect(
            MESSAGE_CATALOGS[locale].widgets.financials.tooltip.accrualRatio
        ).toHaveLength(3);
    });
});
