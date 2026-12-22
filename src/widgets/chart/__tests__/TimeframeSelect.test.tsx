import { fireEvent, screen } from '@testing-library/react';
import { trackFunnelEvent } from '@/shared/lib/funnel/trackFunnelEvent';
import { koMessage } from '@/shared/test-utils/koMessage';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { TimeframeSelect } from '@/widgets/chart/TimeframeSelect';

vi.mock('@/shared/lib/funnel/trackFunnelEvent', () => ({
    trackFunnelEvent: vi.fn(),
}));

const onChange = vi.fn();
const onLockedClick = vi.fn();

function renderSelect(
    props: { isFreeTier?: boolean; isTierHydrated?: boolean } = {}
) {
    renderWithIntl(
        <TimeframeSelect
            value="1Day"
            onChange={onChange}
            onLockedClick={onLockedClick}
            timeframes={['1Hour', '1Day']}
            {...props}
        />
    );
    return screen.getByRole<HTMLSelectElement>('combobox', {
        name: koMessage('widgets.chart.TimeframeSelect.label'),
    });
}

describe('TimeframeSelect', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('changes the timeframe for a member', () => {
        const select = renderSelect();

        fireEvent.change(select, { target: { value: '1Hour' } });

        expect(onChange).toHaveBeenCalledWith('1Hour');
        expect(onLockedClick).not.toHaveBeenCalled();
    });

    it('keeps the value and opens the signup nudge for a locked frame', () => {
        const select = renderSelect({ isFreeTier: true });

        fireEvent.change(select, { target: { value: '1Hour' } });

        expect(onChange).not.toHaveBeenCalled();
        expect(onLockedClick).toHaveBeenCalledOnce();
        expect(trackFunnelEvent).toHaveBeenCalledWith('gate_clicked', {
            gate: 'timeframe',
        });
        expect(select).toHaveValue('1Day');
    });

    it('labels locked frames as members only', () => {
        renderSelect({ isFreeTier: true });

        expect(screen.getByRole('option', { name: /회원 전용/ })).toHaveValue(
            '1Hour'
        );
    });

    it('is disabled until the tier is hydrated', () => {
        expect(renderSelect({ isTierHydrated: false })).toBeDisabled();
    });
});
