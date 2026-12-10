import { render, screen } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { SignalTypeGuide } from '@/widgets/dashboard/SignalTypeGuide';

describe('SignalTypeGuide', () => {
    it('renders the heading', () => {
        render(<SignalTypeGuide />);
        expect(
            screen.getByRole('heading', {
                name: koMessage('widgets.dashboard.SignalTypeGuide.03876a'),
            })
        ).toBeInTheDocument();
    });

    it('renders golden cross entry', () => {
        render(<SignalTypeGuide />);
        expect(
            screen.getByText(
                koMessage('widgets.dashboard.signalGuide.goldenCross.term')
            )
        ).toBeInTheDocument();
        expect(
            screen.getByText(/단기 이동평균선이 장기 이동평균선을 위로/)
        ).toBeInTheDocument();
    });

    it('renders death cross entry', () => {
        render(<SignalTypeGuide />);
        expect(
            screen.getByText(
                koMessage('widgets.dashboard.signalGuide.deathCross.term')
            )
        ).toBeInTheDocument();
    });

    it('renders RSI entry', () => {
        render(<SignalTypeGuide />);
        expect(
            screen.getByText(
                koMessage('widgets.dashboard.signalGuide.rsiExtremes.term')
            )
        ).toBeInTheDocument();
    });

    it('uses a definition list structure', () => {
        const { container } = render(<SignalTypeGuide />);
        const dl = container.querySelector('dl');
        expect(dl).toBeInTheDocument();
        const dts = container.querySelectorAll('dt');
        expect(dts.length).toBe(8);
    });

    it('links heading via aria-labelledby', () => {
        render(<SignalTypeGuide />);
        const section = screen.getByRole('region', {
            name: koMessage('widgets.dashboard.SignalTypeGuide.03876a'),
        });
        expect(section).toBeInTheDocument();
    });
});
