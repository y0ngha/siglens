import { fireEvent, screen } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { ChartMobileActionBar } from '@/views/symbol/ui/chart/ChartMobileActionBar';

const visibility = vi.hoisted(() => ({ value: true }));
vi.mock('@/views/symbol/hooks/useChartActionBarVisible', () => ({
    useChartActionBarVisible: () => visibility.value,
}));

const scrollIntoView = vi.fn();

function renderBar() {
    renderWithIntl(
        <>
            <div id="target" tabIndex={-1} />
            <ChartMobileActionBar
                targetId="target"
                askAiLink={<a href="https://ai.example">ask</a>}
            />
        </>
    );
}

const openLink = () =>
    screen.getByRole('link', {
        name: koMessage('views.symbol.ChartMobileActionBar.open'),
    });

describe('ChartMobileActionBar', () => {
    beforeEach(() => {
        visibility.value = true;
        scrollIntoView.mockClear();
        Element.prototype.scrollIntoView = scrollIntoView;
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('links to the analysis section and shows the ask link', () => {
        renderBar();

        expect(openLink()).toHaveAttribute('href', '#target');
        expect(screen.getByRole('link', { name: 'ask' })).toBeInTheDocument();
    });

    it('renders nothing focusable while hidden', () => {
        visibility.value = false;
        renderBar();

        expect(screen.queryByRole('link')).toBeNull();
    });

    it('smooth scrolls when motion is allowed', () => {
        vi.stubGlobal('matchMedia', () => ({ matches: true }));
        renderBar();

        fireEvent.click(openLink());

        expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth' });
    });

    it('jumps without animation when motion is reduced', () => {
        vi.stubGlobal('matchMedia', () => ({ matches: false }));
        renderBar();

        fireEvent.click(openLink());

        expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto' });
    });

    it.each([true, false])(
        'moves focus to the section before the bar goes away (motion %s)',
        matches => {
            vi.stubGlobal('matchMedia', () => ({ matches }));
            renderBar();

            fireEvent.click(openLink());

            expect(document.getElementById('target')).toHaveFocus();
        }
    );
});
