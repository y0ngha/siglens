import { render, screen } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { InstrumentNoticeLine } from '@/widgets/analysis/ui/InstrumentNoticeLine';

const ETF = koMessage('widgets.analysis.instrumentNotice.etf');
const LEVERAGED = koMessage('widgets.analysis.instrumentNotice.leveraged');

describe('InstrumentNoticeLine', () => {
    it.each([
        ['etf', ETF],
        ['leveraged_etf', LEVERAGED],
        ['inverse_etf', LEVERAGED],
    ] as const)('%s 안내를 버튼 없는 한 줄로 보인다', (notice, text) => {
        const { container } = render(<InstrumentNoticeLine notice={notice} />);
        expect(container.textContent).toBe(text);
        expect(screen.queryByRole('button')).toBeNull();
    });

    it('안내가 없으면(null) 아무것도 그리지 않는다', () => {
        const { container } = render(<InstrumentNoticeLine notice={null} />);
        expect(container.childElementCount).toBe(0);
    });
});
